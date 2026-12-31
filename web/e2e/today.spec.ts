import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { TODAY_GAMES } from "../src/lib/game/today";
import { coloursSettled } from "./fixtures/colours";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

/** The daily games dealt on `day`: a game joins Today from its own first day. */
const dealtOn = (day: string) => TODAY_GAMES.filter((g) => !g.since || g.since <= day).length;
const utcDay = (msAgo = 0) => new Date(Date.now() - msAgo).toISOString().slice(0, 10);

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

test("Today lists every daily game from the Games menu, follows a real run, and shares the day", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const today = new Date().toISOString().slice(0, 10);

  // In from the Games menu of a round.
  await page.goto("./");
  await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
  await page.getByRole("button", { name: "Games" }).click();
  await page
    .getByRole("dialog", { name: "Ways to play" })
    .getByRole("link", { name: /^Today/ })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByTestId("today-standing")).toContainText(
    new RegExp(`^0 of ${dealtOn(today)} played\\. The next deal is in \\d`),
  );
  const games = page.getByRole("list", { name: "Today's games" }).getByRole("listitem");
  await expect(games).toHaveCount(dealtOn(today));
  await expect(page.getByRole("button", { name: "Share your day" })).toHaveCount(0);

  // Fits a phone, whole.
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll).toBeLessThanOrEqual(page.viewportSize()!.width);

  // A real answer in today's Further North shows up when you come back.
  await page.getByTestId("today-further-north").click();
  await page.getByRole("button", { name: "Photo 1 is further north" }).click();
  await expect
    .poll(() =>
      page.evaluate(
        (day) =>
          !!(
            JSON.parse(localStorage.getItem("whereabout:further-north-daily") ?? "{}") as Record<
              string,
              unknown
            >
          )[day],
        today,
      ),
    )
    .toBe(true);
  await page.goto("./today");
  await expect(page.getByTestId("today-further-north")).toHaveAttribute(
    "data-status",
    /^(going|done)$/,
  );

  // The other games' days, as each of them keeps them.
  await page.evaluate((day) => {
    localStorage.setItem("whereabout:daily-scores", JSON.stringify({ [day]: 18240 }));
    localStorage.setItem(
      "whereabout:further-north-daily",
      JSON.stringify({ [day]: { streak: 6, atlasRight: 3, atlasPlayed: 7, ended: "miss" } }),
    );
    localStorage.setItem(
      "whereabout:odd-one-out-daily",
      JSON.stringify({ [day]: { streak: 2, atlasRight: 1, atlasPlayed: 2, ended: null } }),
    );
  }, today);
  await page.reload();
  await expect(page.getByTestId("today-standing")).toContainText(`2 of ${dealtOn(today)} played`);
  // The bar under the count fills with the two finished, and spans the page's column on a phone.
  const bar = page.getByRole("meter", { name: "Today's games finished" });
  await expect(bar).toHaveAttribute("aria-valuenow", "2");
  await expect(page).toHaveTitle(`Today · 2 of ${dealtOn(today)} played — Whereabout`);
  const track = (await bar.boundingBox())!;
  const fill = (await bar.locator("div").boundingBox())!;
  expect(track.x + track.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(fill.width).toBeGreaterThan(0);
  expect(fill.width).toBeLessThan(track.width / 2);
  await expect(page.getByTestId("today-daily-five")).toContainText("18,240 of 25,000");
  await expect(page.getByTestId("today-further-north")).toContainText("Atlas: 3 of 7");
  await expect(page.getByTestId("today-odd-one-out")).toHaveAttribute("data-status", "going");
  await expect(page.getByTestId("today-which-way")).toHaveAttribute("data-status", "new");

  // Atlas's day: Further North, which Atlas played all through, is yours; the Daily Five has no call.
  const rival = page.getByRole("region", { name: "Atlas's day" });
  await expect(rival.getByTestId("atlas-day-call")).toHaveText("You took the day from Atlas, 1–0.");
  await expect(rival.getByTestId("atlas-day-further-north")).toContainText("You 6 · Atlas 3 right");
  await expect(rival.getByTestId("atlas-day-uncalled")).toContainText("No call on Daily Five");
  const box = (await rival.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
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
  await page.getByRole("button", { name: "Share your day" }).click();
  await expect(page.getByText("Result copied. Paste it anywhere.")).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  expect(sent).toContain(`Whereabout · Today · ${today}\n2 of ${dealtOn(today)} daily games\n`);
  expect(sent).toContain("🌍 Daily Five: 18,240 of 25,000\n");
  expect(sent).toContain(
    "⬆️ Further North: 6 pairs in a row\n🤖 You took the day from Atlas, 1–0\n",
  );
  expect(sent).not.toContain("Odd one out");
  expect(sent).toMatch(/\/whereabout\/today\/?$/);

  // A card opens that game's day.
  await page.getByTestId("today-how-far").click();
  await expect(page).toHaveURL(/\/how-far\/daily/);
  expect(errors).toEqual([]);
});

