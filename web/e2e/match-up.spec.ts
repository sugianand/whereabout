import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { continentOf } from "../src/lib/continents";
import { dayWords } from "../src/lib/dayWords";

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

/** The photos on the board, in the order shown. */
async function boardIds(page: Page): Promise<string[]> {
  const ids: string[] = [];
  for (let n = 1; n <= 5; n++) {
    ids.push((await page.getByTestId(`match-photo-${n}`).getAttribute("data-photo"))!);
  }
  return ids;
}

/** Wait for a board's five photos and places, and check it is five countries of one continent. */
async function boardReady(page: Page): Promise<string[]> {
  await expect(page.getByTestId("match-place")).toHaveCount(5);
  await expect(page.getByTestId("match-photo-5")).toHaveAttribute("data-photo", /.+/);
  const ids = await boardIds(page);
  const countries = ids.map((id) => BY_ID.get(id)!.country);
  expect(new Set(countries).size).toBe(5);
  expect(new Set(countries.map((c) => continentOf(c))).size).toBe(1);
  // The places list each photo's real place, by name.
  const names = await page
    .getByTestId("match-place")
    .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.place!));
  expect([...names].sort()).toEqual([...ids].sort());
  return ids;
}

/** The place button for photo `id`'s own place. */
const placeOf = (page: Page, id: string) =>
  page.locator(`[data-testid="match-place"][data-place="${id}"]`);

test("Match up pairs three boards by tap against the catalog's real places, and keeps the best", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./");
  await page.getByRole("button", { name: "Games" }).click();
  await page
    .getByRole("dialog", { name: "Ways to play" })
    .getByRole("link", { name: /^Match up/ })
    .click();
  await expect(page).toHaveURL(/\/match-up\/?$/, { timeout: 20_000 });

  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  const seen = new Set<string>();
  let right = 0;
  for (let board = 0; board < 3; board++) {
    const ids = await boardReady(page);
    for (const id of ids) {
      expect(seen.has(id)).toBe(false);
      seen.add(id);
    }
    await expect(page.getByText(new RegExp(`board ${board + 1} of 3`))).toBeVisible();
    // Board 1 all right; boards 2 and 3 with photos 1 and 2 swapped.
    const order = board === 0 ? ids : [ids[1], ids[0], ...ids.slice(2)];
    for (const id of order) await placeOf(page, id).click();
    await page.getByRole("button", { name: "Lock in" }).click();
    const want = board === 0 ? 5 : 3;
    right += want;
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(
      new RegExp(want === 5 ? "^Every pair right" : "^3 of 5 right"),
    );
    await expect(page.getByTestId("match-answer").filter({ hasText: /^Right/ })).toHaveCount(want);
    // Each answer names the photo's real place.
    for (const [i, id] of ids.entries()) {
      await expect(page.getByTestId(`match-photo-${i + 1}`)).toContainText(BY_ID.get(id)!.place);
    }
    await card.getByRole("button", { name: board === 2 ? "See your score" : "Next board" }).click();
  }

  await expect(page.getByRole("heading", { name: `${right} of 15 pairs` })).toBeVisible();
  await expect(page.getByTestId("match-final")).toContainText(/Atlas paired \d+ of 15/);
  await expect(page.getByText("That's your new best!")).toBeVisible();

  // The best shows in the Games menu.
  await page.getByRole("button", { name: "Play again" }).click();
  await boardReady(page);
  await page.getByRole("button", { name: "Games" }).click();
  await expect(
    page.getByRole("dialog", { name: "Ways to play" }).getByText(`Best: ${right} of 15 pairs`),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("a swapped pair shows on Your map's Places you mix up, beside Atlas's pins, and fits a 320px phone", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./match-up");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  // Each board's photos, and the place Atlas gave each, read off its answers.
  const boards: { ids: string[]; atlas: string[] }[] = [];
  for (let board = 0; board < 2; board++) {
    const ids = await boardReady(page);
    const letters = await page
      .getByTestId("match-place")
      .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.place!));
    // Photos 1 and 2 swapped on both boards; the rest right.
    for (const id of [ids[1], ids[0], ...ids.slice(2)]) await placeOf(page, id).click();
    await page.getByRole("button", { name: "Lock in" }).click();
    await expect(page.getByTestId("match-answer")).toHaveCount(5);
    const atlas: string[] = [];
    for (const [i, id] of ids.entries()) {
      const text = (await page.getByTestId(`match-photo-${i + 1}`).textContent()) ?? "";
      const said = /Atlas said ([A-E])/.exec(text);
      atlas.push(said ? letters["ABCDE".indexOf(said[1])] : id);
    }
    boards.push({ ids, atlas });
    if (board === 0) await card.getByRole("button", { name: "Next board" }).click();
  }

  // Leave mid-game: both locked boards already count.
  await page.goto("./map");
  const section = page.getByTestId("match-mix-ups");
  await expect(section.getByRole("heading", { name: "Places you mix up" })).toBeVisible();
  const atlasRight = boards.reduce(
    (n, b) => n + b.ids.filter((id, i) => b.atlas[i] === id).length,
    0,
  );
  await expect(page.getByTestId("match-mix-ups-line")).toHaveText(
    `Over 2 boards you paired 6 of 10 right; Atlas's pins, ${atlasRight}.`,
  );
  const country = (id: string) => BY_ID.get(id)!.country.toUpperCase();
  for (const { ids, atlas } of boards) {
    const pair = [ids[0], ids[1]].map(country).sort().join("|");
    // Atlas mixed the same two up when it gave either photo the other's place.
    const mixed = atlas[0] === ids[1] || atlas[1] === ids[0];
    const item = page.locator(`[data-testid="match-mix-up"][data-pair="${pair}"]`);
    // The two boards are on different continents, so each pair met on one board.
    await expect(item).toHaveAttribute("data-boards", "1");
    await expect(item).toHaveAttribute("data-you", "1");
    await expect(item).toHaveAttribute("data-atlas", mixed ? "1" : "0");
    await expect(item).toContainText(
      mixed ? "Atlas's pins did on every one." : "Atlas's pins never did.",
    );
  }
  const first = (await page.getByTestId("match-mix-up").first().boundingBox())!;
  expect(first.x + first.width).toBeLessThanOrEqual(321);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await section.getByRole("link", { name: "Play Match up" }).click();
  await expect(page).toHaveURL(/\/match-up\/?$/);
});

