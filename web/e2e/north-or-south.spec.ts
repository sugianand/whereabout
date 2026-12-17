import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { shortDay } from "../src/lib/dayWords";
import { hemisphereOf, type Hemisphere } from "../src/lib/game/hemisphere";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; lat: number }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const LAT = new Map(CATALOG.map((p) => [p.id, p.lat]));

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** The side of the equator of the photo on screen, read from the catalog's own latitude. */
async function sideOnScreen(page: Page): Promise<Hemisphere> {
  await expect(page.getByTestId("hemi-north")).toBeEnabled();
  const photo = page.getByTestId("hemi-photo");
  await expect(photo).toHaveAttribute("data-photo", /.+/);
  return hemisphereOf(LAT.get((await photo.getAttribute("data-photo"))!)!);
}

const other = (s: Hemisphere): Hemisphere => (s === "north" ? "south" : "north");

test("North or south? opens from the Games menu, plays a run to the first miss against Atlas, and keeps the best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./equator");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /North or south\?/ }).click();
  await expect(page.getByText("North or south? Which side of the equator")).toBeVisible();
  const { width, height } = page.viewportSize()!;
  // Both sides sit on screen, under a photo big enough to read.
  for (const side of ["north", "south"] as const) {
    const button = page.getByTestId(`hemi-${side}`);
    await expect(button).toBeEnabled();
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  }
  expect((await page.getByTestId("hemi-photo").boundingBox())!.height).toBeGreaterThan(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  // Three right calls (the second by key), then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 4; n++) {
    const truth = await sideOnScreen(page);
    const pick = n < 3 ? truth : other(truth);
    if (n === 1) await page.keyboard.press(pick === "north" ? "1" : "2");
    else await page.getByTestId(`hemi-${pick}`).click();
    await expect(card.getByRole("heading")).toHaveText(n < 3 ? "Right" : "Wrong");
    await expect(card).toContainText(/\d+\.\d° [NS]: (north|south) of the equator\./);
    await expect(card).toContainText(/Atlas never pinned|Atlas called (north|south)/);
    // On the miss, how far over the equator the photo sat.
    if (n === 3) {
      await expect(card.getByTestId("hemi-miss-line")).toHaveText(
        /^Your call crossed the equator: the photo sat [\d,]+ (km|mi) (north|south) of it, a (slip|wild miss)\.$/,
      );
    } else await expect(card.getByTestId("hemi-miss-line")).toHaveCount(0);
    // The strip from pole to pole marks the photo's latitude, inside the card.
    const mark = (await card.getByTestId("hemi-strip-photo").boundingBox())!;
    expect(mark.x).toBeGreaterThanOrEqual(0);
    expect(mark.x + mark.width).toBeLessThanOrEqual(width + 1);
    // The answer card fits the screen, with its button in reach.
    const box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    if (n < 3) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await expect(card).toContainText("Run over: 3 in a row. That's your new best!");
  // The run summed up by side, north above south, inside the card (whose fit the loop checked):
  // the four photos tallied, three of them right.
  const tally = card.getByRole("list", { name: "This run by side" });
  const cells = tally.getByRole("listitem");
  await expect(cells).toHaveCount(2);
  const said = (await cells.allTextContents()).join(" ");
  const sums = [...said.matchAll(/You (\d+) of (\d+)\./g)];
  expect(sums.reduce((n, m) => n + Number(m[1]), 0)).toBe(3);
  expect(sums.reduce((n, m) => n + Number(m[2]), 0)).toBe(4);
  const [north, south] = await Promise.all(
    [0, 1].map(async (i) => (await cells.nth(i).boundingBox())!),
  );
  expect(north.y + north.height).toBeLessThanOrEqual(south.y + 1);
  expect(north.x).toBe(south.x);
  await expect(card.getByRole("button", { name: "Start a new run" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card).toBeHidden();
  await expect(page.getByText("Streak").locator("xpath=following-sibling::dd")).toHaveText("0");

  // The best is kept, and the Games menu shows it beside the game's name.
  await page.reload();
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("3");
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByTestId("best-north-or-south")).toHaveText("Best: 3 in a row");
  expect(errors).toEqual([]);
});