test("the list narrows to the games still to play, and stays so after a visit to one", async ({
  page,
}) => {
  const day = utcDay();
  const total = dealtOn(day);
  await page.goto("./today");
  await expect(page.getByTestId("today-standing")).toContainText(`0 of ${total} played`);
  await expect(page.getByRole("group", { name: "Games to list" })).toHaveCount(0);

  // The Daily Five played, and Left or right? left part way.
  await page.evaluate((day) => {
    localStorage.setItem("whereabout:daily-scores", JSON.stringify({ [day]: 18240 }));
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: null };
    localStorage.setItem("whereabout:left-right-daily", JSON.stringify({ [day]: run }));
  }, day);
  await page.reload();
  const games = page.getByRole("list", { name: "Today's games" }).getByRole("listitem");
  const left = page.getByRole("button", { name: `Still to play: ${total - 1}` });
  await expect(games).toHaveCount(total);
  await left.click();
  await expect(games).toHaveCount(total - 1);
  await expect(page.getByTestId("today-daily-five")).toHaveCount(0);
  // The run under way heads the list, ahead of the games not started.
  await expect(games.first().getByTestId("today-left-right")).toBeVisible();
  await expect(games.nth(1).getByTestId("today-further-north")).toBeVisible();

  // Both buttons stay thumb-sized and inside the page, down to a 320px phone.
  for (const width of [page.viewportSize()!.width, 320]) {
    await page.setViewportSize({ width, height: 700 });
    for (const button of await page
      .getByRole("group", { name: "Games to list" })
      .getByRole("button")
      .all()) {
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  }
  const axe = await new AxeBuilder({ page }).include("[aria-label='Games to list']").analyze();
  expect(axe.violations).toEqual([]);

  await page.getByTestId("today-further-north").click();
  await expect(page).toHaveURL(/\/further-north\/daily/);
  await page.goBack();
  await expect(left).toHaveAttribute("aria-pressed", "true");
  await expect(games).toHaveCount(total - 1);
});

