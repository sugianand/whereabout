import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

const pin = (id: string, country: string, km: number) => ({
  id,
  lng: 0,
  lat: 0,
  place: "Somewhere",
  country,
  km,
  score: 3000,
  day: new Date().toISOString().slice(0, 10),
});

test("stamps come from what the browser keeps, are marked new once, and fit a 320px phone", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // Today leads to the stamps.
  await page.goto("./today");
  await page.getByRole("link", { name: /^Stamps/ }).click();
  await expect(page.getByRole("heading", { name: "Stamps", level: 1 })).toBeVisible();
  await expect(page.getByTestId("stamps-standing")).toHaveText(/^0 of \d+ collected\.$/);
  await expect(page.getByTestId("stamp-cleared-oceania")).toHaveAttribute("data-earned", "false");

  // Every Oceania country the game deals pinned on the map, and yesterday's daily games all
  // finished, as each game keeps them.
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  await page.evaluate(
    ({ played, day }) => {
      localStorage.setItem("whereabout:played", JSON.stringify(played));
      localStorage.setItem("whereabout:units", "km");
      const run = { streak: 3, atlasRight: 1, atlasPlayed: 2, ended: "miss" };
      const estimate = { km: 100, ratio: 1.5, points: 700, tooFar: false };
      const pair = { actualKm: 100, you: estimate, atlas: null };
      const hotPin = { at: { lng: 0, lat: 0 }, km: 10, bearing: 0, found: true };
      const row = {
        order: ["a", "b", "c", "d"],
        east: ["a", "b", "c", "d"],
        right: [true, true, true, true],
        atlas: null,
      };
      const keep = (key: string, entry: unknown) =>
        localStorage.setItem(key, JSON.stringify({ [day]: entry }));
      keep("whereabout:daily-scores", 18240);
      keep("whereabout:further-north-daily", run);
      keep("whereabout:odd-one-out-daily", run);
      keep("whereabout:which-way-daily", run);
      keep("whereabout:name-country-daily", run);
      keep("whereabout:left-right-daily", run);
      keep("whereabout:clue-mix-daily", run);
      keep("whereabout:how-far-daily", { results: Array(5).fill(pair) });
      keep("whereabout:hot-cold-daily", {
        results: Array(5).fill({ id: "a", pins: [hotPin], atlas: null }),
        pins: [],
      });
      keep("whereabout:line-up-daily", { results: Array(5).fill(row) });
      const close = (id: string) => ({ id, wrong: [], atlas: null });
      keep("whereabout:close-up-daily", {
        results: ["a", "b", "c", "d", "e"].map(close),
        wrong: [],
      });
      const call = (id: string) => ({ id, picked: "Arid", truth: "Arid", atlas: null });
      keep("whereabout:which-climate-daily", { results: ["a", "b", "c", "d", "e"].map(call) });
      // What's on the ground? is a daily game from 2026-11-19 on, so a full day needs it too;
      // one miss keeps its five-of-five stamp out of this count.
      const ground = (id: string, i: number) => ({
        id,
        picked: i === 0 ? "Built-up" : "Grassland",
        truth: "Grassland",
        atlas: null,
      });
      keep("whereabout:on-the-ground-daily", { results: ["a", "b", "c", "d", "e"].map(ground) });
      // So is Bullseye from 2026-11-21 on.
      const ring = { at: { lng: 0, lat: 0 }, ring: 3, km: 100 };
      const bet = (id: string) => ({ id, you: ring, atlas: null });
      keep("whereabout:bullseye-daily", { results: ["a", "b", "c", "d", "e"].map(bet) });
      // So is Spot the clue from 2026-11-23 on.
      const square = (id: string) => ({ id, cell: 0, points: 0, hottest: false });
      keep("whereabout:spot-the-clue-daily", { results: ["a", "b", "c", "d", "e"].map(square) });
      // And Trust Atlas? from 2026-11-25 on; one doubted right answer keeps Lie detector out.
      const trusted = (id: string, i: number) => ({
        id,
        call: i === 0 ? "doubt" : "trust",
        atlasRight: true,
        correct: i !== 0,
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
      // And Photo by photo from 2026-12-02 on: every country named right on its second photo, short
      // of First look, and Atlas naming each on its second photo too, so the day is level: an
      // Atlas that sat out would score nothing and hand over its Beat Atlas stamp.
      const named = (country: string) => ({
        country,
        picked: country,
        shown: 2,
        atlas: { picked: country, shown: 2, p: 0.9 },
      });
      keep("whereabout:photo-by-photo-daily", {
        results: ["FR", "DE", "IT", "ES", "PT"].map(named),
      });
      // And Push your luck from 2026-12-03 on: every photo's continent banked, by Atlas as well,
      // so the day is level.
      const continentBanked = (id: string) => ({
        id,
        play: { went: 1, right: true, km: null },
        at: null,
        atlas: { went: 1, right: true, km: null, continent: "Europe", country: null, at: null },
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
      // And Same country? from 2026-12-05 on: eight pairs, each called "same", the last one wrong
      // (France and Germany) so the day falls short of Border sense; Atlas misses it too.
      keep("whereabout:same-country-daily", {
        calls: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
          ids: [`s${i}a`, `s${i}b`],
          countries: ["FR", i === 7 ? "DE" : "FR"],
          call: true,
          atlas: ["FR", "FR"],
        })),
      });
      // And Find the country from 2026-12-06 on: eight rounds asking for France, the last one
      // missed so the day falls short of Pathfinder; Atlas finds France in each.
      keep("whereabout:find-country-daily", {
        taps: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
          country: "FR",
          ids: [0, 1, 2, 3].map((j) => `f${i}-${j}`),
          countries: ["FR", "ES", "PT", "IT"],
          pick: i === 7 ? 1 : 0,
          atlas: [0.6, 0, 0, 0],
        })),
      });
      // And Next door from 2026-12-08 on: eight rounds with Seville nearest to Lisbon, the last
      // one tapped on Stockholm so the day falls short of Good neighbour; Atlas finds Seville in
      // each.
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
          pick: i === 7 ? 1 : 0,
          atlas: [
            { lng: -9.14, lat: 38.72 },
            { lng: -5.98, lat: 37.39 },
            { lng: 18.07, lat: 59.33 },
            { lng: 19.94, lat: 50.06 },
          ],
        })),
      });
      // And How far to the sea? from 2026-12-10 on: six coastal photos, the last called far inland
      // so the day falls short of Shoreline; Atlas's pins on the coast each time.
      keep("whereabout:to-the-sea-daily", {
        calls: [0, 1, 2, 3, 4, 5].map((i) => ({
          id: `s${i}`,
          picked: i === 5 ? "far" : "coast",
          km: 3,
          atlasKm: 4,
        })),
      });
      // And How far from the equator? from 2026-12-11 on: six tropical photos, the last called
      // high latitudes so the day falls short of Sun reader; Atlas's pins in the tropics each time.
      keep("whereabout:equator-daily", {
        calls: [0, 1, 2, 3, 4, 5].map((i) => ({
          id: `e${i}`,
          picked: i === 5 ? "high" : "tropics",
          lat: 8,
          atlasLat: 5,
        })),
      });
      // And North or south? from 2026-12-12 on: a run ended at its first photo, a southern one
      // called north, which Atlas called right, so no Beat Atlas stamp.
      keep("whereabout:hemisphere-daily", {
        calls: [{ id: "h0", picked: "north", lat: -33, atlasLat: -30 }],
        dealt: 40,
      });
      // And East or west? from 2026-12-13 on: a run ended at its first photo, a western one
      // called east, which Atlas called right, so no Beat Atlas stamp.
      keep("whereabout:east-west-daily", {
        calls: [{ id: "w0", picked: "east", lng: -74, atlasLng: -70 }],
        dealt: 40,
      });
      // And Four corners from 2026-12-14 on: a run ended at its first photo, a north-western one
      // called north-east, which Atlas called right, so no Beat Atlas stamp.
      keep("whereabout:four-corners-daily", {
        calls: [{ id: "c0", picked: "ne", lat: 40.7, lng: -74, atlas: { lat: 41, lng: -70 } }],
        dealt: 40,
      });
    },
    { played: [pin("p1", "AU", 900), pin("p2", "NZ", 120), pin("p3", "PF", 3000)], day: yesterday },
  );
  await page.reload();

  // Yesterday's Which climate? was five of five, which is a climate reader as well, and
  // yesterday's Hedge your bets scored 5,000, which is High roller.
  await expect(page.getByTestId("stamps-standing")).toHaveText(
    /^4 of \d+ collected\. 4 new stamps since you last looked\.$/,
  );
  await expect(page.getByTestId("stamp-climate-reader")).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-hedge-high-roller")).toHaveAttribute("data-earned", "true");
  const oceania = page.getByTestId("stamp-cleared-oceania");
  await expect(oceania).toHaveAttribute("data-earned", "true");
  await expect(oceania.getByText("New")).toBeVisible();
  await expect(page.getByTestId("stamp-full-day")).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-full-week-progress")).toHaveText("1 of 7 days");
  await expect(page.getByTestId("stamp-bullseye")).toContainText("Closest pin so far: 120 km");
  const next = page.getByRole("list", { name: "Next up" }).getByRole("link");
  await expect(next).toHaveCount(3);

  // Down to a 320px phone, nothing runs off the side.
  for (const width of [page.viewportSize()!.width, 320]) {
    await page.setViewportSize({ width, height: 700 });
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scroll).toBeLessThanOrEqual(width);
  }

  // The page narrows to the stamps collected, whose four then fit in a few screens, and the
  // buttons that narrow it stay thumb-sized.
  const cards = page.locator('[data-testid^="stamp-"][data-earned]');
  const all = await cards.count();
  const narrow = page.getByRole("group", { name: "Stamps to list" });
  for (const button of await narrow.getByRole("button").all()) {
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await narrow.getByRole("button", { name: "Collected: 4" }).click();
  await expect(cards).toHaveCount(4);
  await expect(oceania).toBeVisible();
  const axe = await new AxeBuilder({ page }).include("[aria-label='Stamps to list']").analyze();
  expect(axe.violations).toEqual([]);

  // Each stamp named as next up leads down the long page to its card, though it isn't collected.
  const nextAxe = await new AxeBuilder({ page }).include("[data-testid='stamps-next']").analyze();
  expect(nextAxe.violations).toEqual([]);
  for (const link of await next.all()) {
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  const target = (await next.last().getAttribute("href"))!;
  await next.last().click();
  await expect(cards).toHaveCount(all);
  await expect(page.locator(target)).toBeInViewport({ ratio: 1 });

  await narrow.getByRole("button", { name: `Still to collect: ${all - 4}` }).click();
  await expect(cards).toHaveCount(all - 4);
  await expect(oceania).toHaveCount(0);

  // Kept: back again, the stamps are still there and no longer new, even with the map forgotten.
  await page.evaluate(() => localStorage.removeItem("whereabout:played"));
  await page.reload();
  await expect(page.getByTestId("stamps-standing")).toHaveText(/^4 of \d+ collected\.$/);
  await expect(oceania).toHaveAttribute("data-earned", "true");
  await expect(oceania.getByText("New")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("beating Atlas at a daily game earns its stamp, and a loss says how close it came", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  await page.goto("./stamps");
  await expect(page.getByTestId("stamp-beat-atlas-name-country")).toHaveAttribute(
    "data-earned",
    "false",
  );
  await page.evaluate((day) => {
    const keep = (key: string, entry: unknown) =>
      localStorage.setItem(key, JSON.stringify({ [day]: entry }));
    // Three right and the miss, with Atlas on all four photos and two of them right.
    keep("whereabout:name-country-daily", {
      streak: 3,
      atlasRight: 2,
      atlasPlayed: 4,
      ended: "miss",
    });
    // One right and the miss to Atlas's two.
    keep("whereabout:further-north-daily", {
      streak: 1,
      atlasRight: 2,
      atlasPlayed: 2,
      ended: "miss",
    });
  }, yesterday);
  await page.reload();

  await expect(page.getByRole("heading", { name: "Beat Atlas", level: 2 })).toBeVisible();
  const won = page.getByTestId("stamp-beat-atlas-name-country");
  await expect(won).toHaveAttribute("data-earned", "true");
  await expect(won.getByText("New")).toBeVisible();
  await expect(page.getByTestId("stamp-beat-atlas-further-north")).toContainText(
    "Closest so far: 1 right to Atlas's 2",
  );
  await page.setViewportSize({ width: 320, height: 700 });
  await won.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // The group leads to Atlas's day on Today.
  await page.getByRole("link", { name: "Atlas's day on Today" }).click();
  await expect(page.getByRole("heading", { name: "Today", level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the clue games earn the clue stamps, and the group leads to them", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Reading the clues", level: 2 })).toBeVisible();
  await expect(page.getByTestId("stamp-road-reader-progress")).toHaveText("0 of 10 calls in a row");

  await page.evaluate(() => {
    // A free Left or right? run of 10, and 35 climates named with Atlas on all of them.
    localStorage.setItem("whereabout:left-right-best", "10");
    localStorage.setItem("whereabout:which-climate-best", "4");
    // Five of five at What's on the ground?, but only from a practice game of the mix-ups.
    localStorage.setItem("whereabout:on-the-ground-mix-ups-best", "5");
    localStorage.setItem("whereabout:on-the-ground-best", "3");
    localStorage.setItem(
      "whereabout:quick-record",
      JSON.stringify({
        "which-climate": { runs: 7, rounds: 35, right: 28, atlasPlayed: 35, atlasRight: 21 },
        "left-right": { runs: 2, rounds: 12, right: 10, atlasPlayed: 12, atlasRight: 11 },
        "on-the-ground": { runs: 8, rounds: 40, right: 22, atlasPlayed: 31, atlasRight: 21 },
      }),
    );
  });
  await page.reload();

  await expect(page.getByTestId("stamp-road-reader")).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-climate-ahead")).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-climate-reader-progress")).toHaveText("4 of 5 photos right");
  await expect(page.getByTestId("stamp-road-ahead-progress")).toHaveText(
    "12 of 30 photos read with Atlas",
  );
  await expect(page.getByTestId("stamp-road-ahead")).toContainText("So far: you 83%, Atlas 92%");
  // The practice best is no ground reader; the free best counts toward it.
  await expect(page.getByTestId("stamp-ground-reader")).toHaveAttribute("data-earned", "false");
  await expect(page.getByTestId("stamp-ground-reader-progress")).toHaveText("3 of 5 photos right");
  await expect(page.getByTestId("stamp-ground-reader")).toContainText(
    "Right on 55% of the covers you've named",
  );
  // Past thirty photos with Atlas but behind it: the gap, and no progress bar.
  const groundAhead = page.getByTestId("stamp-ground-ahead");
  await expect(groundAhead).toHaveAttribute("data-earned", "false");
  await expect(groundAhead).toContainText("Atlas is ahead of you by 13 points.");
  await expect(groundAhead.getByRole("progressbar")).toHaveCount(0);

  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByTestId("stamp-climate-ahead").scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await groundAhead.scrollIntoViewIfNeeded();
  const box = await groundAhead.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);

  await page
    .getByTestId("stamps-clues-intro")
    .getByRole("link", { name: "Left or right?" })
    .click();
  await expect(page).toHaveURL(/\/left-right\/?$/);
  await page.goBack();
  await page
    .getByTestId("stamps-clues-intro")
    .getByRole("link", { name: "What's on the ground?" })
    .click();
  await expect(page).toHaveURL(/\/on-the-ground\/?$/);
  expect(errors).toEqual([]);
});