test("today's North or south? deals the day once, keeps each call through a reload, and shares squares", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const { width, height } = page.viewportSize()!;

  await page.goto("./north-or-south");
  await page.getByRole("link", { name: "Today's run" }).click();
  await expect(page.getByText(`North or south?, today's run (${shortDay(today)})`)).toBeVisible();
  await expect(page.getByText("Best")).toHaveCount(0);

  // One right call, then a reload picks up at the next photo with the streak kept.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // The photo has no id until the run is dealt, which sideOnScreen waits for.
  const call = await sideOnScreen(page);
  const first = await page.getByTestId("hemi-photo").getAttribute("data-photo");
  await page.getByTestId(`hemi-${call}`).click();
  await expect(card.getByRole("heading")).toHaveText("Right");
  await page.reload();
  await expect(page.getByText("Streak").locator("xpath=following-sibling::dd")).toHaveText("1");
  await sideOnScreen(page);
  await expect(page.getByTestId("hemi-photo")).not.toHaveAttribute("data-photo", first!);

  // Then a miss ends the day, with the share in place of a new run.
  await page.getByTestId(`hemi-${other(await sideOnScreen(page))}`).click();
  await expect(card.getByRole("heading")).toHaveText("Wrong");
  await expect(card).toContainText("Today's run is over: 1 in a row.");
  await expect(card.getByRole("button", { name: "Start a new run" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Share today's run" })).toBeVisible();
  const box = (await card.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);

  // A reload shows the day's result, never the photos again.
  await page.reload();
  await expect(page.getByRole("heading", { name: "1 in a row" })).toBeVisible();
  await expect(page.getByText(/The next run is dealt in \d+/)).toBeVisible();
  await expect(page.getByTestId("hemi-north")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });
  await page.getByRole("button", { name: "Share today's run" }).click();
  await expect(page.getByText("Result copied. Paste it anywhere.")).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  expect(sent).toContain(`Whereabout · North or south? · ${today}\n🌐 1 photo in a row\n🟩🟥\n`);
  expect(sent).toMatch(/\/whereabout\/north-or-south\/daily\/?$/);
  // Today's run never touches the free runs' best.
  expect(await page.evaluate(() => localStorage.getItem("whereabout:hemisphere-best"))).toBe(null);
  expect(errors).toEqual([]);
});

test("each call counts once on Your map's sense of the hemispheres, by the photo's side, with the lean", async ({
  page,
}) => {
  await page.goto("./north-or-south");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // One right call, then a miss that ends the run; note each photo's side.
  const truths: Hemisphere[] = [];
  for (const wrong of [false, true]) {
    const truth = await sideOnScreen(page);
    truths.push(truth);
    await page.getByTestId(`hemi-${wrong ? other(truth) : truth}`).click();
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Wrong" : "Right");
    if (!wrong) await card.getByRole("button", { name: "Next photo" }).click();
  }

  await page.goto("./map");
  const section = page.getByTestId("hemi-sense");
  await expect(
    section.getByRole("heading", { name: "Your sense of the hemispheres" }),
  ).toBeVisible();
  await expect(page.getByTestId("hemi-sense-line")).toContainText(
    "Over 2 calls you put 1 right (50%)",
  );
  const shown = await page
    .getByTestId("hemi-sense-side")
    .evaluateAll((els) =>
      els.map((e) => [e.getAttribute("data-side"), Number(e.getAttribute("data-calls"))]),
    );
  const expected = (["north", "south"] as const)
    .map((s): [string, number] => [s, truths.filter((t) => t === s).length])
    .filter(([, n]) => n > 0);
  expect(shown).toEqual(expected);
  // The miss called the photo's other side.
  await expect(page.getByTestId("hemi-sense-lean")).toContainText(
    truths[1] === "south" ? "you lean north." : "you lean south.",
  );
  // A reload counts nothing again, and the section fits the page.
  await page.reload();
  await expect(page.getByTestId("hemi-sense-line")).toContainText("Over 2 calls");
  await section.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("a North or south? run challenges a friend, who plays the same photos and sees the sender's calls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { width, height } = page.viewportSize()!;
  await page.goto("./north-or-south");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });

  // One right call, then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const photos: string[] = [];
  for (let n = 0; n < 2; n++) {
    const truth = await sideOnScreen(page);
    photos.push((await page.getByTestId("hemi-photo").getAttribute("data-photo"))!);
    await page.getByTestId(`hemi-${n === 0 ? truth : other(truth)}`).click();
    if (n === 0) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await card.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(card.getByText(/Challenge link copied/)).toBeVisible();
  const box = (await card.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  const link = sent.split("\n").at(-1)!;
  expect(link).toMatch(
    new RegExp(`/whereabout/north-or-south/?\\?challenge=${photos.join("\\.")}_[0-9a-z]+_1$`),
  );

  // The friend plays the same photos, and sees each call of the sender's once theirs is in.
  await page.goto(link);
  await expect(page.getByText("A friend's challenge: 1 in a row to beat.")).toBeVisible();
  for (let n = 0; n < 3; n++) {
    const truth = await sideOnScreen(page);
    if (n < 2)
      await expect(page.getByTestId("hemi-photo")).toHaveAttribute("data-photo", photos[n]);
    await page.getByTestId(`hemi-${n < 2 ? truth : other(truth)}`).click();
    await expect(card.getByTestId("hemi-friend")).toHaveText(
      n === 0
        ? `Your friend called it ${truth}, and got it.`
        : n === 1
          ? `Your friend called it ${other(truth)}: wrong. Their run ended here, at 1 in a row.`
          : "You're past your friend's 1 in a row.",
    );
    if (n < 2) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await expect(card.getByTestId("hemi-challenge-line")).toHaveText(
    "Run over: 2 in a row. You beat your friend's 1 in a row by 1.",
  );
  await expect(card.getByRole("button", { name: "Send yours back" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Share head to head" })).toBeVisible();
  const end = (await card.boundingBox())!;
  expect(end.y).toBeGreaterThanOrEqual(0);
  expect(end.y + end.height).toBeLessThanOrEqual(height + 1);
  expect(end.x + end.width).toBeLessThanOrEqual(width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  // A friend's run never counts as a best.
  expect(await page.evaluate(() => localStorage.getItem("whereabout:hemisphere-best"))).toBe("1");
  expect(errors).toEqual([]);
});

test("North or south? near the line deals only photos inside the tropics, with a best of its own", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { width, height } = page.viewportSize()!;
  await page.goto("./north-or-south");
  await page.getByRole("link", { name: "Near the line" }).click();
  await expect(
    page.getByText("North or south? near the line: every photo is inside the tropics."),
  ).toBeVisible();

  // Two right calls inside the tropics, then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 3; n++) {
    const truth = await sideOnScreen(page);
    const id = (await page.getByTestId("hemi-photo").getAttribute("data-photo"))!;
    expect(Math.abs(LAT.get(id)!)).toBeLessThan(23.4);
    await page.getByTestId(`hemi-${n < 2 ? truth : other(truth)}`).click();
    if (n < 2) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await expect(card).toContainText("Run over: 2 in a row. That's your new best!");
  const box = (await card.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  // Kept apart from the free runs' best.
  expect(
    await page.evaluate(() => localStorage.getItem("whereabout:hemisphere-tropics-best")),
  ).toBe("2");
  expect(await page.evaluate(() => localStorage.getItem("whereabout:hemisphere-best"))).toBe(null);
  await page.getByRole("link", { name: "Free runs" }).click();
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("0");
  expect(errors).toEqual([]);
});

test("Your map's practice link deals a run weighted to the side you miss, with no best", async ({
  page,
}) => {
  // Two southern photos called north: south is the side to practise.
  await page.addInitScript(() => {
    if (localStorage.getItem("whereabout:hemisphere-calls")) return;
    localStorage.setItem(
      "whereabout:hemisphere-calls",
      JSON.stringify([
        { truth: 1, pick: 0, atlas: 1 },
        { truth: 1, pick: 0, atlas: null },
      ]),
    );
  });
  await page.goto("./map");
  await expect(page.getByTestId("hemi-sense-lean")).toContainText("you lean north.");
  await page
    .getByTestId("hemi-sense")
    .getByRole("link", { name: "Practise the side you miss" })
    .click();
  await expect(
    page.getByText("North or south?, practice: mostly photos south of the equator"),
  ).toBeVisible();
  await expect(page.getByText("Best", { exact: true })).toBeHidden();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const truth = await sideOnScreen(page);
  await page.getByTestId(`hemi-${other(truth)}`).click();
  await expect(card).toContainText("Run over: 0 in a row.");
  await expect(card.getByRole("button", { name: /Challenge a friend/ })).toHaveCount(0);
  const { width, height } = page.viewportSize()!;
  const box = (await card.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  expect(await page.evaluate(() => localStorage.getItem("whereabout:hemisphere-best"))).toBeNull();
});