test("a 320px phone fits a whole board and its answer without scrolling sideways", async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 1000) >= 768, "a phone layout check");
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("./match-up");
  const ids = await boardReady(page);
  const fits = async () => {
    const { scroll, client } = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(scroll).toBeLessThanOrEqual(client);
  };
  await fits();
  for (const id of ids) {
    const place = placeOf(page, id);
    await place.scrollIntoViewIfNeeded();
    const box = (await place.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    await place.tap();
  }
  await page.getByRole("button", { name: "Lock in" }).tap();
  await expect(page.getByRole("button", { name: "Next board" })).toBeInViewport();
  await fits();
});

test("today's Match up deals the day once, keeps each board through a reload, and shares squares", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  const day = new Date().toISOString().slice(0, 10);

  // From a free game to today's.
  await page.goto("./match-up");
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/match-up\/daily\/?$/);
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);

  // Board 1 all right, boards 2 and 3 with photos 1 and 2 swapped: 11 of 15.
  const dealt: string[][] = [];
  const play = async (board: number) => {
    await expect(
      page.getByText(new RegExp(`^Match up today, board ${board + 1} of 3`)),
    ).toBeVisible();
    const ids = await boardReady(page);
    dealt.push(ids);
    const order = board === 0 ? ids : [ids[1], ids[0], ...ids.slice(2)];
    for (const id of order) await placeOf(page, id).click();
    await page.getByRole("button", { name: "Lock in" }).click();
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(
      board === 0 ? /^Every pair right/ : /^3 of 5 right/,
    );
  };
  await play(0);

  // A reload on the answer can't take the board back: it picks up at board 2, its pairs kept.
  await page.reload();
  await expect(page.locator("dd", { hasText: /^5$/ })).toBeVisible();
  await play(1);
  await card.getByRole("button", { name: "Next board" }).click();
  await play(2);
  await card.getByRole("button", { name: "See your score" }).click();
  expect(new Set(dealt.flat()).size).toBe(15);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("11 of 15 pairs");
  await expect(page.getByText(`Match up · today's game · ${dayWords(day)}`)).toBeVisible();
  const summary = page.getByText(/^Atlas paired \d+ of 15 from its own pins\./);
  const atlas = (await summary.textContent())!.match(/paired (\d+) of/)![1]!;
  const rows = page.getByTestId("match-day-board");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText(
    `${BY_ID.get(dealt[1][0])!.place}: you said ${BY_ID.get(dealt[1][1])!.place}`,
  );
  await page.getByRole("button", { name: "Share today's game" }).click();
  await expect(page.getByRole("status")).toHaveText("Result copied. Paste it anywhere.");
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  expect(sent).toContain(`Whereabout · Match up · ${day}`);
  expect(sent).toContain(`🧩 11 of 15 pairs · Atlas ${atlas}`);
  expect(sent).toContain(["🟩🟩🟩🟩🟩", "🟥🟥🟩🟩🟩", "🟥🟥🟩🟩🟩"].join("\n"));
  expect(sent).toMatch(/\/match-up\/daily\/$/);
  // No place and no photo: the share spoils no board.
  for (const id of dealt.flat()) {
    expect(sent).not.toContain(id);
    expect(sent).not.toContain(BY_ID.get(id)!.place);
  }
  // The free game's best is untouched.
  expect(await page.evaluate(() => localStorage.getItem("whereabout:match-up-best"))).toBe(null);

  // The day is never dealt again, and a second browser is dealt the same first board.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("11 of 15 pairs");
  await expect(page.getByRole("button", { name: "Lock in" })).toHaveCount(0);
  await page.evaluate(() => localStorage.removeItem("whereabout:match-up-daily"));
  await page.reload();
  expect(await boardReady(page)).toEqual(dealt[0]);
  expect(errors).toEqual([]);
});