test("the album's stamps count the photos found, and a find game fills them", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Your album", level: 2 })).toBeVisible();
  const whole = page.getByTestId("stamp-album-whole-progress");
  await expect(whole).toHaveText(/^0 of [\d,]+ photos found$/);
  const total = (await whole.textContent())!.match(/of ([\d,]+)/)![1];
  await expect(page.getByTestId("stamp-album-quarter")).toHaveAttribute("data-earned", "false");
  const pages = page.locator('[data-testid^="stamp-album-"][data-testid$="-page"]');
  expect(await pages.count()).toBeGreaterThan(1);

  // The group's Find the rest deals a game of photos missing from the album; play one round.
  await page.getByTestId("stamps-album-intro").getByRole("link", { name: "Find the rest" }).click();
  const globe = page.getByRole("application", { name: /Globe/ });
  await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
  await globe.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Guess here" }).click();
  await expect(page.getByRole("region").filter({ hasText: "It was taken in" })).toBeVisible();

  // Back on Stamps, one photo is found, on one continent's page.
  await page.goto("./stamps");
  await expect(whole).toHaveText(`1 of ${total} photos found`);
  await expect(pages.filter({ has: page.getByText(/^1 of \d+ photos? found$/) })).toHaveCount(1);

  await page.setViewportSize({ width: 320, height: 700 });
  await whole.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // The group leads to the album, which counts the same.
  await page.getByTestId("stamps-album-intro").getByRole("link", { name: "your album" }).click();
  await expect(page.getByRole("heading", { name: "Your album", level: 1 })).toBeVisible();
  await expect(page.getByTestId("album-found")).toHaveText("1");
  expect(errors).toEqual([]);
});

