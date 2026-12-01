import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { continentOf } from "../src/lib/continents";
import { countryName } from "../src/lib/countries";
import { TODAY_GAMES } from "../src/lib/game/today";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; country: string; place: string }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const BY_ID = new Map(CATALOG.map((p) => [p.id, p]));

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

const option = (page: Page, n: number) => page.getByTestId(`pbp-option-${n}`);

/** The country on screen and its four names, once they can be picked. */
async function ready(page: Page) {
  await expect(option(page, 4)).toBeEnabled();
  const country = (await page.locator("main").getAttribute("data-country"))!;
  const names = await Promise.all(
    [1, 2, 3, 4].map(async (n) => (await option(page, n).getAttribute("data-country"))!),
  );
  return { country, names };
}

/** Everything a player taps stays inside the screen. */
async function expectOnScreen(page: Page) {
  const { width, height } = page.viewportSize()!;
  const targets = [
    option(page, 1),
    option(page, 2),
    option(page, 3),
    option(page, 4),
    page.getByTestId("pbp-thumb-1"),
  ];
  for (const target of targets) {
    const box = (await target.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  expect((await page.getByTestId("pbp-photo").boundingBox())!.height).toBeGreaterThan(120);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
}

test("Photo by photo shows a country photo by photo, scores a name by the photos out, and keeps the best", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./");
  await page.getByRole("button", { name: "Games" }).click();
  await page
    .getByRole("dialog", { name: "Ways to play" })
    .getByRole("link", { name: /^Photo by photo/ })
    .click();
  await expect(page).toHaveURL(/\/photo-by-photo\/?$/, { timeout: 20_000 });

  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  const seen = new Set<string>();
  let score = 0;
  for (let i = 0; i < 5; i++) {
    const { country, names } = await ready(page);
    expect(seen.has(country)).toBe(false);
    seen.add(country);
    await expect(
      page.getByText(`Photo by photo: country ${i + 1} of 5`, { exact: true }),
    ).toBeVisible();
    // The four are the country and three more from its continent.
    expect(new Set(names).size).toBe(4);
    expect(names).toContain(country);
    for (const code of names) expect(continentOf(code)).toBe(continentOf(country));
    await expectOnScreen(page);

    // Country i is named right after i + 1 photos, except the last, named wrong after one.
    for (let more = 0; more < Math.min(i, 3); more++) {
      await page.getByRole("button", { name: /^Another photo/ }).click();
    }
    const shown = Math.min(i, 3) + 1;
    await expect(page.locator("main")).toHaveAttribute("data-shown", String(shown));
    await expect(page.getByTestId("pbp-worth")).toContainText(`scores ${5 - shown}`);
    const wrong = i === 4;
    const pick = wrong ? names.find((c) => c !== country)! : country;
    await option(page, names.indexOf(pick) + 1).click();

    if (!wrong) score += 5 - shown;
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(
      wrong ? /^Wrong: it was / : new RegExp(`^Right after ${shown} photos?: .*\\+${5 - shown}$`),
    );
    await expect(page.getByTestId("pbp-score")).toHaveText(String(score));
    // All four photos come out, each the country's own, with their places on the card.
    const ids = await page
      .locator('[data-testid^="pbp-thumb-"]')
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.photo!));
    expect(ids).toHaveLength(4);
    for (const id of ids) {
      expect(BY_ID.get(id)!.country).toBe(country);
      // Each place without its last part, the country, which the heading names.
      const place = BY_ID.get(id)!.place.split(", ");
      await expect(page.getByTestId("pbp-places")).toContainText(
        place.length > 1 ? place.slice(0, -1).join(", ") : place[0],
      );
    }
    await expect(page.getByTestId("pbp-atlas")).toContainText(/^Atlas /);
    await card.getByRole("button", { name: i === 4 ? "See the result" : "Next country" }).click();
  }

  await expect(page.getByRole("heading", { name: `${score} of 20 points` })).toBeVisible();
  await expect(page.getByTestId("pbp-final")).toContainText("You named 4 of 5 countries");
  await expect(page.getByTestId("pbp-row")).toHaveCount(5);
  await expect(page.getByText("That's your new best!")).toBeVisible();

  // The best shows in the Games menu.
  await page.getByRole("button", { name: "Play again" }).click();
  await ready(page);
  await page.getByRole("button", { name: "Games" }).click();
  await expect(
    page.getByRole("dialog", { name: "Ways to play" }).getByText(`Best: ${score} of 20 points`),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("a 320px phone fits the photos, the names and the answer without scrolling sideways", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./photo-by-photo");
  const { country, names } = await ready(page);
  await expectOnScreen(page);
  for (let more = 0; more < 3; more++) await page.keyboard.press("n");
  await expect(page.getByRole("button", { name: "That's every photo" })).toBeDisabled();
  await expectOnScreen(page);
  await page.keyboard.press(String(names.indexOf(country) + 1));
  const next = page.getByRole("button", { name: "Next country" });
  await expect(next).toBeFocused();
  const box = (await next.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(568 + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("today's Photo by photo deals the day's five once, picks up after a reload, and shares squares", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const main = page.locator("main");

  // The free game links to today's.
  await page.goto("./photo-by-photo");
  await ready(page);
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/photo-by-photo\/daily\/?$/, { timeout: 20_000 });
  await expect(page.getByText("Photo by photo, today: country 1 of 5")).toBeVisible();
  const first = await ready(page);
  const firstPhoto = await page.getByTestId("pbp-thumb-1").getAttribute("data-photo");

  // Everyone on one day gets the same country, photo and names: a fresh player is dealt them too.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  expect(await ready(page)).toEqual(first);
  await expect(page.getByTestId("pbp-thumb-1")).toHaveAttribute("data-photo", firstPhoto!);

  // Country 1 named right after two photos; once named, a reload can't take it back.
  await page.keyboard.press("n");
  await expect(main).toHaveAttribute("data-shown", "2");
  await option(page, first.names.indexOf(first.country) + 1).click();
  await expect(page.getByTestId("pbp-score")).toHaveText("3");
  await page.reload();
  await expect(page.getByText("Photo by photo, today: country 2 of 5")).toBeVisible();
  await expect(main).toHaveAttribute("data-shown", "1");
  await expect(page.getByTestId("pbp-score")).toHaveText("3");
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);

  // The rest right on the first photo.
  for (let i = 2; i <= 5; i++) {
    await expect(page.getByText(`Photo by photo, today: country ${i} of 5`)).toBeVisible();
    const { country, names } = await ready(page);
    await page.keyboard.press(String(names.indexOf(country) + 1));
    await page.getByRole("button", { name: i === 5 ? "See the result" : "Next country" }).click();
  }

  // The day's result, again after a reload: never dealt a second time.
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("19 of 20 points");
  await page.reload();
  await expect(heading).toHaveText("19 of 20 points");
  await expect(
    page.getByText(/You named 5 of 5 countries, Atlas \d\. The next game is dealt in/),
  ).toBeVisible();
  await expect(page.getByTestId("pbp-row")).toHaveCount(5);
  await expect(page.getByTestId("pbp-option-1")).toHaveCount(0);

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
      `^Whereabout · Photo by photo · ${today}\\n📷 19 of 20 · Atlas \\d+\\n5 of 5 named from 6 photos\\n🟨🟩🟩🟩🟩\\n`,
    ),
  );
  expect(sent).toMatch(/\/whereabout\/photo-by-photo\/daily\/?$/);
  expect(sent).not.toContain(countryName(first.country));

  // The free game's best is its own, and Today counts the day once it is one of its games.
  expect(await page.evaluate(() => localStorage.getItem("whereabout:photo-by-photo-best"))).toBe(
    null,
  );
  const since = TODAY_GAMES.find((g) => g.id === "photo-by-photo")!.since!;
  if (today >= since) {
    await page.goto("./today");
    const row = page.getByTestId("today-photo-by-photo");
    await expect(row).toHaveAttribute("data-status", "done");
    await expect(row).toContainText("19 of 20");
  }

  // The result fits a 320px phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./photo-by-photo/daily");
  await expect(heading).toHaveText("19 of 20 points");
  const share = page.getByRole("button", { name: "Share today's game" });
  const box = (await share.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320 + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test("a challenge link deals a friend the same countries, photos and names, with the sender's play after theirs", async ({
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

  // The sender names every country right on its first photo but the last, wrong.
  await page.goto("./photo-by-photo");
  const dealt: { country: string; names: string[]; photo: string }[] = [];
  for (let i = 0; i < 5; i++) {
    const { country, names } = await ready(page);
    const photo = (await page.getByTestId("pbp-thumb-1").getAttribute("data-photo"))!;
    dealt.push({ country, names, photo });
    const pick = i === 4 ? names.find((c) => c !== country)! : country;
    await option(page, names.indexOf(pick) + 1).click();
    await page.getByRole("button", { name: i === 4 ? "See the result" : "Next country" }).click();
  }
  await expect(page.getByRole("heading", { name: "16 of 20 points" })).toBeVisible();
  await useClipboard(page);
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(page.getByText(/^Challenge link copied/)).toBeVisible();
  const text = await sentText(page);
  const link = text.split("\n").at(-1)!;
  expect(link).toMatch(
    /\/whereabout\/photo-by-photo\/?\?challenge=\d+_[\w.-]+_1r\.1r\.1r\.1r\.1w$/,
  );
  for (const { country } of dealt) expect(text).not.toContain(countryName(country));

  // The friend, in a browser of their own, gets the same five, photo and names alike.
  const friend = await browser.newPage({ viewport: page.viewportSize()! });
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  await friend.goto(link);
  await expect(friend.getByTestId("pbp-challenge")).toHaveText("A friend's challenge: 16 to beat");
  for (let i = 0; i < 5; i++) {
    const { country, names } = await ready(friend);
    expect({ country, names }).toEqual({ country: dealt[i]!.country, names: dealt[i]!.names });
    await expect(friend.getByTestId("pbp-thumb-1")).toHaveAttribute("data-photo", dealt[i]!.photo);
    await expect(friend.getByTestId("pbp-friend")).toHaveCount(0);
    // Right on every one, after two photos.
    await friend.keyboard.press("n");
    await friend.keyboard.press(String(names.indexOf(country) + 1));
    await expect(friend.getByTestId("pbp-friend")).toHaveText(
      i === 4 ? "Friend: wrong after 1 photo, 0." : "Friend: right after 1 photo, +4.",
    );
    await friend.getByRole("button", { name: i === 4 ? "See the result" : "Next country" }).click();
  }
  await expect(friend.getByRole("heading", { name: "15 of 20 points" })).toBeVisible();
  await expect(friend.getByTestId("pbp-challenge-line")).toHaveText("Your friend's 16 wins, by 1.");
  await expect(friend.getByRole("button", { name: "Share head to head" })).toBeVisible();
  await useClipboard(friend);
  await friend.getByRole("button", { name: "Send yours back" }).click();
  const back = await sentText(friend);
  expect(back.split("\n")[1]).toBe("Your 16 wins this time. Try them again?");
  expect(back).toMatch(/_2r\.2r\.2r\.2r\.2r$/);
  expect(
    await friend.evaluate(() => localStorage.getItem("whereabout:photo-by-photo-best")),
  ).toBeNull();

  // The end fits a 320px phone.
  await friend.setViewportSize({ width: 320, height: 640 });
  expect(await friend.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    320,
  );
  await friend.close();
  expect(errors).toEqual([]);
});

test("each country named counts on Your map's How early you call it, beside Atlas", async ({
  page,
}) => {
  await page.goto("./photo-by-photo");
  for (let i = 0; i < 2; i++) {
    const { country, names } = await ready(page);
    if (i === 1) await page.keyboard.press("n");
    await page.keyboard.press(String(names.indexOf(country) + 1));
    await expect(page.getByTestId("pbp-atlas")).toBeVisible();
    await page.getByRole("button", { name: "Next country" }).click();
  }
  await page.goto("./map");
  const section = page.getByTestId("pbp-calls");
  await expect(section.getByRole("heading", { name: "How early you call it" })).toBeVisible();
  await expect(page.getByTestId("pbp-calls-line")).toContainText(
    "Over 2 countries you named them after 1.5 photos on average and were right on 2 (100%)",
  );
  const rows = page.getByTestId("pbp-calls-row");
  await expect(rows.nth(0)).toContainText("1 of 1 right (100%)");
  await expect(rows.nth(1)).toContainText("1 of 1 right (100%)");
  await expect(page.getByTestId("pbp-calls-continent").first()).toBeVisible();
  // A reload counts nothing again.
  await page.reload();
  await expect(page.getByTestId("pbp-calls-line")).toContainText("Over 2 countries");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("a perfect game earns First look, with every country counted toward Quick draw", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Photo by photo", level: 2 })).toBeVisible();
  const firstLook = page.getByTestId("stamp-pbp-first-look");
  await expect(firstLook).toHaveAttribute("data-earned", "false");
  await expect(page.getByTestId("stamp-pbp-first-look-progress")).toHaveText("0 of 20 points");
  await expect(page.getByTestId("stamp-pbp-quick-draw-progress")).toHaveText(
    "0 of 25 countries named",
  );

  await page
    .getByTestId("stamps-pbp-intro")
    .getByRole("link", { name: "Photo by photo", exact: true })
    .click();
  await expect(page).toHaveURL(/\/photo-by-photo\/?$/);
  for (let i = 0; i < 5; i++) {
    const { country, names } = await ready(page);
    await page.keyboard.press(String(names.indexOf(country) + 1));
    await page.getByRole("button", { name: i === 4 ? "See the result" : "Next country" }).click();
  }
  await expect(page.getByRole("heading", { name: "20 of 20 points" })).toBeVisible();

  await page.goto("./stamps");
  await expect(firstLook).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-pbp-quick-draw-progress")).toHaveText(
    "5 of 25 countries named",
  );
  await expect(page.getByTestId("stamp-pbp-quick-draw")).toContainText(
    /So far: you 20 points, Atlas \d+/,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  expect(errors).toEqual([]);
});