test("today's Match up result fits a 320px phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./match-up/daily");
  const linkBox = (await page.getByRole("link", { name: "Free games" }).boundingBox())!;
  expect(linkBox.x + linkBox.width).toBeLessThanOrEqual(321);
  for (let board = 0; board < 3; board++) {
    const ids = await boardReady(page);
    for (const id of ids) await placeOf(page, id).click();
    await page.getByRole("button", { name: "Lock in" }).click();
    await page.getByRole("button", { name: board === 2 ? "See your score" : "Next board" }).click();
  }
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("15 of 15 pairs");
  await expect(page.getByRole("button", { name: "Share today's game" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

/** Stand in for the share sheet and the clipboard, keeping what was sent on `window.sent`. */
async function catchShares(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });
  return () => page.evaluate(() => (window as unknown as { sent: string }).sent);
}

test("a Match up challenge deals a friend the same boards, with the sender's pairs shown after theirs", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const sent = await catchShares(page);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });

  // The sender: every pair right on board 1, photos 1 and 2 swapped on boards 2 and 3: 11.
  await page.goto("./match-up");
  const boards: string[][] = [];
  for (let board = 0; board < 3; board++) {
    const ids = await boardReady(page);
    boards.push(ids);
    const order = board === 0 ? ids : [ids[1], ids[0], ...ids.slice(2)];
    for (const id of order) await placeOf(page, id).click();
    await page.getByRole("button", { name: "Lock in" }).click();
    await expect(card.getByTestId("match-friend-board")).toHaveCount(0);
    await card.getByRole("button", { name: board === 2 ? "See your score" : "Next board" }).click();
  }
  await expect(page.getByRole("heading", { name: "11 of 15 pairs" })).toBeVisible();
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(page.getByText(/^Challenge (sent|link copied)/)).toBeVisible();
  const message = await sent();
  expect(message.split("\n")[0]).toMatch(
    /^Whereabout · Match up: 11 of 15 pairs\. Atlas paired \d+ of 15\.$/,
  );
  const link = message.split("\n").at(-1)!;
  const pairings = ["01234", "10234", "10234"];
  expect(link).toMatch(
    new RegExp(
      `/whereabout/match-up/?\\?challenge=${boards.map((ids, b) => `${ids.join("\\.")}\\.${pairings[b]}`).join("_")}$`,
    ),
  );
  // No place or country rides along: the message spoils no photo.
  for (const id of boards.flat()) expect(message).not.toContain(BY_ID.get(id)!.place);

  // The friend, with nothing kept, gets the same boards in the same order and pairs every one
  // right.
  await page.evaluate(() => localStorage.clear());
  await page.goto(link);
  await expect(page.getByTestId("match-challenge")).toHaveText("11");
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);
  for (let board = 0; board < 3; board++) {
    const ids = await boardReady(page);
    expect(ids).toEqual(boards[board]);
    await expect(page.getByTestId("match-friend-score")).toHaveText(String([0, 5, 8][board]));
    await expect(page.getByTestId("match-friend-pair")).toHaveCount(0);
    for (const id of ids) await placeOf(page, id).click();
    await page.getByRole("button", { name: "Lock in" }).click();
    await expect(card.getByTestId("match-friend-board")).toHaveText(
      `Your friend paired ${board === 0 ? 5 : 3} of 5 on this board.`,
    );
    const friend = page.getByTestId("match-friend-pair");
    await expect(friend).toHaveCount(5);
    if (board > 0) {
      // The letter the friend gave photo 1 is the letter of photo 2's place on this screen.
      const letters = await page
        .getByTestId("match-place")
        .evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset.place!));
      await expect(friend.first()).toHaveText(
        `. Your friend said ${"ABCDE"[letters.indexOf(ids[1])]}`,
      );
    }
    await expect(friend.last()).toHaveText(". Your friend got it");
    await card.getByRole("button", { name: board === 2 ? "See your score" : "Next board" }).click();
  }
  await expect(page.getByRole("heading", { name: "15 of 15 pairs" })).toBeVisible();
  await expect(page.getByTestId("match-challenge-line")).toHaveText(
    "You beat your friend's 11 pairs by 4.",
  );
  expect(await page.evaluate(() => localStorage.getItem("whereabout:match-up-best"))).toBeNull();

  await page.getByRole("button", { name: "Send yours back" }).click();
  await expect(page.getByText(/^Challenge (sent|link copied)/)).toBeVisible();
  const reply = await sent();
  expect(reply.split("\n")[1]).toBe("That beats your 11 pairs. Your turn to match them.");
  expect(reply.split("\n").at(-1)).toMatch(
    new RegExp(`\\?challenge=${boards.map((ids) => `${ids.join("\\.")}\\.01234`).join("_")}$`),
  );

  // Head to head: both games as a 1080px picture, saved, with the reply link copied.
  await page.evaluate(() => ((window as unknown as { sent: string }).sent = ""));
  const picture = page.getByRole("button", { name: "Share head to head" });
  const [download] = await Promise.all([page.waitForEvent("download"), picture.click()]);
  expect(download.suggestedFilename()).toBe("whereabout-match-up-head-to-head.png");
  const png = readFileSync((await download.path())!);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);
  expect(await sent()).toBe(reply);

  // A fresh game drops the link.
  await page.getByRole("button", { name: "Play a fresh game" }).click();
  await boardReady(page);
  await expect(page.getByTestId("match-challenge")).toHaveCount(0);
  expect(new URL(page.url()).search).toBe("");
  expect(errors).toEqual([]);
});

