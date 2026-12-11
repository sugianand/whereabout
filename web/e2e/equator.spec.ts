import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { LAT_BANDS, latBand, type LatBand } from "../src/lib/game/equator";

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

/** The band of the photo on screen, read from the catalog's own latitude. */
async function bandOnScreen(page: Page): Promise<LatBand> {
  const photo = page.getByTestId("lat-photo");
  await expect(photo).toHaveAttribute("data-photo", /.+/);
  return latBand(LAT.get((await photo.getAttribute("data-photo"))!)!);
}

const bandButton = (page: Page, band: LatBand) =>
  page.getByTestId(`lat-${LAT_BANDS.indexOf(band) + 1}`);
const wrongFor = (band: LatBand): LatBand => (band === "tropics" ? "high" : "tropics");

test("How far from the equator? opens from the Games menu, plays six photos against Atlas, and keeps the best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./to-the-sea");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /How far from the equator\?/ }).click();
  await expect(page.getByText("How far from the equator? Call the latitude.")).toBeVisible();
  const { width, height } = page.viewportSize()!;
  // All four bands sit on screen, under a photo big enough to read.
  for (const band of LAT_BANDS) {
    const button = bandButton(page, band);
    await expect(button).toBeEnabled();
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  }
  expect((await page.getByTestId("lat-photo").boundingBox())!.height).toBeGreaterThan(200);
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
    if (n === 3) await page.keyboard.press(String(LAT_BANDS.indexOf(pick) + 1));
    else await bandButton(page, pick).click();
    await expect(card.getByRole("heading")).toHaveText(n < 4 ? "Correct" : "Wrong");
    const band = card.getByTestId("lat-band");
    await expect(band.locator("[aria-current='location']")).toHaveAttribute("data-band", truth);
    await expect(band.locator(`[data-band='${pick}']`)).toContainText("You");
    await expect(card).toContainText(/\d+\.\d° [NS]: |0\.0°: /);
    await expect(card).toContainText(/Atlas never pinned|Atlas's pin is at/);
    // The strip from pole to pole marks the photo's latitude, inside the card.
    const mark = (await card.getByTestId("lat-strip-photo").boundingBox())!;
    expect(mark.x).toBeGreaterThanOrEqual(0);
    expect(mark.x + mark.width).toBeLessThanOrEqual(width + 1);
    // The answer card fits the screen, with its button in reach.
    const box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    await card.getByRole("button", { name: n === 5 ? "See the results" : "Next photo" }).click();
  }

  await expect(page.getByRole("heading", { level: 1, name: "4 of 6" })).toBeVisible();
  await expect(page.getByTestId("lat-row")).toHaveCount(6);
  await expect(page.getByText("That's your new best!")).toBeVisible();

  // The best is kept, and the Games menu shows it beside the game's name.
  await page.reload();
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("4");
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByTestId("best-equator")).toHaveText("Best: 4 of 6 right");
  expect(errors).toEqual([]);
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
  await page.goto("./equator");
  const game: string[] = [];
  const senderCalls: LatBand[] = [];
  for (let n = 0; n < 6; n++) {
    const truth = await bandOnScreen(page);
    game.push((await page.getByTestId("lat-photo").getAttribute("data-photo"))!);
    const pick = n < 2 ? truth : wrongFor(truth);
    senderCalls.push(pick);
    await expect(bandButton(page, pick)).toBeEnabled();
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
    new RegExp(`/whereabout/equator/?\\?challenge=${game.join("\\.")}_[1-4]{6}$`),
  );

  // The friend, with nothing kept, gets the same six and calls them all right.
  await page.evaluate(() => localStorage.clear());
  await page.goto(link);
  await expect(page.getByText("A friend's challenge: 2 of 6 to beat.")).toBeVisible();
  const { width, height } = page.viewportSize()!;
  for (let n = 0; n < 6; n++) {
    await expect(page.getByTestId("lat-photo")).toHaveAttribute("data-photo", game[n]);
    const truth = await bandOnScreen(page);
    await expect(page.getByTestId("lat-friend")).toHaveCount(0);
    await expect(bandButton(page, truth)).toBeEnabled();
    await bandButton(page, truth).click();
    await expect(card.getByTestId("lat-friend")).toContainText(
      `Your friend so far: ${Math.min(n + 1, 2)} of ${n + 1}.`,
    );
    await expect(
      card.getByTestId("lat-band").locator(`[data-band='${senderCalls[n]}']`),
    ).toContainText("Friend");
    // The card, with the friend's line on it, still fits the screen.
    const box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    await card.getByRole("button", { name: n === 5 ? "See the results" : "Next photo" }).click();
  }
  await expect(page.getByRole("heading", { level: 1, name: "6 of 6" })).toBeVisible();
  await expect(page.getByText("You beat your friend's 2 of 6 by 4.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("whereabout:equator-best"))).toBe(null);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  await page.getByRole("button", { name: "Send yours back" }).click();
  await expect(page.getByText(/^Challenge (sent|link copied)/)).toBeVisible();
  const reply = await sent();
  expect(reply).toContain("That beats your 2. Your turn to read the sun.");

  // Head to head: both games drawn as a 1080px picture, saved, with the reply link copied.
  await page.evaluate(() => ((window as unknown as { sent: string }).sent = ""));
  const picture = page.getByRole("button", { name: "Share head to head" });
  const [download] = await Promise.all([page.waitForEvent("download"), picture.click()]);
  expect(download.suggestedFilename()).toBe("whereabout-how-far-from-the-equator-head-to-head.png");
  const png = readFileSync((await download.path())!);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1080]);
  expect(await sent()).toBe(reply);
  const kept = await page.evaluate(() => localStorage.getItem("whereabout:head-to-head"));
  expect(JSON.parse(kept!)).toEqual([
    expect.objectContaining({ game: "How far from the equator?", outcome: "won", you: "6 of 6" }),
  ]);

  // A fresh game drops the link.
  await page.getByRole("button", { name: "Play a fresh game" }).click();
  await expect(page.getByText("How far from the equator? Call the latitude.")).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  expect(errors).toEqual([]);
});

