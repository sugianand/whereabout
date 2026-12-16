import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { continentOf } from "../src/lib/continents";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
type Spot = { lng: number; lat: number };
const CATALOG = new Map(
  (
    JSON.parse(readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8")) as ({
      id: string;
      country: string;
    } & Spot)[]
  ).map((p) => [p.id, p]),
);

// Kilometres: a language region that reads distances in them.
test.use({ locale: "de-DE" });

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** The photo on screen, once its continents can be picked. */
async function onPhoto(page: Page) {
  await expect(page.getByTestId("luck-continent-1")).toBeEnabled();
  const id = (await page.locator("main[data-photo]").getAttribute("data-photo"))!;
  return CATALOG.get(id)!;
}

/** Drop the pin with the keyboard and walk it to within a degree of `target` (Shift moves 10°). */
async function pinNear(page: Page, target: Spot) {
  await page.getByRole("application", { name: /Globe/ }).focus();
  await page.keyboard.press("Enter");
  const status = await page.getByText(/^Your pin: /).innerText();
  const m = status.match(/([\d.]+)° ([NS]), ([\d.]+)° ([EW])/)!;
  const lat = Number(m[1]) * (m[2] === "S" ? -1 : 1);
  const lng = Number(m[3]) * (m[4] === "W" ? -1 : 1);
  let dx = Math.round(target.lng - lng);
  if (dx > 180) dx -= 360;
  if (dx < -180) dx += 360;
  const dy = Math.round(target.lat - lat);
  for (const [d, plus, minus] of [
    [dx, "ArrowRight", "ArrowLeft"],
    [dy, "ArrowUp", "ArrowDown"],
  ] as const) {
    const key = d < 0 ? minus : plus;
    const n = Math.abs(d);
    for (let i = 0; i < Math.floor(n / 10); i++) await page.keyboard.press(`Shift+${key}`);
    for (let i = 0; i < n % 10; i++) await page.keyboard.press(key);
  }
}

