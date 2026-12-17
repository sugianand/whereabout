import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { shortDay } from "../src/lib/dayWords";
import { CORNERS, cornerOf, type Corner } from "../src/lib/game/fourCorners";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; lat: number; lng: number }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const PLACE = new Map(CATALOG.map((p) => [p.id, p]));

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** The quarter of the photo on screen, read from the catalog's own place. */
async function cornerOnScreen(page: Page): Promise<Corner> {
  await expect(page.getByTestId("fc-nw")).toBeEnabled();
  const photo = page.getByTestId("fc-photo");
  await expect(photo).toHaveAttribute("data-photo", /.+/);
  return cornerOf(PLACE.get((await photo.getAttribute("data-photo"))!)!);
}

const wrong = (c: Corner): Corner => (c === "ne" ? "sw" : "ne");

test("Four corners opens from the Games menu, plays a run to the first miss against Atlas, and keeps the best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./east-or-west");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /Four corners/ }).click();
  await expect(page.getByText("Four corners: which quarter of the globe")).toBeVisible();
  const { width, height } = page.viewportSize()!;
  // All four quarters sit on screen as on a map, north above south and west left of east, under
  // a photo big enough to read.
  const box: Record<string, { x: number; y: number; width: number; height: number }> = {};
  for (const corner of CORNERS) {
    const button = page.getByTestId(`fc-${corner}`);
    await expect(button).toBeEnabled();
    box[corner] = (await button.boundingBox())!;
    expect(box[corner].x).toBeGreaterThanOrEqual(0);
    expect(box[corner].x + box[corner].width).toBeLessThanOrEqual(width + 1);
    expect(box[corner].y + box[corner].height).toBeLessThanOrEqual(height + 1);
  }
  expect(box.nw.x).toBeLessThan(box.ne.x);
  expect(box.sw.x).toBeLessThan(box.se.x);
  expect(box.nw.y).toBeLessThan(box.sw.y);
  expect((await page.getByTestId("fc-photo").boundingBox())!.height).toBeGreaterThan(180);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  // Three right calls (the second by key), then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 4; n++) {
    const truth = await cornerOnScreen(page);
    const pick = n < 3 ? truth : wrong(truth);
    if (n === 1) await page.keyboard.press(String(CORNERS.indexOf(pick) + 1));
    else await page.getByTestId(`fc-${pick}`).click();
    await expect(card.getByRole("heading")).toHaveText(n < 3 ? "Right" : "Wrong");
    await expect(card).toContainText(
      /\d+° [NS], \d+° [EW]: the (north|south)-(east|west) quarter\./,
    );
    await expect(card).toContainText(/Atlas never pinned|Atlas called (north|south)-(east|west)/);
    // The small world marks the photo inside the card.
    const mark = (await card.getByTestId("fc-square-photo").boundingBox())!;
    expect(mark.x).toBeGreaterThanOrEqual(0);
    expect(mark.x + mark.width).toBeLessThanOrEqual(width + 1);
    // The answer card fits the screen, with its button in reach.
    const cardBox = (await card.boundingBox())!;
    expect(cardBox.y).toBeGreaterThanOrEqual(0);
    expect(cardBox.y + cardBox.height).toBeLessThanOrEqual(height + 1);
    expect(cardBox.x + cardBox.width).toBeLessThanOrEqual(width + 1);
    if (n < 3) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await expect(card).toContainText("Run over: 3 in a row. That's your new best!");
  // The run summed up by quarter, as on a map, inside the card (whose fit the loop checked):
  // the four photos tallied, three of them right.
  const tally = card.getByRole("list", { name: "This run by quarter" });
  const cells = tally.getByRole("listitem");
  await expect(cells).toHaveCount(4);
  const said = (await cells.allTextContents()).join(" ");
  const sums = [...said.matchAll(/You (\d+) of (\d+)\./g)];
  expect(sums.reduce((n, m) => n + Number(m[1]), 0)).toBe(3);
  expect(sums.reduce((n, m) => n + Number(m[2]), 0)).toBe(4);
  const [nw, ne, sw] = await Promise.all(
    [0, 1, 2].map(async (i) => (await cells.nth(i).boundingBox())!),
  );
  expect(nw.x).toBeLessThan(ne.x);
  expect(nw.y).toBeLessThan(sw.y);
  await expect(card.getByRole("button", { name: "Start a new run" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card).toBeHidden();
  await expect(page.getByText("Streak").locator("xpath=following-sibling::dd")).toHaveText("0");

  // The best is kept, and the Games menu shows it beside the game's name.
  await page.reload();
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("3");
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByTestId("best-four-corners")).toHaveText("Best: 3 in a row");
  expect(errors).toEqual([]);
});