test("a broken Match up challenge says so and deals a fresh game", async ({ page }) => {
  await page.goto("./match-up?challenge=wm001.wm002.01234");
  await expect(page.getByText(/That challenge link was cut short/)).toBeVisible();
  await expect(page.getByTestId("match-challenge")).toHaveCount(0);
  await boardReady(page);
  expect(new URL(page.url()).search).toBe("");
});

test("a Match up challenge's answers and end buttons fit a 320px phone", async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 1000) >= 768, "a phone layout check");
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 320, height: 640 });
  const sent = await catchShares(page);
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  // A free game first, to get a real link; then play it as the friend.
  await page.goto("./match-up");
  for (let board = 0; board < 3; board++) {
    const ids = await boardReady(page);
    for (const id of ids) await placeOf(page, id).tap();
    await page.getByRole("button", { name: "Lock in" }).tap();
    await page.getByRole("button", { name: board === 2 ? "See your score" : "Next board" }).tap();
  }
  await page.getByRole("button", { name: "Challenge a friend" }).tap();
  await expect(page.getByText(/^Challenge (sent|link copied)/)).toBeVisible();
  await page.goto((await sent()).split("\n").at(-1)!);
  await expect(page.getByTestId("match-challenge")).toHaveText("15");
  for (let board = 0; board < 3; board++) {
    const ids = await boardReady(page);
    // Photos 1 and 2 swapped.
    for (const id of [ids[1], ids[0], ...ids.slice(2)]) await placeOf(page, id).tap();
    await page.getByRole("button", { name: "Lock in" }).tap();
    await expect(page.getByTestId("match-friend-board")).toBeVisible();
    await expect(page.getByRole("button", { name: /Next board|See your score/ })).toBeInViewport();
    for (const line of await page.getByTestId("match-friend-pair").all()) {
      const box = (await line.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(321);
    }
    await fits();
    await page.getByRole("button", { name: board === 2 ? "See your score" : "Next board" }).tap();
  }
  await expect(page.getByTestId("match-challenge-line")).toHaveText(
    "Your friend's 15 pairs wins, by 6.",
  );
  for (const label of ["Play a fresh game", "Send yours back", "Share head to head"]) {
    const button = page.getByRole("button", { name: label });
    await button.scrollIntoViewIfNeeded();
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(321);
  }
  await fits();
});

