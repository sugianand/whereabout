import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";
import { mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import land50m from "world-atlas/land-50m.json";

import { SEA_BANDS, seaBand, type SeaBand } from "../src/lib/game/toTheSea";
import { kmToSea, type Coastline } from "../src/lib/seaDistance";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; lat: number; lng: number }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const PLACE = new Map(CATALOG.map((p) => [p.id, p]));
const topology = land50m as unknown as Topology;
const COASTS = mesh(topology, topology.objects.land as GeometryCollection)
  .coordinates as unknown as Coastline[];

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** The band of the photo on screen, measured here the way the site measures it at build time. */
async function bandOnScreen(page: Page): Promise<SeaBand> {
  const photo = page.getByTestId("sea-photo");
  await expect(photo).toHaveAttribute("data-photo", /.+/);
  const p = PLACE.get((await photo.getAttribute("data-photo"))!)!;
  return seaBand(kmToSea(p, COASTS)!);
}

const bandButton = (page: Page, band: SeaBand) =>
  page.getByTestId(`sea-${SEA_BANDS.indexOf(band) + 1}`);
const wrongFor = (band: SeaBand): SeaBand => (band === "coast" ? "far" : "coast");

test("How far to the sea? opens from the Games menu, plays six photos against Atlas, and keeps the best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./next-door");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /How far to the sea\?/ }).click();
  await expect(page.getByText("How far to the sea? Call the distance.")).toBeVisible();
  const { width, height } = page.viewportSize()!;
  // All four bands sit on screen, under a photo big enough to read.
  for (const band of SEA_BANDS) {
    const button = bandButton(page, band);
    await expect(button).toBeEnabled();
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  }
  expect((await page.getByTestId("sea-photo").boundingBox())!.height).toBeGreaterThan(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  // Four right calls (the first three by tap, the fourth by key), then two wrong ones.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 6; n++) {
    await expect(page.getByText(`Photo ${n + 1} of 6`, { exact: true })).toBeVisible();
    const truth = await bandOnScreen(page);
    const pick = n < 4 ? truth : wrongFor(truth);
    await expect(bandButton(page, pick)).toBeEnabled();
    if (n === 3) await page.keyboard.press(String(SEA_BANDS.indexOf(pick) + 1));
    else await bandButton(page, pick).click();
    await expect(card.getByRole("heading")).toHaveText(n < 4 ? "Correct" : "Wrong");
    const band = card.getByTestId("sea-band");
    await expect(band.locator("[aria-current='location']")).toHaveAttribute("data-band", truth);
    await expect(band.locator(`[data-band='${pick}']`)).toContainText("You");
    await expect(card).toContainText(/from the sea: /);
    await expect(card).toContainText(/Atlas never pinned|Atlas's pin is/);
    // The answer card fits the screen, with its button in reach.
    const box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    await card.getByRole("button", { name: n === 5 ? "See the results" : "Next photo" }).click();
  }

  await expect(page.getByRole("heading", { level: 1, name: "4 of 6" })).toBeVisible();
  await expect(page.getByTestId("sea-row")).toHaveCount(6);
  await expect(page.getByText("That's your new best!")).toBeVisible();

  // The best is kept, and the Games menu shows it beside the game's name.
  await page.reload();
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("4");
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByTestId("best-to-the-sea")).toHaveText("Best: 4 of 6 right");
  expect(errors).toEqual([]);
});