test("today's Four corners deals the day once, keeps each call through a reload, and shares squares", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const { width, height } = page.viewportSize()!;

  await page.goto("./four-corners");
  await page.getByRole("link", { name: "Today's run" }).click();
  await expect(page.getByText(`Four corners, today's run (${shortDay(today)})`)).toBeVisible();
  await expect(page.getByText("Best")).toHaveCount(0);

  // One right call, then a reload picks up at the next photo with the streak kept.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // The photo has no id until the run is dealt, which cornerOnScreen waits for.
  const call = await cornerOnScreen(page);
  const first = await page.getByTestId("fc-photo").getAttribute("data-photo");
  await page.getByTestId(`fc-${call}`).click();
  await expect(card.getByRole("heading")).toHaveText("Right");
  await page.reload();
  await expect(page.getByText("Streak").locator("xpath=following-sibling::dd")).toHaveText("1");
  await cornerOnScreen(page);
  await expect(page.getByTestId("fc-photo")).not.toHaveAttribute("data-photo", first!);

  // Then a miss ends the day, with the share in place of a new run.
  await page.getByTestId(`fc-${wrong(await cornerOnScreen(page))}`).click();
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
  await expect(page.getByTestId("fc-nw")).toHaveCount(0);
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
  expect(sent).toContain(`Whereabout · Four corners · ${today}\n🧭 1 photo in a row\n🟩🟥\n`);
  expect(sent).toMatch(/\/whereabout\/four-corners\/daily\/?$/);
  // Today's run never touches the free runs' best.
  expect(await page.evaluate(() => localStorage.getItem("whereabout:four-corners-best"))).toBe(
    null,
  );
  expect(errors).toEqual([]);
});

test("Four corners near the cross deals only photos close to the equator or Greenwich, with a best of its own", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { width, height } = page.viewportSize()!;
  await page.goto("./four-corners");
  await page.getByRole("link", { name: "Near the cross" }).click();
  await expect(
    page.getByText(
      "Four corners near the cross: every photo is within 15° of the equator or Greenwich.",
    ),
  ).toBeVisible();

  // Two right calls near the cross, then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 3; n++) {
    const truth = await cornerOnScreen(page);
    const place = PLACE.get((await page.getByTestId("fc-photo").getAttribute("data-photo"))!)!;
    expect(Math.min(Math.abs(place.lat), Math.abs(place.lng))).toBeLessThan(15);
    await page.getByTestId(`fc-${n < 2 ? truth : wrong(truth)}`).click();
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
    await page.evaluate(() => localStorage.getItem("whereabout:four-corners-cross-best")),
  ).toBe("2");
  expect(await page.evaluate(() => localStorage.getItem("whereabout:four-corners-best"))).toBe(
    null,
  );
  await page.getByRole("link", { name: "Free runs" }).click();
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("0");
  expect(errors).toEqual([]);
});