test("the World Tour's legs are stamps, with the legs left and a near miss, and lead to the tour", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "World Tour", level: 2 })).toBeVisible();
  const whole = page.getByTestId("stamp-tour-complete-progress");
  await expect(whole).toHaveText(/^0 of \d+ legs$/);
  const legs = (await whole.textContent())!.match(/of (\d+)/)![1];
  await expect(page.getByTestId("stamp-tour-europe")).toHaveAttribute("data-earned", "false");

  // Europe cleared and Africa lost narrowly, as the tour keeps them.
  const day = new Date().toISOString().slice(0, 10);
  await page.evaluate((cleared) => {
    localStorage.setItem(
      "whereabout:tour",
      JSON.stringify({
        Europe: { tries: 1, best: { you: 15000, atlas: 14000 }, cleared },
        Africa: { tries: 1, best: { you: 9000, atlas: 9100 }, cleared: null },
      }),
    );
  }, day);
  await page.reload();
  await expect(page.getByTestId("stamp-tour-europe")).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-tour-africa")).toContainText(
    "Closest so far: 9,000 points to Atlas's 9,100",
  );
  await expect(whole).toHaveText(`1 of ${legs} legs`);

  await page.setViewportSize({ width: 320, height: 700 });
  await whole.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // The group leads to the tour, which counts the same leg cleared.
  await page.getByTestId("stamps-tour-intro").getByRole("link", { name: "World Tour" }).click();
  await expect(page.getByRole("heading", { name: "World Tour", level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});

test("a week of the three compass dailies earns Seven bearings, counting the run until then", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date("2026-12-24T12:00:00Z"));
  await page.goto("./stamps");
  const stamp = page.getByTestId("stamp-compass-week");
  const progress = page.getByTestId("stamp-compass-week-progress");
  await expect(progress).toHaveText("0 of 7 days");

  /** Keep a run of each compass game, ended on its first photo, for every one of `days`. */
  const keep = (days: string[]) =>
    page.evaluate((days) => {
      const put = (key: string, call: unknown) =>
        localStorage.setItem(
          key,
          JSON.stringify(Object.fromEntries(days.map((d) => [d, { calls: [call], dealt: 40 }]))),
        );
      put("whereabout:hemisphere-daily", { id: "h", picked: "north", lat: -33, atlasLat: 4 });
      put("whereabout:east-west-daily", { id: "w", picked: "east", lng: -74, atlasLng: 20 });
      const atlas = { lat: 41, lng: 3 };
      put("whereabout:four-corners-daily", { id: "c", picked: "se", lat: 40, lng: -74, atlas });
    }, days);
  // Six days up to yesterday: today's three would make it the week.
  const six = [18, 19, 20, 21, 22, 23].map((d) => `2026-12-${d}`);
  await keep(six);
  await page.reload();
  await expect(progress).toHaveText("6 of 7 days");
  await expect(stamp).toHaveAttribute("data-earned", "false");
  await keep([...six, "2026-12-24"]);
  await page.reload();
  await expect(stamp).toHaveAttribute("data-earned", "true");
  await expect(stamp.getByText("New")).toBeVisible();

  await page.setViewportSize({ width: 320, height: 700 });
  await stamp.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});