test("each call counts once on Your map's sense of the sea, by the photo's band, with the lean", async ({
  page,
}) => {
  await page.goto("./to-the-sea");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // Photo 1 called right, photo 2 called wrong; note each photo's band.
  const truths: SeaBand[] = [];
  for (const wrong of [false, true]) {
    const truth = await bandOnScreen(page);
    truths.push(truth);
    const pick = wrong ? wrongFor(truth) : truth;
    await expect(bandButton(page, pick)).toBeEnabled();
    await bandButton(page, pick).click();
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Wrong" : "Correct");
    await card.getByRole("button", { name: "Next photo" }).click();
  }

  await page.goto("./map");
  const section = page.getByTestId("sea-sense");
  await expect(section.getByRole("heading", { name: "Your sense of the sea" })).toBeVisible();
  await expect(page.getByTestId("sea-sense-line")).toContainText(
    "Over 2 calls you put 1 right (50%)",
  );
  const shown = await page
    .getByTestId("sea-sense-band")
    .evaluateAll((els) =>
      els.map((e) => [e.getAttribute("data-band"), Number(e.getAttribute("data-calls"))]),
    );
  const expected = SEA_BANDS.map((b): [string, number] => [
    b,
    truths.filter((t) => t === b).length,
  ]).filter(([, n]) => n > 0);
  expect(shown).toEqual(expected);
  // The miss was called the far side of the photo's band: the coast for an inland photo.
  await expect(page.getByTestId("sea-sense-lean")).toContainText(
    truths[1] === "coast" ? "you lean inland." : "you lean coastward.",
  );
  // A reload counts nothing again, and the section fits the page.
  await page.reload();
  await expect(page.getByTestId("sea-sense-line")).toContainText("Over 2 calls");
  await section.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("Your map's practice link deals three photos from the band you miss most and three from the one you call it", async ({
  page,
}) => {
  // Inland, twice called near the sea.
  await page.addInitScript(() => {
    if (localStorage.getItem("whereabout:sea-calls")) return;
    localStorage.setItem(
      "whereabout:sea-calls",
      JSON.stringify([
        { truth: 2, pick: 1, atlas: 2 },
        { truth: 2, pick: 1, atlas: null },
      ]),
    );
  });
  await page.goto("./map");
  await expect(page.getByTestId("sea-sense-lean")).toContainText("you lean coastward.");
  await page.getByRole("link", { name: "Practise the band you miss" }).click();
  await expect(page.getByText("Practice: inland or near the sea?")).toBeVisible();
  const { width } = page.viewportSize()!;
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const seen: SeaBand[] = [];
  for (let n = 0; n < 6; n++) {
    await expect(page.getByText(`Photo ${n + 1} of 6`, { exact: true })).toBeVisible();
    const truth = await bandOnScreen(page);
    seen.push(truth);
    await expect(bandButton(page, truth)).toBeEnabled();
    await bandButton(page, truth).click();
    await expect(card.getByRole("heading")).toHaveText("Correct");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await card.getByRole("button", { name: n === 5 ? "See the results" : "Next photo" }).click();
  }
  expect(seen.filter((b) => b === "inland")).toHaveLength(3);
  expect(seen.filter((b) => b === "near")).toHaveLength(3);
  await expect(page.getByRole("heading", { level: 1, name: "6 of 6" })).toBeVisible();
  await expect(page.getByText(/it never counts as a best\.$/)).toBeVisible();
  // A practice game sets no best for free games.
  await page.goto("./to-the-sea");
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("0");
});

test("a challenge link deals a friend the same six photos, with the sender's band shown after theirs", async ({
  page,
}) => {
  test.setTimeout(120_000);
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
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const sent = () => page.evaluate(() => (window as unknown as { sent: string }).sent);

  // The sender calls the first two right and the other four wrong: 2 of 6.
  await page.goto("./to-the-sea");
  const game: string[] = [];
  const senderCalls: SeaBand[] = [];
  for (let n = 0; n < 6; n++) {
    const truth = await bandOnScreen(page);
    game.push((await page.getByTestId("sea-photo").getAttribute("data-photo"))!);
    const pick = n < 2 ? truth : wrongFor(truth);
    senderCalls.push(pick);
    await bandButton(page, pick).click();
    await card.getByRole("button", { name: n === 5 ? "See the results" : "Next photo" }).click();
  }
  await expect(page.getByRole("heading", { level: 1, name: "2 of 6" })).toBeVisible();
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(page.getByText(/^Challenge (sent|link copied)/)).toBeVisible();
  const message = await sent();
  expect(message).toContain("I called 2 of 6 right.");
  const link = message.split("\n").at(-1)!;
  expect(link).toMatch(
    new RegExp(`/whereabout/to-the-sea/?\\?challenge=${game.join("\\.")}_[1-4]{6}$`),
  );

  // The friend, with nothing kept, gets the same six and calls them all right.
  await page.evaluate(() => localStorage.clear());
  await page.goto(link);
  await expect(page.getByText("A friend's challenge: 2 of 6 to beat.")).toBeVisible();
  const { width, height } = page.viewportSize()!;
  for (let n = 0; n < 6; n++) {
    await expect(page.getByTestId("sea-photo")).toHaveAttribute("data-photo", game[n]);
    const truth = await bandOnScreen(page);
    await expect(page.getByTestId("sea-friend")).toHaveCount(0);
    await expect(bandButton(page, truth)).toBeEnabled();
    await bandButton(page, truth).click();
    await expect(card.getByTestId("sea-friend")).toContainText(
      `Your friend so far: ${Math.min(n + 1, 2)} of ${n + 1}.`,
    );
    await expect(
      card.getByTestId("sea-band").locator(`[data-band='${senderCalls[n]}']`),
    ).toContainText("Friend");
    // The card, with the friend's line on it, still fits the screen.
    const box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    await card.getByRole("button", { name: n === 5 ? "See the results" : "Next photo" }).click();
  }
  await expect(page.getByRole("heading", { level: 1, name: "6 of 6" })).toBeVisible();
  await expect(page.getByText("You beat your friend's 2 of 6 by 4.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("whereabout:to-the-sea-best"))).toBe(null);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  await page.getByRole("button", { name: "Send yours back" }).click();
  await expect(page.getByText(/^Challenge (sent|link copied)/)).toBeVisible();
  const reply = await sent();
  expect(reply).toContain("That beats your 2. Your turn to find the coast.");

  // Head to head: both games drawn as a 1080px picture, saved, with the reply link copied.
  await page.evaluate(() => ((window as unknown as { sent: string }).sent = ""));
  const picture = page.getByRole("button", { name: "Share head to head" });
  const [download] = await Promise.all([page.waitForEvent("download"), picture.click()]);
  expect(download.suggestedFilename()).toBe("whereabout-how-far-to-the-sea-head-to-head.png");
  const png = readFileSync((await download.path())!);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);
  expect(await sent()).toBe(reply);
  const kept = await page.evaluate(() => localStorage.getItem("whereabout:head-to-head"));
  expect(JSON.parse(kept!)).toEqual([
    expect.objectContaining({ game: "How far to the sea?", outcome: "won", you: "6 of 6" }),
  ]);

  // A fresh game drops the link.
  await page.getByRole("button", { name: "Play a fresh game" }).click();
  await expect(page.getByText("How far to the sea? Call the distance.")).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  expect(errors).toEqual([]);
});

test("a broken How far to the sea? challenge says so and deals a fresh game", async ({ page }) => {
  await page.goto("./to-the-sea?challenge=wm001_123");
  await expect(page.getByText(/That challenge link was cut short/)).toBeVisible();
  await expect(page.getByText("How far to the sea? Call the distance.")).toBeVisible();
  await expect(bandButton(page, "inland")).toBeEnabled();
});

test("on a 320px phone the photo, the four bands and the answer card fit", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./to-the-sea");
  for (const band of SEA_BANDS) {
    const box = (await bandButton(page, band).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(321);
    expect(box.y + box.height).toBeLessThanOrEqual(569);
  }
  expect((await page.getByTestId("sea-photo").boundingBox())!.height).toBeGreaterThan(150);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  const truth = await bandOnScreen(page);
  await expect(bandButton(page, truth)).toBeEnabled();
  await bandButton(page, truth).click();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  await expect(card.getByRole("heading")).toHaveText("Correct");
  const box = (await card.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(569);
  await expect(card.getByRole("button", { name: "Next photo" })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("today's How far to the sea? deals the day once, keeps each call through a reload, and shares squares", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const photoOnScreen = async () => {
    const photo = page.getByTestId("sea-photo");
    await expect(photo).toHaveAttribute("data-photo", /.+/);
    return photo.getAttribute("data-photo");
  };

  // The free game links to today's.
  await page.goto("./to-the-sea");
  await expect(bandButton(page, "coast")).toBeEnabled();
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/to-the-sea\/daily\/?$/, { timeout: 20_000 });
  await expect(page.getByText("Today's How far to the sea?", { exact: true })).toBeVisible();
  await expect(bandButton(page, "coast")).toBeEnabled();
  const first = await photoOnScreen();

  // Everyone on one day gets the same photos: a fresh player is dealt the same first one.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(bandButton(page, "coast")).toBeEnabled();
  expect(await photoOnScreen()).toBe(first);

  // Photo 1 called right by key; once called, a reload can't take it back.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const truth = await bandOnScreen(page);
  await page.keyboard.press(String(SEA_BANDS.indexOf(truth) + 1));
  await expect(card.getByRole("heading")).toHaveText("Correct");
  await page.reload();
  await expect(page.getByText("Photo 2 of 6", { exact: true })).toBeVisible();
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);

  // The rest: photo 2 wrong, the others right.
  for (let n = 2; n <= 6; n++) {
    await expect(page.getByText(`Photo ${n} of 6`, { exact: true })).toBeVisible();
    const band = await bandOnScreen(page);
    const pick = n === 2 ? wrongFor(band) : band;
    await expect(bandButton(page, pick)).toBeEnabled();
    await bandButton(page, pick).click();
    await expect(card.getByRole("heading")).toHaveText(n === 2 ? "Wrong" : "Correct");
    await card.getByRole("button", { name: n === 6 ? "See the results" : "Next photo" }).click();
  }

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText("5 of 6 right");
  await page.reload();
  await expect(heading).toHaveText("5 of 6 right");
  await expect(page.getByText(/The next game is dealt in/)).toBeVisible();
  await expect(page.getByTestId("sea-row")).toHaveCount(6);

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
  // Photo 2 was called a band or more off: yellow or red, the rest green.
  expect(sent).toMatch(
    new RegExp(
      `^Whereabout · How far to the sea\\? · ${today}\\n🌊 5 of 6\\n🟩[🟨🟥]🟩🟩🟩🟩\\n`,
      "u",
    ),
  );
  expect(sent).toMatch(/\/whereabout\/to-the-sea\/daily\/?$/);
  expect(await page.evaluate(() => localStorage.getItem("whereabout:to-the-sea-best"))).toBe(null);

  // The result fits a 320px phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole("button", { name: "Share today's game" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test("today's How far to the sea? fits a 320px phone, its link to free games on screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./to-the-sea/daily");
  await expect(bandButton(page, "far")).toBeEnabled();
  await expect(page.getByRole("link", { name: "Free games" })).toBeInViewport();
  for (const band of SEA_BANDS) {
    const box = (await bandButton(page, band).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(321);
    expect(box.y + box.height).toBeLessThanOrEqual(569);
  }
  expect((await page.getByTestId("sea-photo").boundingBox())!.height).toBeGreaterThan(150);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("a perfect game from Stamps earns Shoreline, and its calls count toward Tide reader", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "How far to the sea?", level: 2 })).toBeVisible();
  await expect(page.getByTestId("stamp-sea-shoreline")).toHaveAttribute("data-earned", "false");
  await expect(page.getByTestId("stamp-sea-shoreline-progress")).toHaveText("0 of 6 photos right");
  await expect(page.getByTestId("stamp-sea-tide-reader-progress")).toHaveText(
    "0 of 40 photos called",
  );

  await page
    .getByTestId("stamps-sea-intro")
    .getByRole("link", { name: "How far to the sea?", exact: true })
    .click();
  await expect(page).toHaveURL(/\/to-the-sea\/?$/);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 6; n++) {
    await expect(page.getByText(`Photo ${n + 1} of 6`, { exact: true })).toBeVisible();
    const truth = await bandOnScreen(page);
    await expect(bandButton(page, truth)).toBeEnabled();
    await bandButton(page, truth).click();
    await expect(card.getByRole("heading")).toHaveText("Correct");
    await card.getByRole("button", { name: n === 5 ? "See the results" : "Next photo" }).click();
  }
  await expect(page.getByRole("heading", { level: 1, name: "6 of 6" })).toBeVisible();

  await page.goto("./stamps");
  await expect(page.getByTestId("stamp-sea-shoreline")).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-sea-tide-reader-progress")).toHaveText(
    "6 of 40 photos called",
  );
  await expect(page.getByTestId("stamp-sea-tide-reader")).toContainText(
    /So far, on the \d+ Atlas pinned, you put \d+ right, Atlas \d+/,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  expect(errors).toEqual([]);
});