test("each call counts once on Your map's sense of the quarters, by the photo's quarter, with the misses", async ({
  page,
}) => {
  await page.goto("./four-corners");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // One right call, then a miss that ends the run; note each photo's quarter.
  const truths: Corner[] = [];
  for (const miss of [false, true]) {
    const truth = await cornerOnScreen(page);
    truths.push(truth);
    await page.getByTestId(`fc-${miss ? wrong(truth) : truth}`).click();
    await expect(card.getByRole("heading")).toHaveText(miss ? "Wrong" : "Right");
    if (!miss) await card.getByRole("button", { name: "Next photo" }).click();
  }

  await page.goto("./map");
  const section = page.getByTestId("quarter-sense");
  await expect(section.getByRole("heading", { name: "Your sense of the quarters" })).toBeVisible();
  await expect(page.getByTestId("quarter-sense-line")).toContainText(
    "Over 2 calls you put 1 right (50%)",
  );
  const shown = await page
    .getByTestId("quarter-sense-quarter")
    .evaluateAll((els) =>
      els.map((e) => [e.getAttribute("data-corner"), Number(e.getAttribute("data-calls"))]),
    );
  const expected = CORNERS.map((c): [string, number] => [
    c,
    truths.filter((t) => t === c).length,
  ]).filter(([, n]) => n > 0);
  expect(shown).toEqual(expected);
  // The one miss crossed at least one line, so the misses line reads it.
  await expect(page.getByTestId("quarter-sense-misses")).toContainText("Of your 1 miss,");
  // A reload counts nothing again, and the section fits the page.
  await page.reload();
  await expect(page.getByTestId("quarter-sense-line")).toContainText("Over 2 calls");
  await section.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("a Four corners run challenges a friend, who plays the same photos and sees the sender's calls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { width, height } = page.viewportSize()!;
  await page.goto("./four-corners");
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
    const truth = await cornerOnScreen(page);
    photos.push((await page.getByTestId("fc-photo").getAttribute("data-photo"))!);
    await page.getByTestId(`fc-${n === 0 ? truth : wrong(truth)}`).click();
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
    new RegExp(`/whereabout/four-corners/?\\?challenge=${photos.join("\\.")}_[0-9a-z]+_1$`),
  );

  // The friend plays the same photos, and sees each call of the sender's once theirs is in.
  await page.goto(link);
  await expect(page.getByText("A friend's challenge: 1 in a row to beat.")).toBeVisible();
  for (let n = 0; n < 3; n++) {
    const truth = await cornerOnScreen(page);
    if (n < 2) await expect(page.getByTestId("fc-photo")).toHaveAttribute("data-photo", photos[n]);
    await page.getByTestId(`fc-${n < 2 ? truth : wrong(truth)}`).click();
    await expect(card.getByTestId("fc-friend")).toHaveText(
      n === 0
        ? new RegExp(
            `^Your friend called it ${truth[0] === "n" ? "north" : "south"}-.*, and got it\\.$`,
          )
        : n === 1
          ? "Your friend called this one wrong. Their run ended here, at 1 in a row."
          : "You're past your friend's 1 in a row.",
    );
    if (n < 2) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await expect(card.getByTestId("fc-challenge-line")).toHaveText(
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
  expect(await page.evaluate(() => localStorage.getItem("whereabout:four-corners-best"))).toBe("1");
  expect(errors).toEqual([]);
});

test("Your map's practice link deals a run weighted to the quarter you miss, with no best", async ({
  page,
}) => {
  // Two south-western photos called wrong: the south-west is the quarter to practise.
  await page.addInitScript(() => {
    if (localStorage.getItem("whereabout:quarter-calls")) return;
    localStorage.setItem(
      "whereabout:quarter-calls",
      JSON.stringify([
        { truth: 2, pick: 0, atlas: 2 },
        { truth: 2, pick: 3, atlas: null },
      ]),
    );
  });
  await page.goto("./map");
  await page
    .getByTestId("quarter-sense")
    .getByRole("link", { name: "Practise the quarter you miss" })
    .click();
  await expect(
    page.getByText("Four corners, practice: mostly photos from the south-west"),
  ).toBeVisible();
  await expect(page.getByText("Best", { exact: true })).toBeHidden();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const truth = await cornerOnScreen(page);
  await page.getByTestId(`fc-${wrong(truth)}`).click();
  await expect(card).toContainText("Run over: 0 in a row.");
  await expect(card.getByRole("button", { name: /Challenge a friend/ })).toHaveCount(0);
  const { width, height } = page.viewportSize()!;
  const box = (await card.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  expect(
    await page.evaluate(() => localStorage.getItem("whereabout:four-corners-best")),
  ).toBeNull();
});

test("Your map sets Four corners beside North or south?, each against Atlas, and fits the page", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // One right Four corners call, then one North or south? call either way.
  await page.goto("./four-corners");
  const truth = await cornerOnScreen(page);
  await page.getByTestId(`fc-${truth}`).click();
  await page.goto("./north-or-south");
  await expect(page.getByTestId("hemi-north")).toBeEnabled();
  await page.getByTestId("hemi-north").click();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const hemiRight = (await card.getByRole("heading").textContent()) === "Right" ? 1 : 0;

  await page.goto("./map");
  const section = page.getByTestId("compass-sense");
  await expect(
    section.getByRole("heading", { name: "The compass games side by side" }),
  ).toBeVisible();
  const games = await page
    .getByTestId("compass-sense-game")
    .evaluateAll((els) =>
      els.map((e) => [
        e.getAttribute("data-game"),
        e.getAttribute("data-calls"),
        e.getAttribute("data-right"),
      ]),
    );
  expect(games).toEqual([
    ["north-or-south", "1", String(hemiRight)],
    ["four-corners", "1", "1"],
  ]);
  // A game's name jumps to its own section further down.
  await section.getByRole("link", { name: "Four corners" }).click();
  await expect(page).toHaveURL(/#quarter-sense-heading$/);
  await section.scrollIntoViewIfNeeded();
  const { width } = page.viewportSize()!;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  for (const box of await page
    .getByTestId("compass-sense-game")
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right))) {
    expect(box).toBeLessThanOrEqual(width);
  }
  expect(errors).toEqual([]);
});

test("the compass games side by side send you to practise the game Atlas beats you most in", async ({
  page,
}) => {
  await page.goto("./map");
  // Level with Atlas in Four corners; behind it in East or west?, where a western photo was missed.
  await page.evaluate(() => {
    const call = (truth: number, pick: number, atlas: number | null) => ({ truth, pick, atlas });
    localStorage.setItem("whereabout:quarter-calls", JSON.stringify([call(0, 0, 0)]));
    localStorage.setItem(
      "whereabout:meridian-calls",
      JSON.stringify([call(0, 1, 0), call(1, 1, 1)]),
    );
  });
  await page.reload();
  const practise = page.getByTestId("compass-sense").getByRole("link", {
    name: "Practise East or west?",
  });
  await expect(practise).toBeVisible();
  const { width } = page.viewportSize()!;
  const box = (await practise.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  await practise.click();
  await expect(page).toHaveURL(/\/east-or-west\/practice\/?$/);
  // The missed photo lay west of Greenwich, so the run leans west.
  await expect(
    page.getByText("East or west?, practice: mostly photos west of Greenwich"),
  ).toBeVisible();
});

test("the compass games side by side count the daily sets you and Atlas took, down to 320px", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-22T12:00:00Z"));
  await page.goto("./map");
  // Sets on two days, each game missed on its first photo where Atlas was right.
  await page.evaluate(() => {
    const call = (truth: number, pick: number, atlas: number | null) => ({ truth, pick, atlas });
    localStorage.setItem("whereabout:quarter-calls", JSON.stringify([call(0, 0, 0)]));
    localStorage.setItem("whereabout:meridian-calls", JSON.stringify([call(0, 0, 1)]));
    const keep = (game: string, miss: object) =>
      localStorage.setItem(
        `whereabout:${game}-daily`,
        JSON.stringify({
          "2026-12-19": { calls: [miss], dealt: 40 },
          "2026-12-20": { calls: [miss], dealt: 40 },
        }),
      );
    keep("hemisphere", { id: "h", picked: "south", lat: 48, atlasLat: 40 });
    keep("east-west", { id: "w", picked: "east", lng: -74, atlasLng: -70 });
    keep("four-corners", { id: "c", picked: "sw", lat: 48, lng: 2, atlas: { lat: 45, lng: 3 } });
  });
  await page.reload();
  const taken = page.getByTestId("compass-sense-taken");
  await expect(taken).toHaveText("The daily sets of the last 30 days: you took 0, Atlas took 2.");
  await page.setViewportSize({ width: 320, height: 800 });
  const box = (await taken.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("the compass games side by side copy as one line that names no place, with a game to play", async ({
  page,
}) => {
  await page.goto("./map");
  await page.evaluate(() => {
    const call = (truth: number, pick: number, atlas: number | null) => ({ truth, pick, atlas });
    localStorage.setItem("whereabout:quarter-calls", JSON.stringify([call(0, 0, 1)]));
    localStorage.setItem(
      "whereabout:meridian-calls",
      JSON.stringify([call(0, 1, 0), call(1, 1, 1)]),
    );
  });
  await page.reload();
  const section = page.getByTestId("compass-sense");
  const share = section.getByRole("button", { name: "Share your compass" });
  await expect(share).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });
  await share.click();
  await expect(section.getByText("Result copied. Paste it anywhere.")).toBeVisible();
  const { width } = page.viewportSize()!;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  const lines = sent.split("\n");
  expect(lines.slice(0, 3)).toEqual([
    "Whereabout · The compass games",
    "🧭 50%, −50 points · ➕ 100%, +100 points",
    "My share of right calls, and my edge over Atlas",
  ]);
  // The address is a game the friend can play, not the sender's own map.
  await page.goto(lines[3]);
  await expect(page.getByTestId("fc-nw")).toBeEnabled();
});