test("Today picks a game not started yet, picks another on a tap, thumb-sized down to a 320px phone", async ({
  page,
}) => {
  await page.goto("./today");
  const pick = page.getByTestId("today-pick");
  const again = page.getByRole("button", { name: "Pick another" });
  const named = await pick.textContent();
  await again.click();
  await expect(pick).not.toHaveText(named!);
  await expect(page).toHaveURL(/\/today\/?$/);
  for (const width of [page.viewportSize()!.width, 320]) {
    await page.setViewportSize({ width, height: 700 });
    for (const control of [pick, again]) {
      const box = (await control.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
  }
  const href = await pick.getAttribute("href");
  const card = page.getByRole("list", { name: "Today's games" }).locator(`a[href="${href}"]`);
  await expect(card).toHaveAttribute("data-status", "new");
  await pick.click();
  await expect(page).not.toHaveURL(/\/today\/?$/);
  // The game's page has its own title, not Today's count.
  await expect(page).not.toHaveTitle(/played/);
});

test("once every game is played, Today offers a quick game's free run instead", async ({
  page,
}) => {
  await page.goto("./today");
  await page.evaluate(keepDays, { full: [utcDay()], partly: utcDay(3 * 86_400_000) });
  await page.reload();
  await expect(page.getByTestId("today-standing")).toHaveText(/^All \d+ played/);
  await expect(page.getByRole("meter", { name: "Today's games finished" })).toHaveAttribute(
    "aria-valuetext",
    /^(\d+) of \1 played$/,
  );
  await expect(page.getByTestId("today-pick")).toHaveCount(0);
  const run = page.getByRole("link", { name: /^Free run: / });
  for (const width of [page.viewportSize()!.width, 320]) {
    await page.setViewportSize({ width, height: 700 });
    const box = (await run.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
  const href = (await run.getAttribute("href"))!;
  expect(href).not.toMatch(/daily/);
  await run.click();
  await expect(page).toHaveURL(new RegExp(`${href}/?$`));
});

test("a day made full is marked on Today once, with the run of full days, on a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./today");
  // Today has read the empty day before the games are kept, so the visit that marks it is the next.
  await expect(page.getByTestId("today-standing")).toHaveText(/^0 of \d+ played/);
  await page.evaluate(keepDays, {
    full: [utcDay(), utcDay(86_400_000)],
    partly: utcDay(3 * 86_400_000),
  });
  await page.reload();
  const note = page.getByTestId("today-full-day");
  await expect(note).toContainText("Full dayEvery game played today. 2 full days in a row.");
  const box = (await note.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  // The day's share is in the note, the only one on the page, and fits the phone.
  const share = note.getByRole("button", { name: "Share your day" });
  await expect(page.getByRole("button", { name: "Share your day" })).toHaveCount(1);
  const shareBox = (await share.boundingBox())!;
  expect(shareBox.height).toBeGreaterThanOrEqual(44);
  expect(shareBox.x + shareBox.width).toBeLessThanOrEqual(box.x + box.width);
  // The next visit the same day doesn't mark it again.
  await page.reload();
  await expect(page.getByTestId("today-standing")).toHaveText(/^All \d+ played/);
  await expect(note).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Share your day" })).toHaveCount(1);
});

test("once the day is full, the Games menu's Today card is gold, away from Today too", async ({
  page,
}) => {
  await page.goto("./today");
  await expect(page.getByTestId("today-standing")).toHaveText(/^0 of \d+ played/);
  await page.evaluate(keepDays, { full: [utcDay()], partly: utcDay(86_400_000) });
  await page.goto("./streak");
  await page.getByRole("button", { name: "Games" }).click();
  const card = page.getByRole("link", { name: /^Today/ });
  await expect(card).toHaveAttribute("data-full", "true");
  await expect(card).toContainText(/All \d+ played, a full day/);
  await expect(page.getByTestId("menu-today-pick")).toHaveCount(0);
});

/**
 * Keeps every daily game finished on each of `full`'s days, as each game keeps it, and two of
 * them on `partly`. Run in the page.
 */
const keepDays = ({ full, partly }: { full: string[]; partly: string }) => {
  const run = { streak: 3, atlasRight: 1, atlasPlayed: 2, ended: "miss" };
  const estimate = { km: 100, ratio: 1.5, points: 700, tooFar: false };
  const pair = { actualKm: 100, you: estimate, atlas: null };
  const pin = { at: { lng: 0, lat: 0 }, km: 10, bearing: 0, found: true };
  const hot = { id: "a", pins: [pin], atlas: null };
  const row = {
    order: ["a", "b", "c", "d"],
    east: ["a", "b", "c", "d"],
    right: [true, true, true, true],
    atlas: null,
  };
  const keep = (key: string, entry: unknown, also: string[] = []) =>
    localStorage.setItem(
      key,
      JSON.stringify(Object.fromEntries([...full, ...also].map((d) => [d, entry]))),
    );
  keep("whereabout:daily-scores", 18240);
  keep("whereabout:further-north-daily", run, [partly]);
  keep("whereabout:odd-one-out-daily", run, [partly]);
  keep("whereabout:which-way-daily", run);
  keep("whereabout:name-country-daily", run);
  keep("whereabout:left-right-daily", run);
  keep("whereabout:clue-mix-daily", run);
  keep("whereabout:how-far-daily", { results: Array(5).fill(pair) });
  keep("whereabout:hot-cold-daily", { results: Array(5).fill(hot), pins: [] });
  keep("whereabout:line-up-daily", { results: Array(5).fill(row) });
  const close = (id: string) => ({ id, wrong: [], atlas: null });
  keep("whereabout:close-up-daily", {
    results: ["a", "b", "c", "d", "e"].map(close),
    wrong: [],
  });
  const call = (id: string) => ({ id, picked: "Arid", truth: "Arid", atlas: null });
  keep("whereabout:which-climate-daily", { results: ["a", "b", "c", "d", "e"].map(call) });
  const ground = (id: string) => ({ id, picked: "Grassland", truth: "Grassland", atlas: null });
  keep("whereabout:on-the-ground-daily", { results: ["a", "b", "c", "d", "e"].map(ground) });
  const ring = { at: { lng: 0, lat: 0 }, ring: 3, km: 100 };
  const bet = (id: string) => ({ id, you: ring, atlas: null });
  keep("whereabout:bullseye-daily", { results: ["a", "b", "c", "d", "e"].map(bet) });
  // So is Spot the clue from 2026-11-23 on.
  const square = (id: string) => ({ id, cell: 0, points: 0, hottest: false });
  keep("whereabout:spot-the-clue-daily", { results: ["a", "b", "c", "d", "e"].map(square) });
  // And Trust Atlas? from 2026-11-25 on.
  const trusted = (id: string) => ({
    id,
    call: "trust",
    atlasRight: true,
    correct: true,
    atlasCall: "trust",
    atlasCorrect: true,
  });
  const tenIds = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
  keep("whereabout:trust-atlas-daily", { results: tenIds.map(trusted) });
  // And Which fooled Atlas? from 2026-11-26 on.
  keep("whereabout:fooled-atlas-daily", run);
  // And Hedge your bets from 2026-11-28 on: all in on the right country, level with Atlas.
  const hedged = (id: string) => ({
    id,
    options: ["FR", "BE", "CH", "LU"],
    chips: [10, 0, 0, 0],
    atlasChips: [10, 0, 0, 0],
    right: 0,
    score: 1000,
    atlasScore: 1000,
  });
  keep("whereabout:hedge-daily", { results: ["a", "b", "c", "d", "e"].map(hedged) });
  // And Match up from 2026-11-30 on: photos 1 and 2 swapped on every board, level with Atlas.
  const board = (p: string) => {
    const ids = [1, 2, 3, 4, 5].map((n) => `${p}${n}`);
    const pairs = {
      ...Object.fromEntries(ids.map((id) => [id, id])),
      [ids[0]]: ids[1],
      [ids[1]]: ids[0],
    };
    return { ids, pairs, atlas: pairs };
  };
  keep("whereabout:match-up-daily", { boards: ["m", "n", "o"].map(board) });
  // And Think like Atlas from 2026-12-01 on: every pin as far from Atlas's as the real place.
  const pinned = (id: string) => ({
    id,
    at: { lng: 0, lat: 9 },
    atlas: { lng: 0, lat: 0 },
    km: 1000,
    missKm: 1000,
  });
  keep("whereabout:think-like-atlas-daily", { results: ["a", "b", "c", "d", "e"].map(pinned) });
  // And Photo by photo from 2026-12-02 on: every country named right on its first photo.
  const named = (country: string) => ({ country, picked: country, shown: 1, atlas: null });
  keep("whereabout:photo-by-photo-daily", {
    results: ["FR", "DE", "IT", "ES", "PT"].map(named),
  });
  // And Push your luck from 2026-12-03 on: every photo's continent banked.
  const continentBanked = (id: string) => ({
    id,
    play: { went: 1, right: true, km: null },
    at: null,
    atlas: null,
  });
  keep("whereabout:push-your-luck-daily", {
    results: ["a", "b", "c", "d", "e"].map(continentBanked),
  });
  // And Second opinion from 2026-12-04 on: every one of Atlas's pins kept.
  const keptPin = (id: string) => ({
    id,
    at: { lng: 0, lat: 0 },
    atlas: { lng: 0, lat: 0 },
    kept: true,
    km: 100,
    atlasKm: 100,
  });
  keep("whereabout:second-opinion-daily", {
    results: ["a", "b", "c", "d", "e"].map(keptPin),
  });
  // And Same country? from 2026-12-05 on: eight pairs, each called "same".
  keep("whereabout:same-country-daily", {
    calls: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
      ids: [`s${i}a`, `s${i}b`],
      countries: ["FR", "FR"],
      call: true,
      atlas: ["FR", "FR"],
    })),
  });
  // And Find the country from 2026-12-06 on: eight rounds, France found in each.
  keep("whereabout:find-country-daily", {
    taps: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
      country: "FR",
      ids: [0, 1, 2, 3].map((j) => `f${i}-${j}`),
      countries: ["FR", "ES", "PT", "IT"],
      pick: 0,
      atlas: [0.6, 0, 0, 0],
    })),
  });
  // And Next door from 2026-12-08 on: eight rounds, Seville found next to Lisbon in each.
  keep("whereabout:next-door-daily", {
    taps: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
      anchor: `n${i}`,
      ids: [0, 1, 2].map((j) => `n${i}-${j}`),
      at: { lng: -9.14, lat: 38.72 },
      places: [
        { lng: -5.98, lat: 37.39 },
        { lng: 18.07, lat: 59.33 },
        { lng: 19.94, lat: 50.06 },
      ],
      pick: 0,
      atlas: [
        { lng: -9.14, lat: 38.72 },
        { lng: -5.98, lat: 37.39 },
        { lng: 18.07, lat: 59.33 },
        { lng: 19.94, lat: 50.06 },
      ],
    })),
  });
  // And How far to the sea? from 2026-12-10 on: six coastal photos called right, level with
  // Atlas's pins.
  keep("whereabout:to-the-sea-daily", {
    calls: [0, 1, 2, 3, 4, 5].map((i) => ({ id: `s${i}`, picked: "coast", km: 3, atlasKm: 4 })),
  });
  // And How far from the equator? from 2026-12-11 on: six tropical photos called right, level
  // with Atlas's pins.
  keep("whereabout:equator-daily", {
    calls: [0, 1, 2, 3, 4, 5].map((i) => ({
      id: `e${i}`,
      picked: "tropics",
      lat: 8,
      atlasLat: 5,
    })),
  });
  // And North or south? from 2026-12-12 on: a run ended at its first photo, a southern one
  // called north.
  keep("whereabout:hemisphere-daily", {
    calls: [{ id: "h0", picked: "north", lat: -33, atlasLat: -30 }],
    dealt: 40,
  });
  // And East or west? from 2026-12-13 on: a run ended at its first photo, a western one
  // called east.
  keep("whereabout:east-west-daily", {
    calls: [{ id: "w0", picked: "east", lng: -74, atlasLng: -70 }],
    dealt: 40,
  });
  // And Four corners from 2026-12-14 on: a run ended at its first photo, a north-western one
  // called north-east.
  keep("whereabout:four-corners-daily", {
    calls: [{ id: "c0", picked: "ne", lat: 40.7, lng: -74, atlas: { lat: 41, lng: -70 } }],
    dealt: 40,
  });
};

