import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { continentOf } from "../src/lib/continents";
import { CONTROLS, type HelpScreen } from "../src/lib/controls";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
// The globe's zoom lands on moveend, after the animation's last frame: slow on a CI runner.
const CAMERA_SETTLES = { timeout: 20_000 };

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

const controlsOf = (screen: HelpScreen) => CONTROLS[screen].flatMap((g) => g.controls);
const keyed = (screen: HelpScreen) =>
  controlsOf(screen)
    .filter((c) => c.keys.length > 0)
    .map((c) => c.id)
    .sort();
const keysOf = (screen: HelpScreen, id: string) =>
  controlsOf(screen)
    .find((c) => c.id === id)!
    .keys.map((k) => k.press);

/** The sheet lists every control of the screen, each with the keys or the gesture it says. */
async function expectSheetLists(sheet: Locator, screen: HelpScreen, touch: boolean) {
  const viewport = sheet.page().viewportSize()!;
  const box = (await sheet.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
  for (const control of controlsOf(screen)) {
    const row = sheet.locator(`li[data-control="${control.id}"]`);
    await expect(row).toContainText(control.does);
    if (touch) {
      await expect(row.locator(".wb-help-touch")).toHaveText(control.touch);
      await expect(row.locator(".wb-help-mouse")).toBeHidden();
      await expect(row.locator("kbd").first()).toBeHidden();
    } else {
      await expect(row.locator(".wb-help-mouse")).toHaveText(control.mouse);
      await expect(row.locator(".wb-help-touch")).toBeHidden();
      await expect(row.locator("kbd")).toHaveText(control.keys.map((k) => k.label));
    }
  }
}

async function openWithKey(page: Page, title: string) {
  await page.keyboard.press("?");
  const sheet = page.getByRole("dialog", { name: title });
  await expect(sheet).toBeVisible();
  return sheet;
}

test.describe("on a keyboard", () => {
  test.skip(({ isMobile }) => isMobile, "the keys are checked on the desktop project");

  test("? lists a round's controls, and every key it lists works", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const checked = new Set<string>();

    await page.goto("./?daily");
    const photoIn = page.getByRole("button", { name: "Zoom in on the photo" });
    const photoOut = page.getByRole("button", { name: "Zoom out of the photo" });
    await expect(photoIn).toBeVisible();

    const sheet = await openWithKey(page, "Controls for a round");
    await expectSheetLists(sheet, "round", false);
    // Keys pressed in the sheet stay in it: H takes no hint behind it.
    await page.keyboard.press(keysOf("round", "round-hint")[0]);
    await expect(page.getByRole("list", { name: "Hints" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    checked.add("help");

    // The photo: + and − zoom, arrows look around, 0 and Esc go back to the whole photo.
    const [zoomIn, zoomOut] = keysOf("round", "photo-zoom");
    await photoIn.focus();
    await page.keyboard.press(zoomIn);
    await expect(photoOut).toBeFocused();
    await page.keyboard.press(zoomOut);
    await expect(photoIn).toBeFocused();
    checked.add("photo-zoom");

    await page.keyboard.press(zoomIn);
    const img = photoOut.locator("img");
    for (const arrow of keysOf("round", "photo-pan")) {
      const before = await img.evaluate((el) => el.style.transform);
      await page.keyboard.press(arrow);
      await expect.poll(() => img.evaluate((el) => el.style.transform)).not.toBe(before);
    }
    checked.add("photo-pan");

    for (const reset of keysOf("round", "photo-reset")) {
      await expect(photoOut).toBeFocused();
      await page.keyboard.press(reset);
      await expect(photoIn).toBeFocused();
      await page.keyboard.press(zoomIn);
    }
    await page.keyboard.press("0");
    checked.add("photo-reset");

    // The globe: Enter drops the pin, arrows move it, + and − zoom.
    const globe = page.getByRole("application", { name: /Globe/ });
    const status = page.locator("#globe-pin-status");
    await globe.focus();
    await page.keyboard.press(keysOf("round", "globe-pin")[0]);
    await expect(status).toHaveText(/^Your pin: /);
    checked.add("globe-pin");

    for (const arrow of keysOf("round", "globe-move")) {
      for (const press of [arrow, `Shift+${arrow}`]) {
        const before = await status.textContent();
        await page.keyboard.press(press);
        await expect(status).not.toHaveText(before!);
      }
    }
    checked.add("globe-move");

    const frame = page.locator(".globe[data-ready]");
    await expect(frame).toBeVisible({ timeout: 20_000 });
    for (const zoom of keysOf("round", "globe-zoom")) {
      const before = await frame.getAttribute("data-zoom");
      await page.keyboard.press(zoom);
      await expect(frame).not.toHaveAttribute("data-zoom", before!, CAMERA_SETTLES);
    }
    checked.add("globe-zoom");

    // The round: H takes a hint, G guesses, Enter goes on from the answer.
    await page.keyboard.press(keysOf("round", "round-hint")[0]);
    await expect(page.getByRole("list", { name: "Hints" }).getByRole("listitem")).toHaveCount(1);
    checked.add("round-hint");

    await page.keyboard.press(keysOf("round", "round-guess")[0]);
    const card = page.getByRole("region").filter({ hasText: "It was taken in" });
    await expect(card).toBeVisible();
    checked.add("round-guess");

    await expect(card.getByRole("button", { name: "Next photo" })).toBeFocused();
    await page.keyboard.press(keysOf("round", "round-next")[0]);
    await expect(page.getByText("Round 2 of 5", { exact: true })).toBeVisible();
    checked.add("round-next");

    // G with no pin yet guesses nothing.
    await page.keyboard.press(keysOf("round", "round-guess")[0]);
    await expect(page.getByText("Place your pin", { exact: true })).toBeVisible();
    await expect(card).toBeHidden();

    expect([...checked].sort()).toEqual(keyed("round"));
    expect(errors).toEqual([]);
  });

  for (const [screen, path, title, next] of [
    [
      "further-north",
      "./further-north",
      "Controls for Further North",
      /^(Next pair|Start a new run)$/,
    ],
    ["odd-one-out", "./odd-one-out", "Controls for Odd one out", /^(Next four|Start a new run)$/],
  ] as const) {
    test(`? lists ${screen}'s controls, and every pick key works`, async ({ page }) => {
      await page.goto(path);
      const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
      const picks = keysOf(screen, "pick");
      await expect(page.locator("[data-photo]")).toHaveCount(picks.length);

      await expect(page.getByRole("button", { name: /^Photo 1 / })).toBeEnabled();
      const sheet = await openWithKey(page, title);
      await expectSheetLists(sheet, screen, false);
      // A pick key pressed in the sheet doesn't pick behind it.
      await page.keyboard.press(picks[0]);
      await expect(card).toBeHidden();
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();

      for (const pick of picks) {
        // A key only picks once the photos on screen have loaded their records.
        await expect(
          page.getByRole("button", { name: new RegExp(`^Photo ${pick} `) }),
        ).toBeEnabled();
        await page.keyboard.press(pick);
        await expect(card).toBeVisible();
        await expect(card.getByRole("button", { name: next })).toBeFocused();
        await page.keyboard.press(keysOf(screen, "next")[0]);
        await expect(card).toBeHidden();
      }
    });
  }
  test("? lists Name the country's controls, and every pick key works", async ({ page }) => {
    await page.goto("./name-country");
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    const picks = keysOf("name-country", "pick");

    await expect(page.getByTestId("name-option-4")).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Name the country");
    await expectSheetLists(sheet, "name-country", false);
    // A pick key pressed in the sheet doesn't pick behind it.
    await page.keyboard.press(picks[0]);
    await expect(card).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    for (const pick of picks) {
      // A key only picks once the photo on screen has loaded its record.
      await expect(page.getByTestId(`name-option-${pick}`)).toBeEnabled();
      await page.keyboard.press(pick);
      await expect(card).toBeVisible();
      await expect(
        card.getByRole("button", { name: /^(Next photo|Start a new run)$/ }),
      ).toBeFocused();
      await page.keyboard.press(keysOf("name-country", "next")[0]);
      await expect(card).toBeHidden();
    }
  });
  test("? lists Photo by photo's controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./photo-by-photo");
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    const main = page.locator("main");
    const picks = keysOf("photo-by-photo", "pick");

    await expect(page.getByTestId("pbp-option-4")).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Photo by photo");
    await expectSheetLists(sheet, "photo-by-photo", false);
    // Keys pressed in the sheet don't play behind it.
    await page.keyboard.press(keysOf("photo-by-photo", "more")[0]);
    await page.keyboard.press(picks[0]);
    await expect(main).toHaveAttribute("data-shown", "1");
    await expect(card).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    await page.keyboard.press(keysOf("photo-by-photo", "more")[0]);
    await expect(main).toHaveAttribute("data-shown", "2");
    for (const pick of picks) {
      await expect(page.getByTestId(`pbp-option-${pick}`)).toBeEnabled();
      await page.keyboard.press(pick);
      await expect(card).toBeVisible();
      await expect(
        card.getByRole("button", { name: /^(Next country|See the result)$/ }),
      ).toBeFocused();
      await page.keyboard.press(keysOf("photo-by-photo", "next")[0]);
      await expect(card).toBeHidden();
    }
  });
  test("? lists Close-up's controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./close-up");
    const names = () => page.locator('[data-testid^="close-option-"]');
    await expect(names()).toHaveCount(4);
    await expect(names().nth(3)).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Close-up");
    await expectSheetLists(sheet, "close-up", false);
    // A pick key pressed in the sheet doesn't pick behind it.
    await page.keyboard.press("1");
    await expect(page.locator('[data-testid^="close-option-"]:disabled')).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    const next = page.getByRole("button", { name: "Next photo" });
    for (const pick of keysOf("close-up", "pick")) {
      await page.keyboard.press(pick);
      if (await next.isVisible()) break;
    }
    await expect(next).toBeFocused();
    await page.keyboard.press(keysOf("close-up", "next")[0]);
    await expect(page.getByText("Photo 2 of 5")).toBeVisible();
  });

  test("? lists Which climate?'s controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./which-climate");
    await expect(page.locator('[aria-keyshortcuts="5"]')).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Which climate?");
    await expectSheetLists(sheet, "which-climate", false);
    // A pick key pressed in the sheet doesn't make a call behind it.
    await page.keyboard.press("1");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page.getByText("Photo 1 of 5", { exact: true })).toBeVisible();

    // Each of 1 to 5 names a climate; Enter moves on from the answer.
    const picks = keysOf("which-climate", "pick");
    for (const [n, pick] of picks.entries()) {
      await expect(page.getByText(`Photo ${n + 1} of 5`, { exact: true })).toBeVisible();
      await expect(page.locator(`[aria-keyshortcuts="${pick}"]`)).toBeEnabled();
      await page.keyboard.press(pick);
      const next = page.getByRole("button", {
        name: n === picks.length - 1 ? "See the results" : "Next photo",
      });
      await expect(next).toBeFocused();
      await page.keyboard.press(keysOf("which-climate", "next")[0]);
    }
    await expect(page.getByRole("button", { name: "Play again" })).toBeFocused();
  });

  test("? lists What's on the ground?'s controls, and every one of its keys works", async ({
    page,
  }) => {
    await page.goto("./on-the-ground");
    await expect(page.locator('[aria-keyshortcuts="5"]')).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for What's on the ground?");
    await expectSheetLists(sheet, "on-the-ground", false);
    // A pick key pressed in the sheet doesn't make a call behind it.
    await page.keyboard.press("1");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page.getByText("Photo 1 of 5", { exact: true })).toBeVisible();

    // Each of 1 to 5 names a cover; Enter moves on from the answer.
    const picks = keysOf("on-the-ground", "pick");
    for (const [n, pick] of picks.entries()) {
      await expect(page.getByText(`Photo ${n + 1} of 5`, { exact: true })).toBeVisible();
      await expect(page.locator(`[aria-keyshortcuts="${pick}"]`)).toBeEnabled();
      await page.keyboard.press(pick);
      const next = page.getByRole("button", {
        name: n === picks.length - 1 ? "See the results" : "Next photo",
      });
      await expect(next).toBeFocused();
      await page.keyboard.press(keysOf("on-the-ground", "next")[0]);
    }
    await expect(page.getByRole("button", { name: "Play again" })).toBeFocused();
  });

  test("? lists Spot the clue's controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./spot-the-clue");
    await expect(page.getByRole("button", { name: "Lock in row 4, column 4" })).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Spot the clue");
    await expectSheetLists(sheet, "spot-the-clue", false);
    // An arrow or G pressed in the sheet doesn't move or lock the square behind it.
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("g");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("button", { name: "Lock in row 4, column 4" })).toBeEnabled();

    // Each arrow moves the square one step from the last; G locks it in; Enter moves on.
    const step: Record<string, [number, number]> = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
    };
    let [row, col] = [4, 4];
    for (const key of keysOf("spot-the-clue", "move")) {
      await page.keyboard.press(key);
      [row, col] = [row + step[key]![0], col + step[key]![1]];
      await expect(
        page.getByRole("button", { name: `Lock in row ${row}, column ${col}` }),
      ).toBeEnabled();
    }
    await page.keyboard.press(keysOf("spot-the-clue", "lock")[0]);
    await expect(page.getByRole("button", { name: "Next photo" })).toBeFocused();
    await page.keyboard.press(keysOf("spot-the-clue", "next")[0]);
    await expect(page.getByText("Photo 2 of 5", { exact: true })).toBeVisible();
  });

  test("? lists Trust Atlas?'s controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./trust-atlas");
    const trust = page.getByRole("button", { name: "Trust it: Atlas is right" });
    await expect(trust).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Trust Atlas?");
    await expectSheetLists(sheet, "trust-atlas", false);
    // Y pressed in the sheet doesn't make a call behind it.
    await page.keyboard.press("y");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await expect(card).toBeHidden();

    // Y trusts and N doubts; Enter moves on from the answer.
    for (const [n, key] of keysOf("trust-atlas", "call").entries()) {
      await expect(page.getByText(`Photo ${n + 1} of 10`, { exact: true })).toBeVisible();
      await expect(trust).toBeEnabled();
      await page.keyboard.press(key);
      await expect(card).toBeVisible();
      await expect(card.getByRole("button", { name: "Next photo" })).toBeFocused();
      await page.keyboard.press(keysOf("trust-atlas", "next")[0]);
      await expect(card).toBeHidden();
    }
    await expect(page.getByText("Photo 3 of 10", { exact: true })).toBeVisible();
  });

  test("? lists Hedge your bets's controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./hedge");
    await expect(page.getByTestId("hedge-option")).toHaveCount(4);
    const left = page.getByTestId("hedge-left");
    await expect(left).toHaveText("10 chips to place");
    const sheet = await openWithKey(page, "Controls for Hedge your bets");
    await expectSheetLists(sheet, "hedge", false);
    // 1 pressed in the sheet doesn't place a chip behind it.
    await page.keyboard.press("1");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(left).toHaveText("10 chips to place");

    // 1 to 4 each put a chip on, Backspace takes the last back.
    const adds = keysOf("hedge", "add");
    expect(adds).toEqual(["1", "2", "3", "4"]);
    for (const key of adds) await page.keyboard.press(key);
    await expect(left).toHaveText("6 chips to place");
    await page.keyboard.press(keysOf("hedge", "take")[0]);
    await expect(left).toHaveText("7 chips to place");
    for (let i = 0; i < 7; i++) await page.keyboard.press("1");
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await page.keyboard.press(keysOf("hedge", "bet")[0]);
    await expect(card).toBeVisible();
    await expect(card.getByRole("button", { name: "Next photo" })).toBeFocused();
    await page.keyboard.press(keysOf("hedge", "next")[0]);
    await expect(page.getByText("Photo 2 of 5", { exact: true })).toBeVisible();
  });

  test("? lists Which fooled Atlas?'s controls, and every one of its keys works", async ({
    page,
  }) => {
    await page.goto("./fooled-atlas");
    const first = page.getByRole("button", { name: "Photo 1 fooled Atlas" });
    await expect(first).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Which fooled Atlas?");
    await expectSheetLists(sheet, "fooled-atlas", false);
    // 1 pressed in the sheet doesn't pick a photo behind it.
    await page.keyboard.press("1");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await expect(card).toBeHidden();

    // 1 or 2 picks a photo; Enter moves on from the answer, unless the pick ended the run.
    await page.keyboard.press(keysOf("fooled-atlas", "pick")[0]);
    await expect(card).toBeVisible();
    await expect(card.getByRole("button", { name: /^(Next pair|Start a new run)$/ })).toBeFocused();
    await page.keyboard.press(keysOf("fooled-atlas", "next")[0]);
    await expect(card).toBeHidden();
    await expect(first).toBeEnabled();
    await page.keyboard.press(keysOf("fooled-atlas", "pick")[1]);
    await expect(card).toBeVisible();
  });

  for (const [screen, name, go] of [
    ["survival", "Survival", "Guess here"],
    ["streak", "Country Streak", /^It's /],
  ] as const) {
    test(`? lists ${name}'s controls, and its guess key plays a photo`, async ({ page }) => {
      await page.goto(`./${screen}`);
      await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
      await page.getByRole("application", { name: /Globe/ }).focus();
      await page.keyboard.press(keysOf(screen, "globe-pin")[0]);
      await expect(page.getByRole("button", { name: go })).toBeEnabled();
      const sheet = await openWithKey(page, `Controls for ${name}`);
      await expectSheetLists(sheet, screen, false);
      // G pressed in the sheet doesn't guess behind it.
      await page.keyboard.press("g");
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      const card = page
        .getByRole("region")
        .filter({ has: page.getByRole("heading", { level: 2 }) });
      await expect(card).toBeHidden();

      // G guesses with focus still on the globe; Enter goes on from the answer.
      await page.keyboard.press(keysOf(screen, "guess")[0]);
      await expect(
        card.getByRole("button", { name: /^(Next photo|Start a new (run|streak))$/ }),
      ).toBeFocused();
      await page.keyboard.press(keysOf(screen, "next")[0]);
      await expect(card).toBeHidden();
    });
  }

  test("? lists Match up's controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./match-up");
    const places = page.getByTestId("match-place");
    await expect(places).toHaveCount(5);
    await expect(places.first()).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Match up");
    await expectSheetLists(sheet, "match-up", false);
    // A pressed in the sheet doesn't pair a photo behind it.
    await page.keyboard.press("a");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId("match-place").filter({ hasText: /Photo \d$/ })).toHaveCount(0);

    // 1 to 5 choose a photo and A to E pair it; G locks the board in, Enter moves on.
    const photos = keysOf("match-up", "photo");
    const letters = keysOf("match-up", "place");
    expect(photos).toEqual(["1", "2", "3", "4", "5"]);
    expect(letters).toEqual(["a", "b", "c", "d", "e"]);
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press(photos[4 - i]);
      await page.keyboard.press(letters[i]);
    }
    await expect(page.getByTestId("match-place").filter({ hasText: /Photo \d$/ })).toHaveCount(5);
    const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
    await page.keyboard.press(keysOf("match-up", "lock")[0]);
    await expect(card.getByRole("button", { name: "Next board" })).toBeFocused();
    await page.keyboard.press(keysOf("match-up", "next")[0]);
    await expect(page.getByText(/board 2 of 3/)).toBeVisible();
  });

  test("? lists Left or right?'s controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./left-right");
    await expect(page.getByRole("button", { name: "Left: they drive on the left" })).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Left or right?");
    await expectSheetLists(sheet, "left-right", false);
    // An arrow pressed in the sheet doesn't make a call behind it.
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await expect(card).toBeHidden();

    // Each arrow makes a call; Enter moves on from the answer, or deals a new run after a miss.
    for (const pick of keysOf("left-right", "pick")) {
      await expect(
        page.getByRole("button", { name: "Left: they drive on the left" }),
      ).toBeEnabled();
      await page.keyboard.press(pick);
      await expect(card).toBeVisible();
      // After a miss the card also offers a challenge link; focus is on the button that goes on.
      await expect(
        card.getByRole("button", { name: /^(Next photo|Start a new run)$/ }),
      ).toBeFocused();
      await page.keyboard.press(keysOf("left-right", "next")[0]);
      await expect(card).toBeHidden();
    }
  });

  test("? lists Same country?'s controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./same-country");
    await expect(page.getByRole("button", { name: "Same country" })).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Same country?");
    await expectSheetLists(sheet, "same-country", false);
    // A call key pressed in the sheet doesn't call the pair behind it.
    await page.keyboard.press("s");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await expect(card).toBeHidden();

    // S and D each call a pair; Enter moves on from the answer.
    for (const id of ["same", "different"]) {
      await expect(page.getByRole("button", { name: "Same country" })).toBeEnabled();
      await page.keyboard.press(keysOf("same-country", id)[0]);
      await expect(card).toContainText(
        id === "same" ? "You called same country." : "You called different countries.",
      );
      await expect(card.getByRole("button", { name: "Next pair" })).toBeFocused();
      await page.keyboard.press(keysOf("same-country", "next")[0]);
      await expect(card).toBeHidden();
    }
  });

  test("? lists Find the country's controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./find-country");
    await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Find the country");
    await expectSheetLists(sheet, "find-country", false);
    // A pick key pressed in the sheet doesn't pick a photo behind it.
    await page.keyboard.press("1");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await expect(card).toBeHidden();

    // Each of 1 to 4 picks a photo; Enter moves on from the answer.
    for (const key of keysOf("find-country", "pick")) {
      await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
      await page.keyboard.press(key);
      await expect(card.getByRole("heading")).toHaveText(/Found it|Not that one/);
      await expect(card.getByRole("button", { name: "Next round" })).toBeFocused();
      await page.keyboard.press(keysOf("find-country", "next")[0]);
      await expect(card).toBeHidden();
    }
  });

  test("? lists Next door's controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./next-door");
    await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Next door");
    await expectSheetLists(sheet, "next-door", false);
    // A pick key pressed in the sheet doesn't pick a photo behind it.
    await page.keyboard.press("1");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await expect(card).toBeHidden();

    // Each of 1 to 3 picks a photo; Enter moves on from the answer.
    for (const key of keysOf("next-door", "pick")) {
      await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
      await page.keyboard.press(key);
      await expect(card.getByRole("heading")).toHaveText(/Next door|Further off/);
      await expect(card.getByRole("button", { name: "Next round" })).toBeFocused();
      await page.keyboard.press(keysOf("next-door", "next")[0]);
      await expect(card).toBeHidden();
    }
  });

  test("? lists How far to the sea?'s controls, and every one of its keys works", async ({
    page,
  }) => {
    await page.goto("./to-the-sea");
    await expect(page.getByTestId("sea-1")).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for How far to the sea?");
    await expectSheetLists(sheet, "to-the-sea", false);
    // A band key pressed in the sheet doesn't make a call behind it.
    await page.keyboard.press("1");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await expect(card).toBeHidden();

    // Each of 1 to 4 makes a call; Enter moves on from the answer.
    for (const key of keysOf("to-the-sea", "pick")) {
      await expect(page.getByTestId("sea-1")).toBeEnabled();
      await page.keyboard.press(key);
      await expect(card.getByRole("heading")).toHaveText(/Correct|Wrong/);
      await expect(card.getByRole("button", { name: "Next photo" })).toBeFocused();
      await page.keyboard.press(keysOf("to-the-sea", "next")[0]);
      await expect(card).toBeHidden();
    }
  });

  test("? lists How far from the equator?'s controls, and every one of its keys works", async ({
    page,
  }) => {
    await page.goto("./equator");
    await expect(page.getByTestId("lat-1")).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for How far from the equator?");
    await expectSheetLists(sheet, "equator", false);
    // A band key pressed in the sheet doesn't make a call behind it.
    await page.keyboard.press("1");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await expect(card).toBeHidden();

    // Each of 1 to 4 makes a call; Enter moves on from the answer.
    for (const key of keysOf("equator", "pick")) {
      await expect(page.getByTestId("lat-1")).toBeEnabled();
      await page.keyboard.press(key);
      await expect(card.getByRole("heading")).toHaveText(/Correct|Wrong/);
      await expect(card.getByRole("button", { name: "Next photo" })).toBeFocused();
      await page.keyboard.press(keysOf("equator", "next")[0]);
      await expect(card).toBeHidden();
    }
  });

  test("? lists North or south?'s controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./north-or-south");
    await expect(page.getByTestId("hemi-north")).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for North or south?");
    await expectSheetLists(sheet, "north-or-south", false);
    // A side key pressed in the sheet doesn't make a call behind it.
    await page.keyboard.press("1");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    await expect(card).toBeHidden();

    // Each of 1 and 2 makes a call; Enter moves on from the answer, or starts a new run.
    for (const key of keysOf("north-or-south", "pick")) {
      await expect(page.getByTestId("hemi-north")).toBeEnabled();
      await page.keyboard.press(key);
      await expect(card.getByRole("heading")).toHaveText(/Right|Wrong/);
      await expect(card.getByRole("button", { name: /Next photo|Start a new run/ })).toBeFocused();
      await page.keyboard.press(keysOf("north-or-south", "next")[0]);
      await expect(card).toBeHidden();
    }
  });

  test("? lists Clue mix's controls, and every one of its keys works", async ({ page }) => {
    test.setTimeout(120_000);
    const catalog: {
      id: string;
      country: string;
      drivingSide?: string;
      climateGroup?: string;
      landCover?: string;
    }[] = JSON.parse(readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"));
    const byId = new Map(catalog.map((p) => [p.id, p]));
    const photo = page.getByTestId("clue-photo");
    const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
    /** Play right answers by click until the photo on screen asks `clue`. */
    async function reach(clue: "road" | "climate" | "continent" | "ground") {
      for (;;) {
        await expect(photo).toHaveAttribute("data-photo", /.+/);
        await expect(page.getByRole("group").getByRole("button").first()).toBeEnabled();
        const asked = await photo.getAttribute("data-clue");
        if (asked === clue) return;
        const p = byId.get((await photo.getAttribute("data-photo"))!)!;
        const truth =
          asked === "road"
            ? p.drivingSide
            : asked === "climate"
              ? p.climateGroup
              : asked === "continent"
                ? continentOf(p.country)
                : p.landCover;
        await page.getByTestId(`clue-${truth}`).click();
        await card.getByRole("button", { name: "Next photo" }).click();
        await expect(card).toBeHidden();
      }
    }

    await page.goto("./clue-mix");
    await expect(page.getByRole("button", { name: "Left: they drive on the left" })).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Clue mix");
    await expectSheetLists(sheet, "clue-mix", false);
    // An arrow pressed in the sheet doesn't make a call behind it.
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(card).toBeHidden();

    // Each arrow calls the road; Enter moves on from the answer, or deals a new run after a miss.
    for (const pick of keysOf("clue-mix", "pick-road")) {
      await reach("road");
      await page.keyboard.press(pick);
      await expect(card).toBeVisible();
      await expect(
        card.getByRole("button", { name: /^(Next photo|Start a new run)$/ }),
      ).toBeFocused();
      await page.keyboard.press(keysOf("clue-mix", "next")[0]);
      await expect(card).toBeHidden();
    }
    // 1 to 5 name a climate; 6 and 7 the continents past the fifth.
    for (const pick of keysOf("clue-mix", "pick")) {
      await reach(Number(pick) <= 5 ? "climate" : "continent");
      await expect(page.locator(`[aria-keyshortcuts="${pick}"]`)).toBeEnabled();
      await page.keyboard.press(pick);
      await expect(card).toBeVisible();
      await page.keyboard.press(keysOf("clue-mix", "next")[0]);
      await expect(card).toBeHidden();
    }
    // 1 to 5 name the ground's covers, in the row's order.
    for (const pick of keysOf("clue-mix", "pick-ground")) {
      await reach("ground");
      await expect(page.locator(`[aria-keyshortcuts="${pick}"]`)).toBeEnabled();
      await page.keyboard.press(pick);
      await expect(card).toBeVisible();
      await page.keyboard.press(keysOf("clue-mix", "next")[0]);
      await expect(card).toBeHidden();
    }
  });

  test("? lists Line them up's controls, and every one of its keys works", async ({ page }) => {
    await page.goto("./line-up");
    const lock = page.getByRole("button", { name: "Lock it in" });
    await expect(lock).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Line them up");
    await expectSheetLists(sheet, "line-up", false);
    const row = () =>
      Promise.all(
        [1, 2, 3, 4].map((n) => page.getByTestId(`line-photo-${n}`).getAttribute("data-photo")),
      );
    const before = await row();
    // A pick key pressed in the sheet doesn't pick behind it.
    await page.keyboard.press("1");
    await expect(page.getByRole("button", { name: /picked up$/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    for (const pick of keysOf("line-up", "pick")) {
      await page.keyboard.press(pick);
      await expect(page.getByRole("button", { name: /picked up$/ })).toHaveCount(1);
      await page.keyboard.press(keysOf("line-up", "drop")[0]);
      await expect(page.getByRole("button", { name: /picked up$/ })).toHaveCount(0);
    }
    expect(await row()).toEqual(before);

    await lock.focus();
    await page.keyboard.press(keysOf("line-up", "next")[0]);
    const next = page.getByRole("button", { name: "Next row" });
    await expect(next).toBeFocused();
    await page.keyboard.press(keysOf("line-up", "next")[0]);
    await expect(lock).toBeEnabled();
  });
  test("? lists Which way?'s controls, and every compass key works", async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto("./which-way");
    const checked = new Set<string>();
    const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
    const picks = keysOf("which-way", "pick");
    expect(picks).toHaveLength(8);

    await expect(page.getByRole("button", { name: "N, headed north", exact: true })).toBeEnabled();
    const sheet = await openWithKey(page, "Controls for Which way?");
    await expectSheetLists(sheet, "which-way", false);
    checked.add("help");
    // A compass key pressed in the sheet doesn't pick behind it.
    await page.keyboard.press(picks[0]);
    await expect(card).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();

    for (const pick of picks) {
      const name = await page.locator(`[aria-keyshortcuts="${pick}"]`).getAttribute("aria-label");
      // A key only picks once both photos' records are in.
      await expect(page.getByRole("button", { name: name!, exact: true })).toBeEnabled();
      await page.keyboard.press(pick);
      await expect(card).toBeVisible();
      // The card says which point was picked, unless the pick was right on.
      const said = (await card.textContent())!;
      const point = name!.replace(/^[NESW]{1,2}, headed /, "");
      const verdict = await card.getByRole("heading", { level: 2 }).textContent();
      if (verdict === "Wrong") expect(said).toContain(`You picked ${point}.`);
      await expect(
        card.getByRole("button", { name: /^(Travel on|Start a new run)$/ }),
      ).toBeFocused();
      await page.keyboard.press(keysOf("which-way", "next")[0]);
      await expect(card).toBeHidden();
    }
    checked.add("pick");
    checked.add("next");
    expect([...checked].sort()).toEqual(keyed("which-way"));
  });

  test("? lists How far apart?'s controls, and every key it lists works", async ({ page }) => {
    await page.goto("./how-far");
    const checked = new Set<string>();
    const slider = page.getByRole("slider", { name: "How far apart were these taken?" });
    const estimate = page.getByTestId("how-far-estimate");
    const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
    await expect(page.getByRole("button", { name: "Lock it in" })).toBeEnabled();

    // ? opens the sheet even with the slider focused.
    await slider.focus();
    const sheet = await openWithKey(page, "Controls for How far apart?");
    await expectSheetLists(sheet, "how-far", false);
    checked.add("help");
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(card).toBeHidden();

    // The arrows move the slider one step either way.
    await slider.focus();
    for (const key of keysOf("how-far", "distance")) {
      const before = await estimate.textContent();
      await page.keyboard.press(key);
      await expect(estimate).not.toHaveText(before!);
    }
    checked.add("distance");

    await page.keyboard.press(keysOf("how-far", "lock")[0]);
    await expect(card).toBeVisible();
    checked.add("lock");

    await expect(card.getByRole("button", { name: "Next pair" })).toBeFocused();
    await page.keyboard.press(keysOf("how-far", "next")[0]);
    await expect(card).toBeHidden();
    await expect(page.getByText("How far apart? Pair 2 of 5")).toBeVisible();
    // The next pair hands focus back to the slider, so the arrows work straight away.
    await expect(slider).toBeFocused();
    checked.add("next");

    expect([...checked].sort()).toEqual(keyed("how-far"));
  });
});

test.describe("on a touch screen", () => {
  test.skip(({ isMobile }) => !isMobile, "the gestures are checked on the phone project");

  for (const [screen, path, title] of [
    ["round", "./?daily", "Controls for a round"],
    ["further-north", "./further-north", "Controls for Further North"],
    ["odd-one-out", "./odd-one-out", "Controls for Odd one out"],
    ["name-country", "./name-country", "Controls for Name the country"],
    ["line-up", "./line-up", "Controls for Line them up"],
    ["close-up", "./close-up", "Controls for Close-up"],
    ["left-right", "./left-right", "Controls for Left or right?"],
    ["how-far", "./how-far", "Controls for How far apart?"],
    ["which-way", "./which-way", "Controls for Which way?"],
    ["which-climate", "./which-climate", "Controls for Which climate?"],
    ["clue-mix", "./clue-mix", "Controls for Clue mix"],
    ["on-the-ground", "./on-the-ground", "Controls for What's on the ground?"],
    ["bullseye", "./bullseye", "Controls for Bullseye"],
    ["think-like-atlas", "./think-like-atlas", "Controls for Think like Atlas"],
    ["survival", "./survival", "Controls for Survival"],
    ["streak", "./streak", "Controls for Country Streak"],
    ["spot-the-clue", "./spot-the-clue", "Controls for Spot the clue"],
    ["trust-atlas", "./trust-atlas", "Controls for Trust Atlas?"],
    ["hedge", "./hedge", "Controls for Hedge your bets"],
    ["fooled-atlas", "./fooled-atlas", "Controls for Which fooled Atlas?"],
    ["match-up", "./match-up", "Controls for Match up"],
    ["photo-by-photo", "./photo-by-photo", "Controls for Photo by photo"],
    ["push-your-luck", "./push-your-luck", "Controls for Push your luck"],
    ["second-opinion", "./second-opinion", "Controls for Second opinion"],
    ["same-country", "./same-country", "Controls for Same country?"],
    ["find-country", "./find-country", "Controls for Find the country"],
    ["next-door", "./next-door", "Controls for Next door"],
    ["to-the-sea", "./to-the-sea", "Controls for How far to the sea?"],
    ["equator", "./equator", "Controls for How far from the equator?"],
    ["north-or-south", "./north-or-south", "Controls for North or south?"],
  ] as const) {
    test(`the help button lists ${screen}'s gestures on screen`, async ({ page }) => {
      await page.goto(path);
      const button = page.getByRole("button", { name: "Controls" });
      await expect(button).toBeVisible();
      const box = (await button.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);

      await button.tap();
      const sheet = page.getByRole("dialog", { name: title });
      await expect(sheet).toBeVisible();
      await expectSheetLists(sheet, screen, true);
      await sheet.getByRole("button", { name: "Close" }).tap();
      await expect(sheet).toBeHidden();
    });
  }
});