/** Everything a player taps on the names screen stays inside it. */
async function expectNamesFit(page: Page, prefix: string, count: number) {
  const { width, height } = page.viewportSize()!;
  for (let n = 1; n <= count; n++) {
    const box = (await page.getByTestId(`${prefix}-${n}`).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  expect((await page.getByTestId("luck-photo").boundingBox())!.height).toBeGreaterThan(100);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
}

test("Push your luck runs a photo to a pin, banks, loses a pot, and keeps the best", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./");
  await page.getByRole("button", { name: "Games" }).click();
  await page
    .getByRole("dialog", { name: "Ways to play" })
    .getByRole("link", { name: /^Push your luck/ })
    .click();
  await expect(page).toHaveURL(/\/push-your-luck\/?$/, { timeout: 20_000 });

  const main = page.locator("main");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  const continent = (c: string) => page.locator(`[data-continent="${c}"]`);
  const score = page.getByTestId("luck-score");

  // Photo 1: all the way, the pin walked onto the real place.
  let photo = await onPhoto(page);
  await expect(page.getByTestId("luck-continent-6")).toBeVisible();
  await expect(continent("Antarctica")).toHaveCount(0);
  await expectNamesFit(page, "luck-continent", 6);
  await continent(continentOf(photo.country)!).click();
  await expect(main).toHaveAttribute("data-step", "2");
  await expect(page.getByTestId("luck-pot")).toHaveText("1,000");
  await expectNamesFit(page, "luck-option", 4);
  await page.locator(`[data-country="${photo.country}"]`).click();
  await expect(main).toHaveAttribute("data-step", "3");
  await expect(page.getByRole("button", { name: "Bank 3,000" })).toBeVisible();
  await pinNear(page, photo);
  await page.keyboard.press("g");
  await expect(card.getByRole("heading", { level: 2 })).toHaveText(/^\+[\d,]+: your pin was/);
  await expect(page.getByTestId("luck-atlas")).toHaveText(/^Atlas said /);
  const first = Number((await score.textContent())!.replace(/\D/g, ""));
  expect(first).toBeGreaterThan(3000);
  await card.getByRole("button", { name: "Next photo" }).click();

  // Photo 2: bank the continent.
  photo = await onPhoto(page);
  await continent(continentOf(photo.country)!).click();
  await page.getByRole("button", { name: "Bank 1,000" }).click();
  await expect(card.getByRole("heading", { level: 2 })).toHaveText("Banked 1,000");
  await card.getByRole("button", { name: "Next photo" }).click();

  // Photo 3: a wrong country loses the pot.
  photo = await onPhoto(page);
  await continent(continentOf(photo.country)!).click();
  await page
    .locator(`[data-testid^="luck-option-"]:not([data-country="${photo.country}"])`)
    .first()
    .click();
  await expect(card.getByRole("heading", { level: 2 })).toHaveText("Lost the pot: wrong country");
  await card.getByRole("button", { name: "Next photo" }).click();

  // Photos 4 and 5 by keyboard: the country banked.
  for (let i = 4; i <= 5; i++) {
    photo = await onPhoto(page);
    const c = await continent(continentOf(photo.country)!).getAttribute("aria-keyshortcuts");
    await page.keyboard.press(c!);
    const n = await page
      .locator(`[data-country="${photo.country}"]`)
      .getAttribute("aria-keyshortcuts");
    await page.keyboard.press(n!);
    await expect(main).toHaveAttribute("data-step", "3");
    await page.keyboard.press("b");
    await expect(card.getByRole("heading", { level: 2 })).toHaveText("Banked 3,000");
    await page.keyboard.press("Enter");
  }

  const total = first + 1000 + 6000;
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `${total.toLocaleString("en-US")} points`,
  );
  await expect(page.getByTestId("luck-row")).toHaveCount(5);
  await expect(page.getByText("That's your new best!")).toBeVisible();
  await page.getByRole("button", { name: "Play again" }).click();
  await onPhoto(page);
  await page.getByRole("button", { name: "Games" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Ways to play" })
      .getByText(/^Best: [\d.,]+ of 40[.,]000 points$/),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("a 320px phone fits the continents, the names, the pin and the answer", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./push-your-luck");
  const photo = await onPhoto(page);
  await expectNamesFit(page, "luck-continent", 6);
  await page.locator(`[data-continent="${continentOf(photo.country)}"]`).click();
  await expectNamesFit(page, "luck-option", 4);
  await page.locator(`[data-country="${photo.country}"]`).click();
  const bank = page.getByRole("button", { name: /^Bank/ });
  const box = (await bank.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320 + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(568 + 1);
  await bank.click();
  const next = page.getByRole("button", { name: "Next photo" });
  await expect(next).toBeFocused();
  const nb = (await next.boundingBox())!;
  expect(nb.y + nb.height).toBeLessThanOrEqual(568 + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("on a large phone held sideways the globe for the pin sits under the score", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto("./push-your-luck");
  const photo = await onPhoto(page);
  await page.locator(`[data-continent="${continentOf(photo.country)}"]`).click();
  await page.locator(`[data-country="${photo.country}"]`).click();
  await expect(page.locator(".globe[data-ready]")).toBeVisible({ timeout: 20_000 });
  await expect(async () => {
    const score = (await page.locator(".wb-header > :nth-child(2)").boundingBox())!;
    const globe = (await page.locator(".wb-globe-frame").boundingBox())!;
    expect(globe.y).toBeGreaterThanOrEqual(score.y + score.height);
    expect(globe.height).toBeGreaterThanOrEqual(90);
    const panel = (await page.locator(".wb-globe-panel").boundingBox())!;
    expect(panel.y + panel.height).toBeLessThanOrEqual(390);
  }).toPass({ timeout: 5_000 });
});

test("today's Push your luck deals the day's five once, picks up after a reload, and shares squares", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  const bankContinent = async () => {
    const photo = await onPhoto(page);
    await page.locator(`[data-continent="${continentOf(photo.country)}"]`).click();
    await page.getByRole("button", { name: "Bank 1,000" }).click();
    await expect(card.getByRole("heading", { level: 2 })).toHaveText("Banked 1,000");
    return photo;
  };

  // The free game links to today's.
  await page.goto("./push-your-luck");
  await onPhoto(page);
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/push-your-luck\/daily\/?$/, { timeout: 20_000 });
  await expect(page.getByText("Push your luck, today: photo 1 of 5")).toBeVisible();
  const first = (await onPhoto(page)).id;

  // Everyone on one day gets the same photos: a fresh player is dealt the same first one.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  expect((await onPhoto(page)).id).toBe(first);

  // Photo 1 banked; once it ends, a reload can't take it back.
  await bankContinent();
  await page.reload();
  await expect(page.getByText("Push your luck, today: photo 2 of 5")).toBeVisible();
  await expect(page.getByTestId("luck-score")).toHaveText("1,000");
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);

  for (let i = 2; i <= 5; i++) {
    await expect(page.getByText(`Push your luck, today: photo ${i} of 5`)).toBeVisible();
    await bankContinent();
    await card.getByRole("button", { name: i === 5 ? "See the result" : "Next photo" }).click();
  }

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("5,000 points");
  await page.reload();
  await expect(heading).toHaveText("5,000 points");
  await expect(page.getByText(/all the way\. The next game is dealt in/)).toBeVisible();
  await expect(page.getByTestId("luck-row")).toHaveCount(5);

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });
  await page.getByRole("button", { name: "Share today's game" }).click();
  await expect(page.getByText("Result copied. Paste it anywhere.")).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  expect(sent).toMatch(
    new RegExp(
      `^Whereabout · Push your luck · ${today}\\n🎰 5,000 of 40,000 · Atlas [\\d,]+\\nAll the way on 0 of 5\\n🟧🟧🟧🟧🟧\\n`,
    ),
  );
  expect(sent).toMatch(/\/whereabout\/push-your-luck\/daily\/?$/);
  expect(await page.evaluate(() => localStorage.getItem("whereabout:push-your-luck-best"))).toBe(
    null,
  );

  // The result fits a 320px phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole("button", { name: "Share today's game" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test("a challenge link deals a friend the same photos and names, with the sender's run after theirs", async ({
  page,
  browser,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const useClipboard = (p: Page) =>
    p.evaluate(() => {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
        },
        configurable: true,
      });
    });
  const sentText = (p: Page) => p.evaluate(() => (window as unknown as { sent: string }).sent);
  /** Name the continent right, then bank it or the country after it. */
  const play = async (p: Page, country: boolean) => {
    const photo = await onPhoto(p);
    await p.locator(`[data-continent="${continentOf(photo.country)}"]`).click();
    const names = await p
      .locator('[data-testid^="luck-option-"]')
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.country!));
    if (country) {
      await p.locator(`[data-country="${photo.country}"]`).click();
      await p.getByRole("button", { name: "Bank 3,000" }).click();
    } else {
      await p.getByRole("button", { name: "Bank 1,000" }).click();
    }
    return { id: photo.id, names };
  };

  // The sender banks every continent.
  await page.goto("./push-your-luck");
  const dealt: { id: string; names: string[] }[] = [];
  for (let i = 0; i < 5; i++) {
    dealt.push(await play(page, false));
    await page.getByRole("button", { name: i === 4 ? "See the result" : "Next photo" }).click();
  }
  await expect(page.getByRole("heading", { name: "5,000 points" })).toBeVisible();
  await useClipboard(page);
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(page.getByText(/^Challenge link copied/)).toBeVisible();
  const link = (await sentText(page)).split("\n").at(-1)!;
  expect(link).toMatch(
    /\/whereabout\/push-your-luck\/?\?challenge=\d+_[\w.-]+_1r\.1r\.1r\.1r\.1r$/,
  );

  // The friend, in a browser of their own, gets the same five, names alike, and banks countries.
  const friend = await browser.newPage({ viewport: page.viewportSize()!, locale: "de-DE" });
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  await friend.goto(link);
  await expect(friend.getByTestId("luck-challenge")).toHaveText(
    "A friend's challenge: 5,000 to beat",
  );
  for (let i = 0; i < 5; i++) {
    await expect(friend.locator("main")).toHaveAttribute("data-photo", dealt[i]!.id);
    const { names } = await play(friend, true);
    expect(names).toEqual(dealt[i]!.names);
    await expect(friend.getByTestId("luck-friend")).toHaveText("Friend: banked 1,000.");
    await friend.getByRole("button", { name: i === 4 ? "See the result" : "Next photo" }).click();
  }
  await expect(friend.getByRole("heading", { name: "15,000 points" })).toBeVisible();
  await expect(friend.getByTestId("luck-challenge-line")).toHaveText(
    "You beat your friend's 5,000 by 10,000.",
  );
  await expect(friend.getByRole("button", { name: "Share head to head" })).toBeVisible();
  await useClipboard(friend);
  await friend.getByRole("button", { name: "Send yours back" }).click();
  const back = await sentText(friend);
  expect(back.split("\n")[1]).toBe("That beats your 5,000. Your turn to push it.");
  expect(back).toMatch(/_2r\.2r\.2r\.2r\.2r$/);
  expect(
    await friend.evaluate(() => localStorage.getItem("whereabout:push-your-luck-best")),
  ).toBeNull();

  await friend.setViewportSize({ width: 320, height: 640 });
  expect(await friend.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    320,
  );
  await friend.close();
  expect(errors).toEqual([]);
});