test("a whole game paired right earns Perfect match, with every board counted toward Fine print", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Match up", level: 2 })).toBeVisible();
  const perfect = page.getByTestId("stamp-match-perfect");
  await expect(perfect).toHaveAttribute("data-earned", "false");
  await expect(page.getByTestId("stamp-match-perfect-progress")).toHaveText("0 of 15 pairs");
  await expect(page.getByTestId("stamp-match-fine-print-progress")).toHaveText(
    "0 of 10 boards locked",
  );

  await page
    .getByTestId("stamps-match-intro")
    .getByRole("link", { name: "Match up", exact: true })
    .click();
  await expect(page).toHaveURL(/\/match-up\/?$/);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  for (let board = 0; board < 3; board++) {
    const ids = await boardReady(page);
    for (const id of ids) await placeOf(page, id).click();
    await page.getByRole("button", { name: "Lock in" }).click();
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(/^Every pair right/);
    await card.getByRole("button", { name: board === 2 ? "See your score" : "Next board" }).click();
  }
  await expect(page.getByRole("heading", { name: "15 of 15 pairs" })).toBeVisible();
  const final = (await page.getByTestId("match-final").textContent())!;
  const atlas = Number(final.match(/Atlas paired (\d+) of 15/)![1]);

  await page.goto("./stamps");
  await expect(perfect).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamps-standing")).toContainText("since you last looked");
  await expect(page.getByTestId("stamp-match-fine-print-progress")).toHaveText(
    "3 of 10 boards locked",
  );
  await expect(page.getByTestId("stamp-match-fine-print")).toContainText(
    `Right pairs so far: yours 15 of 15, Atlas's pins ${atlas}`,
  );

  await page.setViewportSize({ width: 320, height: 700 });
  await perfect.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page
    .getByTestId("stamps-match-intro")
    .getByRole("link", { name: /the places you mix up on Your map/ })
    .click();
  await expect(page).toHaveURL(/\/map\/?$/);
  expect(errors).toEqual([]);
});
