import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { continentOf } from "../src/lib/continents";
import { TODAY_GAMES } from "../src/lib/game/today";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
type Spot = { lng: number; lat: number };
const CATALOG = new Map(
  (
    JSON.parse(readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8")) as ({
      id: string;
      country: string;
    } & Spot)[]
  ).map((p) => [p.id, { lng: p.lng, lat: p.lat, country: p.country }]),
);
const ATLAS: Record<string, Spot> = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/atlas.json"), "utf8"),
).guesses;

// Kilometres: a language region that reads distances in them.
test.use({ locale: "de-DE" });

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

const toRad = (d: number) => (d * Math.PI) / 180;
function km(a: Spot, b: Spot) {
  const h =
    Math.sin(toRad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(toRad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** The photo on screen: where it was taken and where Atlas pinned it. */
async function onScreen(page: Page) {
  await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
  const id = (await page.locator("main[data-photo]").getAttribute("data-photo"))!;
  return { truth: CATALOG.get(id)!, atlas: ATLAS[id]! };
}

/**
 * Drop the pin with the keyboard and walk it with the arrows to within half a degree of
 * `target`'s latitude and longitude (Shift moves 10°).
 */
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
  const steps: [number, string, string][] = [
    [dx, "ArrowRight", "ArrowLeft"],
    [dy, "ArrowUp", "ArrowDown"],
  ];
  for (const [d, plus, minus] of steps) {
    const key = d < 0 ? minus : plus;
    const n = Math.abs(d);
    for (let i = 0; i < Math.floor(n / 10); i++) await page.keyboard.press(`Shift+${key}`);
    for (let i = 0; i < n % 10; i++) await page.keyboard.press(key);
  }
}

const points = (text: string) => Number(text.replace(/[^\d]/g, ""));

test("Think like Atlas deals photos Atlas missed, and pays a pin on Atlas's guess over the right answer", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./");
  await page.getByRole("button", { name: "Games" }).click();
  await page
    .getByRole("dialog", { name: "Ways to play" })
    .getByRole("link", { name: /^Think like Atlas/ })
    .click();
  await expect(page).toHaveURL(/\/think-like-atlas\/?$/, { timeout: 20_000 });

  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  const button = page.getByRole("button", { name: "Tap the globe where Atlas guessed" });
  let total = 0;
  for (let n = 0; n < 5; n++) {
    await expect(page.getByText(`Think like Atlas: photo ${n + 1} of 5`)).toBeVisible();
    const { truth, atlas } = await onScreen(page);
    // Every photo dealt is one Atlas missed by 500 km or more.
    expect(km(truth, atlas)).toBeGreaterThanOrEqual(500);
    await expect(button).toBeDisabled();
    await pinNear(page, atlas);
    await page.keyboard.press("g");
    await expect(card).toBeVisible();
    // Within half a degree of Atlas's pin: nearer it than the real place, which is 500 km off.
    await expect(card.getByTestId("think-verdict")).toHaveText(
      "Nearer Atlas's guess than the right answer",
    );
    const scored = points((await card.getByRole("heading", { level: 2 }).textContent())!);
    expect(scored).toBeGreaterThan(4500);
    total += scored;
    await expect(card.getByTestId("think-answer-line")).toContainText("Atlas missed by");
    await expect(page.getByTestId("think-score")).toHaveText(total.toLocaleString("en-US"));
    await card.getByRole("button", { name: n < 4 ? "Next photo" : "See your score" }).click();
  }

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `${total.toLocaleString("en-US")} points`,
  );
  await expect(page.getByText("That's your new best!")).toBeVisible();
  await expect(page.getByTestId("think-final")).toContainText(
    "nearer Atlas's guess than the right answer on 5 of 5 photos",
  );
  await expect(page.getByTestId("think-row")).toHaveCount(5);

  // The best shows in the Games menu.
  await page.getByRole("button", { name: "Play again" }).click();
  await expect(page.getByText("Think like Atlas: photo 1 of 5")).toBeVisible();
  await page.getByRole("button", { name: "Games" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Ways to play" })
      .getByText(`Best: ${total.toLocaleString("en-US")} points`),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("a 320px phone fits a Think like Atlas photo and its answer without scrolling sideways", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("./think-like-atlas");
  const { truth } = await onScreen(page);
  await pinNear(page, truth);
  const guess = page.getByRole("button", { name: "Guess: Atlas pinned it here" });
  await expect(guess).toBeVisible();
  const box = (await guess.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(321);
  await guess.click();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  await expect(card.getByTestId("think-answer-line")).toContainText("Atlas missed by");
  const next = card.getByRole("button", { name: "Next photo" });
  await expect(next).toBeVisible();
  const nextBox = (await next.boundingBox())!;
  expect(nextBox.x + nextBox.width).toBeLessThanOrEqual(321);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("? lists Think like Atlas's controls, and G guesses", async ({ page, isMobile }) => {
  test.skip(isMobile, "the keys are checked on the desktop project");
  await page.goto("./think-like-atlas");
  await onScreen(page);
  await page.keyboard.press("?");
  const sheet = page.getByRole("dialog", { name: "Controls for Think like Atlas" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Guess: your pin scores by how near it is to Atlas's");
  // G pressed in the sheet doesn't guess behind it.
  await page.keyboard.press("g");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  await expect(card).toHaveCount(0);

  const { atlas } = await onScreen(page);
  await pinNear(page, atlas);
  await page.keyboard.press("g");
  await expect(card.getByRole("button", { name: "Next photo" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Think like Atlas: photo 2 of 5")).toBeVisible();
});

test("today's Think like Atlas deals the day's five once, picks up after a reload, and shares squares", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);

  // The free game links to today's.
  await page.goto("./think-like-atlas");
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/think-like-atlas\/daily\/?$/, { timeout: 20_000 });
  await expect(page.getByText("Think like Atlas, today: photo 1 of 5")).toBeVisible();
  const first = (await page.locator("main[data-photo]").getAttribute("data-photo"))!;

  // Everyone on one day gets the same photos: a fresh player is dealt the same first one.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("main[data-photo]")).toHaveAttribute("data-photo", first);

  const score = page.getByTestId("think-score");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });

  // Photo 1 near Atlas's pin; once guessed, a reload can't take it back.
  let { atlas } = await onScreen(page);
  await pinNear(page, atlas);
  await page.keyboard.press("g");
  await expect(card).toBeVisible();
  const kept = (await score.textContent())!;
  await page.reload();
  await expect(page.getByText("Think like Atlas, today: photo 2 of 5")).toBeVisible();
  await expect(score).toHaveText(kept);
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);

  for (let i = 2; i <= 5; i++) {
    await expect(page.getByText(`Think like Atlas, today: photo ${i} of 5`)).toBeVisible();
    ({ atlas } = await onScreen(page));
    await pinNear(page, atlas);
    await page.keyboard.press("g");
    await expect(card).toBeVisible();
    await page.keyboard.press("Enter");
  }

  // The day's result, again after a reload: never dealt a second time.
  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(/^[\d,]+ points$/);
  const total = (await heading.textContent())!;
  await page.reload();
  await expect(heading).toHaveText(total);
  await expect(page.getByText(/on 5 of 5 photos\. The next game is dealt in \d+/)).toBeVisible();
  await expect(page.getByRole("application")).toHaveCount(0);
  await expect(page.getByTestId("think-row")).toHaveCount(5);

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
  expect(sent).toContain(
    `Whereabout · Think like Atlas · ${today}\n🧠 ${total.replace(" points", "")} of 25,000 · read Atlas on 5 of 5\n🟩🟩🟩🟩🟩\n`,
  );
  expect(sent).toMatch(/\/whereabout\/think-like-atlas\/daily\/?$/);
  expect(sent).not.toContain(first);

  // The free game's best is its own, and Today counts the day once it is one of its games.
  expect(await page.evaluate(() => localStorage.getItem("whereabout:think-like-atlas-best"))).toBe(
    null,
  );
  const since = TODAY_GAMES.find((g) => g.id === "think-like-atlas")!.since!;
  if (today >= since) {
    await page.goto("./today");
    const row = page.getByTestId("today-think-like-atlas");
    await expect(row).toHaveAttribute("data-status", "done");
    await expect(row).toContainText(`${total.replace(" points", "")} of 25,000`);
  }

  // The result fits a 320px phone.
  await page.goto("./think-like-atlas/daily");
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.getByRole("button", { name: "Share today's game" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test("a Think like Atlas challenge deals a friend the same five, with the sender's pin shown after theirs", async ({
  page,
}) => {
  test.setTimeout(240_000);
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
  const sent = () => page.evaluate(() => (window as unknown as { sent: string }).sent);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });

  // The sender pins each photo where the keyboard first drops the pin.
  await page.goto("./think-like-atlas");
  const game: string[] = [];
  for (let i = 1; i <= 5; i++) {
    await expect(page.getByText(`Think like Atlas: photo ${i} of 5`)).toBeVisible();
    await onScreen(page);
    game.push((await page.locator("main[data-photo]").getAttribute("data-photo"))!);
    await page.getByRole("application", { name: /Globe/ }).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("g");
    await card.getByRole("button", { name: /Next photo|See your score/ }).click();
  }
  const total = (await page.getByRole("heading", { level: 1 }).innerText()).replace(" points", "");
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(page.getByText(/^Challenge (sent|link copied)/)).toBeVisible();
  const message = await sent();
  expect(message.split("\n")[0]).toBe(
    `Whereabout · Think like Atlas: ${total} points reading where Atlas went wrong.`,
  );
  const link = message.split("\n").at(-1)!;
  expect(link).toMatch(
    new RegExp(`/whereabout/think-like-atlas/?\\?challenge=${game.join("\\.")}_\\d+(\\.\\d+){4}$`),
  );

  // The friend, with nothing kept, gets the same five and pins each near Atlas's guess.
  await page.evaluate(() => localStorage.clear());
  await page.goto(link);
  const theirs = page.getByTestId("think-challenge");
  await expect(theirs).toHaveText(/^A friend's challenge: [\d,]+ to beat$/);
  // Within a point a photo of the sender's own total.
  const toBeat = points((await theirs.textContent())!);
  expect(Math.abs(toBeat - points(total))).toBeLessThanOrEqual(5);
  for (let i = 0; i < 5; i++) {
    await expect(page.locator("main[data-photo]")).toHaveAttribute("data-photo", game[i]!);
    const { atlas } = await onScreen(page);
    await expect(page.getByTestId("think-friend")).toHaveCount(0);
    await pinNear(page, atlas);
    await page.keyboard.press("g");
    await expect(card.getByTestId("think-friend")).toHaveText(
      /^Friend: [\d,.]+ k?m from Atlas's pin, [\d,]+ points\.$/,
    );
    await page.keyboard.press("Enter");
  }
  await expect(page.getByTestId("think-challenge-line")).toHaveText(
    /^(You beat your friend's|Your friend's|A dead heat)/,
  );
  await expect(page.getByTestId("think-row").first()).toContainText("Friend: ");
  expect(
    await page.evaluate(() => localStorage.getItem("whereabout:think-like-atlas-best")),
  ).toBeNull();

  await page.getByRole("button", { name: "Send yours back" }).click();
  await expect(page.getByText(/^Challenge (sent|link copied)/)).toBeVisible();
  const reply = await sent();
  expect(reply.split("\n").at(-1)).toMatch(new RegExp(`\\?challenge=${game.join("\\.")}_`));

  // Head to head: both games as a 1080px picture, saved, with the reply link copied.
  await page.evaluate(() => ((window as unknown as { sent: string }).sent = ""));
  const picture = page.getByRole("button", { name: "Share head to head" });
  const [download] = await Promise.all([page.waitForEvent("download"), picture.click()]);
  expect(download.suggestedFilename()).toBe("whereabout-think-like-atlas-head-to-head.png");
  const png = readFileSync((await download.path())!);
  expect(png.subarray(1, 4).toString()).toBe("PNG");
  expect(await sent()).toBe(reply);

  // The end's buttons fit a 320px phone.
  await page.setViewportSize({ width: 320, height: 640 });
  for (const name of ["Send yours back", "Share head to head", "Play a fresh game"]) {
    const box = (await page.getByRole("button", { name }).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(321);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // A fresh game drops the link.
  await page.getByRole("button", { name: "Play a fresh game" }).click();
  await expect(page.getByText("Think like Atlas: photo 1 of 5")).toBeVisible();
  await expect(page.getByTestId("think-challenge")).toHaveCount(0);
  expect(new URL(page.url()).search).toBe("");
  expect(errors).toEqual([]);
});

test("a broken Think like Atlas challenge says so and deals a fresh game", async ({ page }) => {
  await page.goto("./think-like-atlas?challenge=wm001_1");
  await expect(page.getByText(/That challenge link was cut short/)).toBeVisible();
  await expect(page.getByTestId("think-challenge")).toHaveCount(0);
  await expect(page.getByText("Think like Atlas: photo 1 of 5")).toBeVisible();
});

test("each guess lands on Your map's How you read Atlas, by the photo's continent, and fits a 320px phone", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 320, height: 640 });

  // Nothing to show before a guess.
  await page.goto("./map");
  await expect(page.getByRole("heading", { name: "Your map", level: 1 })).toBeVisible();
  await expect(page.getByTestId("think-read")).toHaveCount(0);

  await page.goto("./think-like-atlas");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  const continents: Record<string, { photos: number; nearer: number }> = {};
  for (let i = 1; i <= 3; i++) {
    await expect(page.getByText(`Think like Atlas: photo ${i} of 5`)).toBeVisible();
    const id = (await page.locator("main[data-photo]").getAttribute("data-photo"))!;
    const { atlas } = await onScreen(page);
    await pinNear(page, atlas);
    await page.keyboard.press("g");
    await expect(card.getByTestId("think-verdict")).toHaveText(
      "Nearer Atlas's guess than the right answer",
    );
    const c = continentOf(CATALOG.get(id)!.country)!;
    continents[c] = {
      photos: (continents[c]?.photos ?? 0) + 1,
      nearer: (continents[c]?.nearer ?? 0) + 1,
    };
    await page.keyboard.press("Enter");
  }

  // Left mid-game: the three guesses are already counted.
  await page.goto("./map");
  const section = page.getByTestId("think-read");
  await expect(section).toBeVisible();
  await expect(page.getByTestId("think-read-line")).toContainText(
    /^Over 3 photos your pins landed [\d,]+ km from Atlas's on average; Atlas's were [\d,]+ km from the real places\. You read it nearer than the truth on 3\./,
  );
  await expect(page.getByTestId("think-read-line")).toContainText(
    "You read Atlas better than the right answer does.",
  );
  const cards = page.getByTestId("think-read-continent");
  await expect(cards).toHaveCount(Object.keys(continents).length);
  for (const [c, { photos, nearer }] of Object.entries(continents)) {
    const one = page.locator(`[data-testid="think-read-continent"][data-continent="${c}"]`);
    await expect(one).toHaveAttribute("data-photos", String(photos));
    await expect(one).toHaveAttribute("data-nearer", String(nearer));
  }
  await section.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await section.getByRole("link", { name: "Play Think like Atlas" }).click();
  await expect(page).toHaveURL(/\/think-like-atlas\/?$/);
  expect(errors).toEqual([]);
});

test("a whole game read near Atlas earns Model student, with every photo counted toward Inside job", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Think like Atlas", level: 2 })).toBeVisible();
  const student = page.getByTestId("stamp-think-model-student");
  await expect(student).toHaveAttribute("data-earned", "false");
  await expect(page.getByTestId("stamp-think-model-student-progress")).toHaveText(
    "0 of 20,000 points",
  );
  await expect(page.getByTestId("stamp-think-inside-job-progress")).toHaveText(
    "0 of 25 photos guessed",
  );

  await page
    .getByTestId("stamps-think-intro")
    .getByRole("link", { name: "Think like Atlas", exact: true })
    .click();
  await expect(page).toHaveURL(/\/think-like-atlas\/?$/);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  for (let n = 1; n <= 5; n++) {
    await expect(page.getByText(`Think like Atlas: photo ${n} of 5`)).toBeVisible();
    const { atlas } = await onScreen(page);
    await pinNear(page, atlas);
    await page.keyboard.press("g");
    await expect(card).toBeVisible();
    await page.keyboard.press("Enter");
  }
  const total = points((await page.getByRole("heading", { level: 1 }).textContent())!);
  expect(total).toBeGreaterThanOrEqual(20000);

  await page.goto("./stamps");
  await expect(student).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamps-standing")).toContainText("since you last looked");
  await expect(page.getByTestId("stamp-think-inside-job-progress")).toHaveText(
    "5 of 25 photos guessed",
  );
  await expect(page.getByTestId("stamp-think-inside-job")).toContainText(
    /So far: your pins [\d,]+ km from Atlas's on average, Atlas's [\d,]+ km from the truth/,
  );

  await page.setViewportSize({ width: 320, height: 700 });
  await student.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page
    .getByTestId("stamps-think-intro")
    .getByRole("link", { name: /how you read Atlas on Your map/ })
    .click();
  await expect(page).toHaveURL(/\/map\/?$/);
  await expect(page.getByTestId("think-read")).toBeVisible();
  expect(errors).toEqual([]);
});