test("a broken How far from the equator? challenge says so and deals a fresh game", async ({
  page,
}) => {
  await page.goto("./equator?challenge=wm001_123");
  await expect(page.getByText(/That challenge link was cut short/)).toBeVisible();
  await expect(page.getByText("How far from the equator? Call the latitude.")).toBeVisible();
  await expect(bandButton(page, "mid")).toBeEnabled();
});

test("each call counts once on Your map's sense of latitude, by the photo's band, with the lean", async ({
  page,
}) => {
  await page.goto("./equator");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // Photo 1 called right, photo 2 called wrong; note each photo's band.
  const truths: LatBand[] = [];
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
  const section = page.getByTestId("lat-sense");
  await expect(section.getByRole("heading", { name: "Your sense of latitude" })).toBeVisible();
  await expect(page.getByTestId("lat-sense-line")).toContainText(
    "Over 2 calls you put 1 right (50%)",
  );
  const shown = await page
    .getByTestId("lat-sense-band")
    .evaluateAll((els) =>
      els.map((e) => [e.getAttribute("data-band"), Number(e.getAttribute("data-calls"))]),
    );
  const expected = LAT_BANDS.map((b): [string, number] => [
    b,
    truths.filter((t) => t === b).length,
  ]).filter(([, n]) => n > 0);
  expect(shown).toEqual(expected);
  // The miss was called the far side of the photo's band: the high latitudes for a tropical photo.
  await expect(page.getByTestId("lat-sense-lean")).toContainText(
    truths[1] === "tropics" ? "you lean toward the poles." : "you lean toward the equator.",
  );
  // A reload counts nothing again, and the section fits the page.
  await page.reload();
  await expect(page.getByTestId("lat-sense-line")).toContainText("Over 2 calls");
  await section.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("Your map's practice link deals three photos from the band you miss most and three from the one you call it", async ({
  page,
}) => {
  // The high latitudes, twice called the mid-latitudes.
  await page.addInitScript(() => {
    if (localStorage.getItem("whereabout:latitude-calls")) return;
    localStorage.setItem(
      "whereabout:latitude-calls",
      JSON.stringify([
        { truth: 3, pick: 2, atlas: 3 },
        { truth: 3, pick: 2, atlas: null },
      ]),
    );
  });
  await page.goto("./map");
  await expect(page.getByTestId("lat-sense-lean")).toContainText("you lean toward the equator.");
  await page
    .getByTestId("lat-sense")
    .getByRole("link", { name: "Practise the band you miss" })
    .click();
  await expect(page.getByText("Practice: the high latitudes or the mid-latitudes?")).toBeVisible();
  const { width } = page.viewportSize()!;
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const seen: LatBand[] = [];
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
  expect(seen.filter((b) => b === "high")).toHaveLength(3);
  expect(seen.filter((b) => b === "mid")).toHaveLength(3);
  await expect(page.getByRole("heading", { level: 1, name: "6 of 6" })).toBeVisible();
  await expect(page.getByText(/it never counts as a best\.$/)).toBeVisible();
  // A practice game sets no best for free games.
  await page.goto("./equator");
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("0");
});

test("on a 320px phone the photo, the four bands and the answer card fit", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./equator");
  for (const band of LAT_BANDS) {
    const box = (await bandButton(page, band).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(321);
    expect(box.y + box.height).toBeLessThanOrEqual(569);
  }
  expect((await page.getByTestId("lat-photo").boundingBox())!.height).toBeGreaterThan(150);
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

test("today's How far from the equator? deals the day once, keeps each call through a reload, and shares squares", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const photoOnScreen = async () => {
    const photo = page.getByTestId("lat-photo");
    await expect(photo).toHaveAttribute("data-photo", /.+/);
    return photo.getAttribute("data-photo");
  };

  // The free game links to today's.
  await page.goto("./equator");
  await expect(bandButton(page, "tropics")).toBeEnabled();
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/equator\/daily\/?$/, { timeout: 20_000 });
  await expect(page.getByText("Today's How far from the equator?", { exact: true })).toBeVisible();
  await expect(bandButton(page, "tropics")).toBeEnabled();
  const first = await photoOnScreen();

  // Everyone on one day gets the same photos: a fresh player is dealt the same first one.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(bandButton(page, "tropics")).toBeEnabled();
  expect(await photoOnScreen()).toBe(first);

  // Photo 1 called right by key; once called, a reload can't take it back.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const truth = await bandOnScreen(page);
  await page.keyboard.press(String(LAT_BANDS.indexOf(truth) + 1));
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
  await expect(page.getByTestId("lat-row")).toHaveCount(6);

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
      `^Whereabout · How far from the equator\\? · ${today}\\n☀️ 5 of 6\\n🟩[🟨🟥]🟩🟩🟩🟩\\n`,
      "u",
    ),
  );
  expect(sent).toMatch(/\/whereabout\/equator\/daily\/?$/);
  expect(sent).not.toMatch(/°/);
  expect(await page.evaluate(() => localStorage.getItem("whereabout:equator-best"))).toBe(null);

  // The result fits a 320px phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole("button", { name: "Share today's game" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test("today's How far from the equator? fits a 320px phone, its link to free games on screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./equator/daily");
  await expect(bandButton(page, "high")).toBeEnabled();
  await expect(page.getByRole("link", { name: "Free games" })).toBeInViewport();
  for (const band of LAT_BANDS) {
    const box = (await bandButton(page, band).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(321);
    expect(box.y + box.height).toBeLessThanOrEqual(569);
  }
  expect((await page.getByTestId("lat-photo").boundingBox())!.height).toBeGreaterThan(150);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("a perfect game from Stamps earns Sun reader, and its calls count toward Navigator", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(
    page.getByRole("heading", { name: "How far from the equator?", level: 2 }),
  ).toBeVisible();
  await expect(page.getByTestId("stamp-equator-sun-reader")).toHaveAttribute(
    "data-earned",
    "false",
  );
  await expect(page.getByTestId("stamp-equator-sun-reader-progress")).toHaveText(
    "0 of 6 photos right",
  );
  await expect(page.getByTestId("stamp-equator-navigator-progress")).toHaveText(
    "0 of 40 photos called",
  );

  await page
    .getByTestId("stamps-equator-intro")
    .getByRole("link", { name: "How far from the equator?", exact: true })
    .click();
  await expect(page).toHaveURL(/\/equator\/?$/);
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
  await expect(page.getByTestId("stamp-equator-sun-reader")).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-equator-navigator-progress")).toHaveText(
    "6 of 40 photos called",
  );
  await expect(page.getByTestId("stamp-equator-navigator")).toContainText(
    /So far, on the \d+ Atlas pinned, you put \d+ right, Atlas \d+/,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  expect(errors).toEqual([]);
});