test("full days count up on a calendar that fits the screen", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const before = (n: number) => utcDay(n * 86_400_000);
  await page.goto("./today");
  await expect(page.getByTestId("full-day-streak")).toContainText(
    `Finish all ${dealtOn(before(0))}`,
  );

  // The last two days finished, as each game keeps them, and the day before that partly.
  await page.evaluate(keepDays, { full: [before(1), before(2)], partly: before(3) });
  await page.reload();
  await expect(page.getByTestId("full-day-streak")).toHaveText(
    `2 full days in a row. Finish today's ${dealtOn(before(0))} to make it 3.`,
  );
  await expect(page.getByTestId(`day-${before(1)}`)).toHaveAttribute(
    "data-done",
    String(dealtOn(before(1))),
  );
  await expect(page.getByTestId(`day-${before(1)}`)).toContainText("All");
  await expect(page.getByTestId(`day-${before(3)}`)).toHaveAttribute("data-done", "2");
  await expect(page.getByTestId(`day-${before(0)}`)).toHaveAttribute("aria-current", "date");

  // Seven columns inside the page, down to a 320px phone.
  for (const width of [page.viewportSize()!.width, 320]) {
    await page.setViewportSize({ width, height: 700 });
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scroll).toBeLessThanOrEqual(width);
    const cell = await page.getByTestId(`day-${before(1)}`).boundingBox();
    expect(cell!.width).toBeGreaterThanOrEqual(30);
  }

  // On a 320px phone a tap on a past day says its count under the calendar, inside the page.
  await page.getByTestId(`day-${before(3)}`).click();
  const said = page.getByTestId("full-day-picked");
  await expect(said).toContainText(`: 2 of ${dealtOn(before(3))} finished`);
  await expect(page.getByTestId("full-day-played")).toHaveText(
    "Played: Further North and Odd one out.",
  );
  const line = await said.boundingBox();
  expect(line!.x + line!.width).toBeLessThanOrEqual(320);
  await page.getByTestId(`day-${before(1)}`).click();
  await expect(said).toContainText(": every game finished");
  await expect(page.getByTestId("full-day-played")).toHaveCount(0);

  // The arrow keys walk the calendar from the day in focus, saying each day as a tap does.
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId(`day-${before(2)}`)).toBeFocused();
  await expect(said).toContainText(": every game finished");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByTestId(`day-${before(3)}`)).toBeFocused();
  await expect(said).toContainText(`: 2 of ${dealtOn(before(3))} finished`);
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId(`day-${before(10)}`)).toBeFocused();
  expect(errors).toEqual([]);
});