test("each photo counts on Your map's When to stop, beside Atlas", async ({ page }) => {
  await page.goto("./push-your-luck");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  // Photo 1: on to the country, then banked; photo 2: the continent banked.
  let photo = await onPhoto(page);
  await page.locator(`[data-continent="${continentOf(photo.country)}"]`).click();
  await page.locator(`[data-country="${photo.country}"]`).click();
  await page.getByRole("button", { name: "Bank 3,000" }).click();
  await card.getByRole("button", { name: "Next photo" }).click();
  photo = await onPhoto(page);
  await page.locator(`[data-continent="${continentOf(photo.country)}"]`).click();
  await page.getByRole("button", { name: "Bank 1,000" }).click();
  await expect(page.getByTestId("luck-atlas")).toBeVisible();

  await page.goto("./map");
  const section = page.getByTestId("luck-stops");
  await expect(section.getByRole("heading", { name: "When to stop" })).toBeVisible();
  await expect(page.getByTestId("luck-stops-line")).toContainText(
    "Over 2 photos you kept 4,000 points",
  );
  await expect(page.getByTestId("luck-stops-country-you")).toHaveText(
    "You: Went on 1 of 2 times, right on 1 (100%): 3,000 points where banking would have paid 1,000.",
  );
  await expect(page.getByTestId("luck-stops-pin-you")).toHaveText("You: Always banked (1 chance).");
  // A reload counts nothing again.
  await page.reload();
  await expect(page.getByTestId("luck-stops-line")).toContainText("Over 2 photos");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("a game pinned all the way every time earns All in, with every photo counted toward House edge", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Push your luck", level: 2 })).toBeVisible();
  const allIn = page.getByTestId("stamp-luck-all-in");
  await expect(allIn).toHaveAttribute("data-earned", "false");
  await expect(page.getByTestId("stamp-luck-all-in-progress")).toHaveText(
    "0 of 5 paying pins",
  );
  await expect(page.getByTestId("stamp-luck-house-edge-progress")).toHaveText(
    "0 of 25 photos played",
  );

  await page
    .getByTestId("stamps-luck-intro")
    .getByRole("link", { name: "Push your luck", exact: true })
    .click();
  await expect(page).toHaveURL(/\/push-your-luck\/?$/);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  for (let i = 0; i < 5; i++) {
    const photo = await onPhoto(page);
    await page.locator(`[data-continent="${continentOf(photo.country)}"]`).click();
    await page.locator(`[data-country="${photo.country}"]`).click();
    await expect(page.locator("main")).toHaveAttribute("data-step", "3");
    await pinNear(page, photo);
    await page.keyboard.press("g");
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(/^\+[\d,]+: your pin was/);
    await card.getByRole("button", { name: i === 4 ? "See the result" : "Next photo" }).click();
  }
  await expect(page.getByTestId("luck-row")).toHaveCount(5);

  await page.goto("./stamps");
  await expect(allIn).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-luck-house-edge-progress")).toHaveText(
    "5 of 25 photos played",
  );
  await expect(page.getByTestId("stamp-luck-house-edge")).toContainText(
    /So far: you kept [\d,]+ points, Atlas [\d,]+/,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  expect(errors).toEqual([]);
});