test("the best run of full days is marked under its days, inside a 320px phone", async ({
  page,
}) => {
  const before = (n: number) => utcDay(n * 86_400_000);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./today");
  await expect(page.getByTestId("full-day-streak")).toContainText("Finish all");
  // Yesterday full, and three full days in a row the week before: the best run to win back.
  await page.evaluate(keepDays, {
    full: [before(1), before(5), before(6), before(7)],
    partly: before(3),
  });
  await page.reload();
  await expect(page.getByTestId("full-day-best")).toHaveText("Best run: 3 full days.");
  await expect(page.getByTestId("best-run-line")).toHaveCount(3);
  for (const n of [5, 6, 7]) {
    const cell = page.getByTestId(`day-${before(n)}`);
    await expect(cell).toHaveAttribute("data-best", "true");
    const box = (await cell.boundingBox())!;
    const line = (await cell.getByTestId("best-run-line").boundingBox())!;
    expect(line.x).toBeGreaterThanOrEqual(box.x);
    expect(line.x + line.width).toBeLessThanOrEqual(Math.min(box.x + box.width, 320));
  }
  await expect(page.getByTestId(`day-${before(1)}`)).not.toHaveAttribute("data-best");
  // A key under the calendar says what the gold line means, and no dot is explained without one.
  await expect(page.getByTestId("calendar-key-line")).toHaveText("your best run of full days");
  await expect(page.getByTestId("calendar-key-dot")).toHaveCount(0);
  const key = (await page.getByTestId("calendar-key").boundingBox())!;
  expect(key.x + key.width).toBeLessThanOrEqual(320);
  await page.getByTestId(`day-${before(6)}`).click();
  await expect(page.getByTestId("full-day-picked")).toContainText(
    ": every game finished, in your best run",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("a day taken from Atlas carries a dot inside its cell, on a 320px phone", async ({ page }) => {
  const day = utcDay(2 * 86_400_000);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./today");
  await expect(page.getByTestId("full-day-streak")).toContainText("Finish all");
  // Nothing marked yet, so there is no key to read.
  await expect(page.getByTestId("calendar-key")).toHaveCount(0);
  // Atlas saw all of that day's Further North and got fewer right: the day was taken from it.
  await page.evaluate((d) => {
    localStorage.setItem(
      "whereabout:further-north-daily",
      JSON.stringify({ [d]: { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" } }),
    );
  }, day);
  await page.reload();
  const cell = page.getByTestId(`day-${day}`);
  await expect(page.getByTestId("took-day-dot")).toHaveCount(1);
  const box = (await cell.boundingBox())!;
  const dot = (await cell.getByTestId("took-day-dot").boundingBox())!;
  expect(dot.x).toBeGreaterThanOrEqual(box.x);
  expect(dot.x + dot.width).toBeLessThanOrEqual(Math.min(box.x + box.width, 320));
  expect(dot.y).toBeGreaterThanOrEqual(box.y);
  await expect(page.getByTestId("calendar-key-dot")).toHaveText("a day you took from Atlas");
  await cell.click();
  await expect(page.getByTestId("full-day-picked")).toContainText(", you took the day from Atlas");
  await expect(page.getByTestId("full-day-versus")).toHaveText("You beat Atlas at 1 of 1.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the results screen leads to Today, already counting the game just finished", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("./?daily");
  for (let round = 1; round <= 5; round++) {
    const globe = page.getByRole("application", { name: /Globe/ });
    await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
    await globe.focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Shift+ArrowRight");
    await page.getByRole("button", { name: "Guess here" }).click();
    await page.getByRole("button", { name: round < 5 ? "Next photo" : "See your results" }).click();
  }
  await expect(page.getByText("out of 25,000 points")).toBeVisible();

  const link = page.getByRole("link", { name: /^Today/ });
  await expect(link).toContainText(`1 of ${dealtOn(utcDay())} played`);
  await link.click();
  // The summary's globe is still working on a software renderer, so the page can take a while.
  await expect(page.getByTestId("today-daily-five")).toHaveAttribute("data-status", "done", {
    timeout: 30_000,
  });
  await expect(page.getByTestId("today-daily-five")).toContainText(/[\d,]+ of 25,000/);
});

test("the three compass dailies sit side by side, and share as one once all are played", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const day = utcDay();
  await page.goto("./today");
  const compass = page.getByRole("region", { name: "The compass" });
  await expect(compass.getByTestId("compass-day-line")).toContainText("3 left to finish");
  const games = compass.getByRole("list").getByRole("link");
  await expect(games).toHaveCount(3);
  const start = compass.getByTestId("compass-day-start");
  await expect(start).toHaveText("Start: North or south?");

  // Side by side and inside the page, down to a 320px phone.
  const full = page.viewportSize()!.width;
  for (const width of [full, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const tiles = await games.evaluateAll((els) =>
      els.map((e) => [
        e.getBoundingClientRect().top,
        e.getBoundingClientRect().right,
        e.scrollWidth - e.clientWidth,
      ]),
    );
    // The button above them is a full-size target on one line.
    const button = (await start.boundingBox())!;
    expect(button.y + button.height).toBeLessThanOrEqual(tiles[0][0]);
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.height).toBeLessThan(60);
    for (const [top, right, spill] of tiles) {
      expect(top).toBeCloseTo(tiles[0][0], 0);
      expect(right).toBeLessThanOrEqual(width);
      expect(spill).toBeLessThanOrEqual(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }

  // The button opens the day's first game, and a real call there shows on the way back.
  await start.click();
  await expect(page).toHaveURL(/\/north-or-south\/daily/);
  await expect(page.getByTestId("hemi-north")).toBeEnabled();
  await page.getByTestId("hemi-north").click();
  await expect(page.getByTestId("hemi-north")).toHaveCount(0);
  await page.goto("./today");
  await expect(compass.getByTestId("compass-day-north-or-south")).toHaveAttribute(
    "data-status",
    /^(going|done)$/,
  );
  await expect(start).toHaveText(/^(Carry on: North or south\?|Next: East or west\?)$/);
  // A tile opens its own day too.
  await compass.getByTestId("compass-day-four-corners").click();
  await expect(page).toHaveURL(/\/four-corners\/daily/);
  await page.goto("./today");

  // All three ended, as each game keeps its day: one right call, then none in the other two.
  await page.evaluate((d) => {
    const keep = (key: string, calls: unknown[]) =>
      localStorage.setItem(key, JSON.stringify({ [d]: { calls, dealt: 40 } }));
    keep("whereabout:hemisphere-daily", [
      { id: "h0", picked: "north", lat: 48, atlasLat: -3 },
      { id: "h1", picked: "north", lat: -33, atlasLat: 4 },
    ]);
    keep("whereabout:east-west-daily", [{ id: "w0", picked: "east", lng: -74, atlasLng: -70 }]);
    keep("whereabout:four-corners-daily", [
      { id: "c0", picked: "ne", lat: 40.7, lng: -74, atlas: { lat: 41, lng: 3 } },
    ]);
  }, day);
  await page.reload();
  await expect(compass.getByTestId("compass-day-line")).toHaveText(
    "Level with Atlas, 1–1, 1 level.",
  );
  await expect(start).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });
  await compass.getByRole("button", { name: "Share the compass" }).click();
  await expect(compass.getByText("Result copied. Paste it anywhere.")).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  expect(sent).toMatch(
    new RegExp(
      `^Whereabout · The compass · ${day}\\n🌐 1 · 🧭 0 · ➕ 0 in a row\\n🤖 Level with Atlas, 1–1, 1 level\\nhttp\\S+/today/?$`,
      "u",
    ),
  );
  expect(errors).toEqual([]);
});

test("the compass looks back over its last seven days, down to a 320px phone", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date("2026-12-22T12:00:00Z"));
  await page.goto("./today");
  const compass = page.getByRole("region", { name: "The compass" });
  await expect(compass.getByTestId("compass-day-start")).toBeVisible();
  // Nothing to look back on yet.
  await expect(compass.getByTestId("compass-week")).toHaveCount(0);

  // Two days before today: one taken from Atlas, one it took; and one left part way.
  await page.evaluate(() => {
    const keep = (key: string, days: Record<string, unknown[]>) =>
      localStorage.setItem(
        key,
        JSON.stringify(
          Object.fromEntries(Object.entries(days).map(([d, calls]) => [d, { calls, dealt: 40 }])),
        ),
      );
    const north = (atlasLat: number) => [{ id: "h", picked: "north", lat: -33, atlasLat }];
    const east = (atlasLng: number) => [{ id: "w", picked: "east", lng: -74, atlasLng }];
    const se = { id: "c1", picked: "ne", lat: -33, lng: 151, atlas: { lat: 41, lng: 3 } };
    const corner = { id: "c0", picked: "ne", lat: 48, lng: 2, atlas: { lat: -3, lng: 3 } };
    keep("whereabout:hemisphere-daily", {
      "2026-12-18": north(4),
      "2026-12-20": north(-30),
      "2026-12-21": north(4),
    });
    keep("whereabout:east-west-daily", { "2026-12-18": east(20), "2026-12-20": east(-70) });
    keep("whereabout:four-corners-daily", { "2026-12-18": [corner, se], "2026-12-20": [se] });
  });
  await page.reload();
  const week = compass.getByRole("list", { name: "Last seven days" });
  const days = week.getByRole("listitem");
  await expect(days).toHaveCount(7);
  await expect(compass.getByTestId("compass-week-line")).toHaveText("Days taken: You 1, Atlas 1.");
  await expect(days).toHaveText(["Wed–", "Thu–", "FriYou", "Sat–", "SunAtlas", "Mon1/3", "Tue–"]);
  await expect(days.nth(2)).toHaveAttribute("aria-label", /^Friday: you took the compass, 1–0/);

  // One row inside the page, each mark inside its cell.
  for (const width of [page.viewportSize()!.width, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const cells = await days.evaluateAll((els) =>
      els.map((e) => ({
        top: e.getBoundingClientRect().top,
        right: e.getBoundingClientRect().right,
        spill: e.scrollWidth - e.clientWidth,
      })),
    );
    for (const { top, right, spill } of cells) {
      expect(top).toBeCloseTo(cells[0].top, 0);
      expect(right).toBeLessThanOrEqual(width);
      expect(spill).toBeLessThanOrEqual(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }

  // Monday's set finished too: a run of two days, for today to make three.
  await expect(compass.getByTestId("compass-day-run")).toHaveCount(0);
  await page.evaluate(() => {
    for (const game of ["east-west", "four-corners"]) {
      const key = `whereabout:${game}-daily`;
      const days = JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(key, JSON.stringify({ ...days, "2026-12-21": days["2026-12-20"] }));
    }
  });
  await page.reload();
  await expect(compass.getByTestId("compass-day-run")).toHaveText(
    "All three finished 2 days in a row. Finish today's to make it 3.",
  );
  await expect(days.nth(5)).toHaveText(/^Mon(You|Atlas|Level)$/);

  // Tuesday goes by with nothing played: on Wednesday the week says which run that ended.
  await expect(compass.getByTestId("compass-week-broke")).toHaveCount(0);
  await page.clock.setFixedTime(new Date("2026-12-23T12:00:00Z"));
  await page.reload();
  const broke = compass.getByTestId("compass-week-broke");
  await expect(broke).toHaveText("Tuesday went unplayed and ended a run of 2 days.");
  await expect(days.nth(5)).toHaveAccessibleName("Tuesday: not played, ended a run of 2 days");
  await expect(compass.getByTestId("compass-day-run")).toHaveCount(0);
  for (const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await coloursSettled(page);
    const { violations } = await new AxeBuilder({ page })
      .include('[data-testid="compass-day"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test("a compass daily that ends leads straight on to the next one still to play", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { width, height } = page.viewportSize()!;
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  /** Call the same side until the run ends on a miss, inside the day's 40 photos. */
  const playOut = async (button: string) => {
    for (let n = 0; n < 40; n++) {
      await expect(page.getByTestId(button)).toBeEnabled();
      await page.getByTestId(button).click();
      await expect(card.getByRole("heading")).toHaveText(/^(Right|Wrong)$/);
      if ((await card.getByRole("heading").textContent()) === "Wrong") return;
      await card.getByRole("button", { name: "Next photo" }).click();
    }
    throw new Error("the run never ended");
  };

  // Yesterday's three were finished too, so today's make it two days in a row.
  await page.clock.setFixedTime(new Date("2026-12-22T12:00:00Z"));
  await page.goto("./north-or-south/daily");
  await page.evaluate(() => {
    const keep = (game: string, call: object) =>
      localStorage.setItem(
        `whereabout:${game}-daily`,
        JSON.stringify({ "2026-12-21": { calls: [call], dealt: 40 } }),
      );
    keep("hemisphere", { id: "h", picked: "south", lat: 48, atlasLat: 40 });
    keep("east-west", { id: "w", picked: "east", lng: -74, atlasLng: -70 });
    keep("four-corners", { id: "c", picked: "se", lat: 48, lng: 2, atlas: { lat: 45, lng: 3 } });
  });
  await page.reload();
  await playOut("hemi-south");
  // The way on sits in the card, which still fits the screen.
  const next = card.getByTestId("compass-next");
  await expect(next).toHaveText("Next: East or west?");
  const box = (await card.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  await next.click();

  await expect(page).toHaveURL(/\/east-or-west\/daily/);
  await playOut("ew-west");
  await expect(next).toHaveText("Next: Four corners");
  await next.click();
  await expect(page).toHaveURL(/\/four-corners\/daily/);
  await playOut("fc-sw");
  // All three ended: the card tells the set, still fitting the screen, and so does the first
  // one's result on a 320px phone.
  const told = /^All three compass games played\.( (You took|Atlas took|Level with) .+\.)?$/;
  await expect(card.getByTestId("compass-set-line")).toHaveText(told);
  const run = "All three finished 2 days in a row.";
  await expect(card.getByTestId("compass-set-run")).toHaveText(run);
  await expect(next).toHaveCount(0);
  const last = (await card.boundingBox())!;
  expect(last.y).toBeGreaterThanOrEqual(0);
  expect(last.x + last.width).toBeLessThanOrEqual(width + 1);
  expect(last.y + last.height).toBeLessThanOrEqual(height + 1);
  const line = (await card.getByTestId("compass-set-line").textContent())!;
  await page.setViewportSize({ width: 320, height });
  await page.goto("./north-or-south/daily");
  await expect(page.getByTestId("compass-set-line")).toHaveText(line);
  await expect(page.getByTestId("compass-set-run")).toHaveText(run);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("link", { name: "See the compass on Today" }).click();
  await expect(page).toHaveURL(/\/today/);
  // Today tells the same set, where it can be shared as one.
  const compass = page.getByRole("region", { name: "The compass" });
  await expect(compass.getByRole("button", { name: "Share the compass" })).toBeVisible();
  await expect(compass.getByTestId("compass-day-line")).toHaveText(
    line.replace(/^All three compass games played\. /, "").replace(/compass games /, ""),
  );
  await expect(compass.getByTestId("compass-day-run")).toHaveText(run);
  expect(errors).toEqual([]);
});

test("a missed day on the calendar opens that day's Daily Five, on a 320px phone", async ({
  page,
}) => {
  const day = utcDay(2 * 86_400_000);
  const name = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./today");
  await page.getByTestId(`day-${day}`).click();
  const makeUp = page.getByTestId("full-day-make-up");
  await expect(makeUp).toHaveText(`Play ${name}'s Daily Five`);
  const box = (await makeUp.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await makeUp.click();
  await expect(page).toHaveURL(new RegExp(`\\?daily=${day}$`));
  await expect(page.getByText(`Daily Five, ${name}`).first()).toBeVisible();
});

test("a tapped day's words and button come into view from below a 320px phone's edge", async ({
  page,
}) => {
  const day = utcDay(2 * 86_400_000);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./today");
  const cell = page.getByTestId(`day-${day}`);
  await expect(cell).toBeVisible();
  // The day's cell sits on the screen's bottom edge, so whatever is said under the calendar
  // starts out below it.
  await cell.evaluate((el) => el.scrollIntoView({ block: "end" }));
  await expect(page.getByTestId("full-day-picked")).not.toBeInViewport();
  const makeUp = page.getByTestId("full-day-make-up");
  await cell.click();
  await expect(makeUp).toBeVisible();
  await expect(page.getByTestId("full-day-picked")).toBeInViewport();
  await expect(makeUp).toBeInViewport({ ratio: 1 });
  // The tapped day itself stays on screen above its words.
  await expect(cell).toBeInViewport();
});

test("a tapped today leads on to its first game still to play, on a 320px phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./today");
  await page.getByTestId(`day-${utcDay()}`).click();
  const next = page.getByTestId("full-day-next");
  await expect(next).toHaveText("Play Daily Five");
  const box = (await next.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(box.height).toBeGreaterThanOrEqual(44);
  await next.click();
  await expect(page).toHaveURL(/\?daily$/);
});

test("a game finished today counts in the month so far, inside a 320px phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const day = utcDay();
  const month = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
  await page.goto("./today");
  await expect(page.getByTestId(`day-${day}`)).toBeVisible();
  await expect(page.getByTestId("full-day-month")).toHaveCount(0);
  // A Further North run ended today, as the game itself keeps it.
  await page.evaluate((d) => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" };
    localStorage.setItem("whereabout:further-north-daily", JSON.stringify({ [d]: run }));
  }, day);
  await page.reload();
  const line = page.getByTestId("full-day-month");
  await expect(line).toHaveText(new RegExp(`^${month} so far: .*1 game finished\\.$`));
  const box = (await line.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
});

test("the month's fullest day is named, and a tap opens it, inside a 320px phone", async ({
  page,
}) => {
  // A fixed mid-month day, so the two days played always fall in the same month.
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./today");
  await expect(page.getByTestId("day-2026-12-10")).toBeVisible();
  await page.evaluate(() => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" };
    localStorage.setItem(
      "whereabout:further-north-daily",
      JSON.stringify({ "2026-12-08": run, "2026-12-10": run }),
    );
    localStorage.setItem("whereabout:odd-one-out-daily", JSON.stringify({ "2026-12-08": run }));
  });
  await page.reload();
  await expect(page.getByTestId("full-day-month")).toHaveText(
    "December so far: no full days yet, 3 games finished. Most games in a day: 2, on December 8.",
  );
  const fullest = page.getByTestId("full-day-month-fullest");
  const box = (await fullest.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await fullest.click();
  await expect(page.getByTestId("full-day-picked")).toHaveText(/^December 8: /);
  await expect(fullest).toHaveAttribute("aria-pressed", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the runs against Atlas sit under the month's lines, inside a 320px phone", async ({
  page,
}) => {
  // A fixed mid-month day: three days taken from Atlas, one lost, then two taken again.
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./today");
  await expect(page.getByTestId("day-2026-12-10")).toBeVisible();
  await page.evaluate(() => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" };
    const days = { "2026-12-01": won, "2026-12-02": won, "2026-12-03": won, "2026-12-04": lost };
    localStorage.setItem(
      "whereabout:further-north-daily",
      JSON.stringify({ ...days, "2026-12-08": won, "2026-12-09": won }),
    );
  });
  await page.reload();
  const run = page.getByTestId("full-day-atlas-run");
  const best = page.getByTestId("full-day-atlas-best-run");
  await expect(run).toHaveText("2 days in a row taken from Atlas. Take today to make it 3.");
  await expect(best).toHaveText(
    "Longest run this month: 3 days taken from Atlas, from December 1.",
  );
  // Every month and run line wraps inside the page, none cut off.
  for (const id of ["full-day-month", "full-day-month-atlas", "full-day-atlas-run"]) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  const box = (await best.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  // The run's first day and the month's best day each take their own tap.
  const first = page.getByTestId("full-day-atlas-best-run-day");
  const firstBox = (await first.boundingBox())!;
  expect(firstBox.x + firstBox.width).toBeLessThanOrEqual(320);
  await first.click();
  await expect(page.getByTestId("full-day-picked")).toHaveText(/^December 1: /);
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("full-day-month-best").click();
  await expect(page.getByTestId("full-day-month-best")).toHaveAttribute("aria-pressed", "true");
  await expect(first).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the month's best games for you and Atlas fit a 320px phone, each a tap from playing", async ({
  page,
}) => {
  // A fixed mid-month day: Further North taken from Atlas four days running, Odd one out lost on
  // the first two, so the last two days make a run taken from Atlas.
  await page.clock.setFixedTime(new Date("2026-12-10T12:00:00Z"));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./today");
  await expect(page.getByTestId("day-2026-12-10")).toBeVisible();
  await page.evaluate(() => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" };
    const days = (r: object, count: number) =>
      JSON.stringify(Object.fromEntries([6, 7, 8, 9].slice(0, count).map((d) => [`2026-12-0${d}`, r])));
    localStorage.setItem("whereabout:further-north-daily", days(won, 4));
    localStorage.setItem("whereabout:odd-one-out-daily", days(lost, 2));
  });
  await page.reload();
  const best = page.getByTestId("full-day-month-best-game");
  const worst = page.getByTestId("full-day-month-worst-game");
  await expect(best).toHaveText("Your best game against Atlas: Further North, 4 wins.");
  await expect(worst).toHaveText("Atlas's best game against you: Odd one out, 2 wins.");
  // Every month, run and game line wraps inside the page, none cut off.
  for (const id of [
    "full-day-month",
    "full-day-month-atlas",
    "full-day-atlas-run",
    "full-day-month-best-game",
    "full-day-month-worst-game",
  ]) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  // The two game links don't overlap, so each takes its own tap.
  const bestBox = (await page.getByTestId("full-day-month-best-game-link").boundingBox())!;
  const worstBox = (await page.getByTestId("full-day-month-worst-game-link").boundingBox())!;
  expect(bestBox.y + bestBox.height).toBeLessThanOrEqual(worstBox.y + 1);
  await page.getByTestId("full-day-month-worst-game-link").click();
  await expect(page).toHaveURL(/\/odd-one-out\/daily\/?$/);
});

test("last month's best games and each game's month score fit a 320px phone, nothing cut off", async ({
  page,
}) => {
  // The new month's third day: in December Further North was taken from Atlas four days and Odd
  // one out lost two; in January each has one day called so far.
  await page.clock.setFixedTime(new Date("2027-01-03T12:00:00Z"));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./today");
  await expect(page.getByTestId("day-2027-01-03")).toBeVisible();
  await page.evaluate(() => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" };
    const days = (r: object, list: string[]) =>
      JSON.stringify(Object.fromEntries(list.map((d) => [d, r])));
    const december = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09"];
    localStorage.setItem("whereabout:further-north-daily", days(won, [...december, "2027-01-02"]));
    localStorage.setItem(
      "whereabout:odd-one-out-daily",
      days(lost, [...december.slice(0, 2), "2027-01-01"]),
    );
  });
  await page.reload();
  await expect(page.getByTestId("full-day-last-month-best-game")).toHaveText(
    "Your best game against Atlas in December: Further North, 4 wins.",
  );
  await expect(page.getByTestId("full-day-last-month-worst-game")).toHaveText(
    "Atlas's best game against you in December: Odd one out, 2 wins.",
  );
  // Only January's days count on the cards: December's wins stay in last month's lines.
  await expect(page.getByTestId("today-further-north-month")).toHaveText(
    "This month: you 1, Atlas 0",
  );
  await expect(page.getByTestId("today-odd-one-out-month")).toHaveText(
    "This month: you 0, Atlas 1",
  );
  for (const id of [
    "full-day-last-month-best-game",
    "full-day-last-month-worst-game",
    "today-further-north-month",
    "today-odd-one-out-month",
  ]) {
    const box = (await page.getByTestId(id).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  // The two game links don't overlap, so each takes its own tap.
  const bestBox = (await page.getByTestId("full-day-last-month-best-game-link").boundingBox())!;
  const worstBox = (await page.getByTestId("full-day-last-month-worst-game-link").boundingBox())!;
  expect(bestBox.y + bestBox.height).toBeLessThanOrEqual(worstBox.y + 1);
  await page.getByTestId("full-day-last-month-best-game-link").click();
  await expect(page).toHaveURL(/\/further-north\/daily\/?$/);
});
