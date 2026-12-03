import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
type Spot = { lng: number; lat: number };
const CATALOG = new Map(
  (
    JSON.parse(readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8")) as ({
      id: string;
    } & Spot)[]
  ).map((p) => [p.id, { lng: p.lng, lat: p.lat }]),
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
const card = (page: Page) =>
  page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });

test("Second opinion shows Atlas's pin first, then scores a kept pin as Atlas's and a moved one as yours", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./");
  await page.getByRole("button", { name: "Games" }).click();
  await page
    .getByRole("dialog", { name: "Ways to play" })
    .getByRole("link", { name: /^Second opinion/ })
    .click();
  await expect(page).toHaveURL(/\/second-opinion\/?$/, { timeout: 20_000 });

  const answer = card(page);
  let you = 0;
  let atlasTotal = 0;
  for (let n = 0; n < 5; n++) {
    await expect(page.getByText(`Second opinion: photo ${n + 1} of 5`)).toBeVisible();
    const { truth } = await onScreen(page);
    // Atlas's pin stands on the globe before any guess, with its pick named above.
    await expect(page.locator(".globe-pin--atlas")).toHaveCount(1);
    await expect(page.getByTestId("second-pick")).toHaveText(/^Atlas (picked|was|pinned) /);
    await expect(page.getByRole("button", { name: "Or drop your own pin" })).toBeDisabled();

    if (n < 3) {
      // The first three on the real place, within half a degree.
      await pinNear(page, truth);
      await page.getByRole("button", { name: "Guess with your pin" }).click();
      await expect(answer.getByTestId("second-atlas")).toContainText("Atlas's pin was");
      await expect(answer.getByTestId("second-verdict")).toHaveText(
        /^(Your pin was [\d.,]+ km nearer than Atlas's|Atlas's pin was [\d.,]+ km nearer than yours|As near as Atlas's pin)$/,
      );
    } else {
      await page.getByRole("button", { name: "Keep Atlas's pin" }).click();
      await expect(answer.getByTestId("second-verdict")).toHaveText("You kept Atlas's pin");
    }
    const scored = points((await answer.getByRole("heading", { level: 2 }).textContent())!);
    if (n < 3) expect(scored).toBeGreaterThan(4500);
    const atlasNow = points((await page.getByTestId("second-atlas-score").textContent())!);
    // A kept pin scores exactly what Atlas's does.
    if (n >= 3) expect(scored).toBe(atlasNow - atlasTotal);
    you += scored;
    atlasTotal = atlasNow;
    await expect(page.getByTestId("second-score")).toHaveText(you.toLocaleString("en-US"));
    // At the answer Atlas's pin is the reveal's, drawn once.
    await expect(page.locator(".globe-pin--atlas")).toHaveCount(1);
    await answer.getByRole("button", { name: n < 4 ? "Next photo" : "See your score" }).click();
  }

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `${you.toLocaleString("en-US")} points`,
  );
  await expect(page.getByText("That's your new best!")).toBeVisible();
  await expect(page.getByTestId("second-final")).toContainText(
    `Atlas's pins scored ${atlasTotal.toLocaleString("en-US")}.`,
  );
  await expect(page.getByTestId("second-moved")).toContainText("You moved 3 of 5 pins:");
  await expect(page.getByTestId("second-row")).toHaveCount(5);

  // The best shows in the Games menu.
  await page.getByRole("button", { name: "Play again" }).click();
  await expect(page.getByText("Second opinion: photo 1 of 5")).toBeVisible();
  await page.getByRole("button", { name: "Games" }).click();
  await expect(
    page
      .getByRole("dialog", { name: "Ways to play" })
      .getByText(`Best: ${you.toLocaleString("en-US")} of 25,000 points`),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("a 320px phone fits Second opinion's two buttons and its answer without scrolling sideways", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("./second-opinion");
  const { truth } = await onScreen(page);
  await pinNear(page, truth);
  for (const name of ["Guess with your pin", "Keep Atlas's pin"]) {
    const button = page.getByRole("button", { name });
    await expect(button).toBeVisible();
    const box = (await button.boundingBox())!;
    expect(box.x, name).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, name).toBeLessThanOrEqual(321);
  }
  await page.getByRole("button", { name: "Guess with your pin" }).click();
  await expect(card(page).getByTestId("second-atlas")).toBeVisible();
  const next = card(page).getByRole("button", { name: "Next photo" });
  await expect(next).toBeVisible();
  const nextBox = (await next.boundingBox())!;
  expect(nextBox.x + nextBox.width).toBeLessThanOrEqual(321);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("? lists Second opinion's controls, K keeps Atlas's pin and Enter moves on", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the keys are checked on the desktop project");
  await page.goto("./second-opinion");
  await onScreen(page);
  await page.keyboard.press("?");
  const sheet = page.getByRole("dialog", { name: "Controls for Second opinion" });
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText("Keep Atlas's pin as your guess");
  // K pressed in the sheet doesn't keep the pin behind it.
  await page.keyboard.press("k");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(card(page)).toHaveCount(0);

  await page.keyboard.press("k");
  await expect(card(page).getByTestId("second-verdict")).toHaveText("You kept Atlas's pin");
  await expect(card(page).getByRole("button", { name: "Next photo" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Second opinion: photo 2 of 5")).toBeVisible();
});

test("today's Second opinion deals the day's five once, picks up after a reload, and shares squares", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const keep = async (i: number) => {
    await expect(page.getByText(`Second opinion, today: photo ${i} of 5`)).toBeVisible();
    await onScreen(page);
    await page.getByRole("button", { name: "Keep Atlas's pin" }).click();
    await expect(card(page).getByTestId("second-verdict")).toHaveText("You kept Atlas's pin");
    return points(await card(page).getByRole("heading", { level: 2 }).innerText());
  };

  // The free game links to today's.
  await page.goto("./second-opinion");
  await onScreen(page);
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/second-opinion\/daily\/?$/, { timeout: 20_000 });
  await onScreen(page);
  const first = await page.locator("main[data-photo]").getAttribute("data-photo");

  // Everyone on one day gets the same photos: a fresh player is dealt the same first one.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await onScreen(page);
  expect(await page.locator("main[data-photo]").getAttribute("data-photo")).toBe(first);

  // Photo 1 kept; once it ends, a reload can't take it back.
  let total = await keep(1);
  await page.reload();
  await expect(page.getByText("Second opinion, today: photo 2 of 5")).toBeVisible();
  await expect(page.getByTestId("second-score")).toHaveText(total.toLocaleString("en-US"));
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);

  for (let i = 2; i <= 5; i++) {
    total += await keep(i);
    await card(page)
      .getByRole("button", { name: i === 5 ? "See your score" : "Next photo" })
      .click();
  }

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(/ points$/);
  const shown = await heading.innerText();
  await page.reload();
  await expect(heading).toHaveText(shown);
  await expect(
    page.getByText(/You kept all 5 of Atlas's pins\. The next game is dealt in/),
  ).toBeVisible();
  await expect(page.getByTestId("second-row")).toHaveCount(5);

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
      `^Whereabout · Second opinion · ${today}\\n🤝 [\\d,]+ of 25,000 · Atlas [\\d,]+\\nMoved 0 of 5, 0 nearer\\n🟦🟦🟦🟦🟦\\n`,
    ),
  );
  // Kept pins score exactly Atlas's, so both totals match.
  const [, you, atlas] = sent.match(/🤝 ([\d,]+) of 25,000 · Atlas ([\d,]+)/)!;
  expect(you).toBe(atlas);
  expect(sent).toMatch(/\/whereabout\/second-opinion\/daily\/?$/);
  expect(await page.evaluate(() => localStorage.getItem("whereabout:second-opinion-best"))).toBe(
    null,
  );

  // The result fits a 320px phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole("button", { name: "Share today's game" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test("a challenge link deals a friend the same photos, with the sender's pin after theirs", async ({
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

  // The sender moves the first pin onto the real place and keeps Atlas's other four.
  await page.goto("./second-opinion");
  const dealt: string[] = [];
  for (let n = 0; n < 5; n++) {
    await expect(page.getByText(`Second opinion: photo ${n + 1} of 5`)).toBeVisible();
    const { truth } = await onScreen(page);
    dealt.push((await page.locator("main[data-photo]").getAttribute("data-photo"))!);
    if (n === 0) {
      await pinNear(page, truth);
      await page.getByRole("button", { name: "Guess with your pin" }).click();
    } else {
      await page.getByRole("button", { name: "Keep Atlas's pin" }).click();
    }
    await card(page)
      .getByRole("button", { name: n < 4 ? "Next photo" : "See your score" })
      .click();
  }
  const sent = points((await page.getByRole("heading", { level: 1 }).textContent())!);
  await useClipboard(page);
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(page.getByText(/^Challenge link copied/)).toBeVisible();
  const link = (await sentText(page)).split("\n").at(-1)!;
  expect(link).toMatch(
    new RegExp(`/whereabout/second-opinion/?\\?challenge=${dealt.join("\\.")}_\\d+(\\.k\\d+){4}$`),
  );

  // The friend, in a browser of their own, gets the same five and keeps every one of Atlas's pins.
  const friend = await browser.newPage({ viewport: page.viewportSize()!, locale: "de-DE" });
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  await friend.goto(link);
  // Tenths of a kilometre in the link keep the friend's figure within a point a photo.
  const toBeat = points(
    (await friend.getByTestId("second-challenge").textContent())!.replace(/ to beat$/, ""),
  );
  expect(Math.abs(toBeat - sent)).toBeLessThanOrEqual(5);
  for (let n = 0; n < 5; n++) {
    await expect(friend.locator("main")).toHaveAttribute("data-photo", dealt[n]!);
    await expect(friend.getByTestId("second-friend")).toHaveCount(0);
    await friend.getByRole("button", { name: "Keep Atlas's pin" }).click();
    await expect(card(friend).getByTestId("second-friend")).toHaveText(
      n === 0
        ? /^Friend: moved it [\d.,]+ k?m away, [\d,]+ points, ([\d.,]+ k?m (nearer|further) than|as near as) Atlas's\.$/
        : /^Friend: kept Atlas's pin, [\d.,]+ k?m away, [\d,]+ points\.$/,
    );
    await card(friend)
      .getByRole("button", { name: n < 4 ? "Next photo" : "See your score" })
      .click();
  }
  await expect(friend.getByTestId("second-challenge-line")).toHaveText(
    /^(You beat your friend's|Your friend's [\d,]+ wins|A dead heat)/,
  );
  await expect(friend.getByRole("button", { name: "Share head to head" })).toBeVisible();
  await useClipboard(friend);
  await friend.getByRole("button", { name: "Send yours back" }).click();
  const back = await sentText(friend);
  expect(back.split("\n")[0]).toMatch(/, moving 0 of Atlas's 5 pins\.$/);
  expect(back).toMatch(/_k\d+(\.k\d+){4}$/);
  expect(
    await friend.evaluate(() => localStorage.getItem("whereabout:second-opinion-best")),
  ).toBeNull();

  await friend.setViewportSize({ width: 320, height: 640 });
  expect(await friend.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    320,
  );
  await friend.close();
  expect(errors).toEqual([]);
});

test("each photo counts on Your map's When to overrule, beside keeping every pin", async ({
  page,
}) => {
  await page.goto("./second-opinion");
  const answer = card(page);
  // Photo 1: a pin moved onto the real place; photo 2: Atlas's pin kept.
  const { truth } = await onScreen(page);
  await pinNear(page, truth);
  await page.getByRole("button", { name: "Guess with your pin" }).click();
  const first = points((await answer.getByRole("heading", { level: 2 }).textContent())!);
  await answer.getByRole("button", { name: "Next photo" }).click();
  await expect(page.getByText("Second opinion: photo 2 of 5")).toBeVisible();
  await page.getByRole("button", { name: "Keep Atlas's pin" }).click();
  await expect(answer.getByTestId("second-verdict")).toHaveText("You kept Atlas's pin");
  const second = points((await answer.getByRole("heading", { level: 2 }).textContent())!);
  const keep = points((await page.getByTestId("second-atlas-score").textContent())!);
  const fmt = (n: number) => n.toLocaleString("en-US");

  await page.goto("./map");
  const section = page.getByTestId("overrule");
  await expect(section.getByRole("heading", { name: "When to overrule" })).toBeVisible();
  await expect(page.getByTestId("overrule-line")).toContainText(
    `Over 2 photos you moved Atlas's pin once and scored ${fmt(first + second)} points; keeping every one of its pins would have scored ${fmt(keep)}.`,
  );
  // Both photos sit in a band of Atlas's sureness and on a continent, the moved one counted once.
  const sum = async (testId: string, attr: string) =>
    (
      await page
        .getByTestId(testId)
        .evaluateAll((els, a) => els.map((e) => e.getAttribute(a)), attr)
    )
      .map(Number)
      .reduce((a, b) => a + b, 0);
  expect(await sum("overrule-band", "data-photos")).toBe(2);
  expect(await sum("overrule-band", "data-moved")).toBe(1);
  expect(await sum("overrule-continent", "data-photos")).toBe(2);
  // A reload counts nothing again.
  await page.reload();
  await expect(page.getByTestId("overrule-line")).toContainText("Over 2 photos");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("a game whose moved pins all land nearer counts toward Good call, every photo toward Overruled", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Second opinion", level: 2 })).toBeVisible();
  await expect(page.getByTestId("stamp-second-good-call")).toHaveAttribute("data-earned", "false");
  await expect(page.getByTestId("stamp-second-good-call-progress")).toHaveText(
    "0 of 3 pins moved nearer",
  );
  await expect(page.getByTestId("stamp-second-overruled-progress")).toHaveText(
    "0 of 25 photos played",
  );

  await page
    .getByTestId("stamps-second-intro")
    .getByRole("link", { name: "Second opinion", exact: true })
    .click();
  await expect(page).toHaveURL(/\/second-opinion\/?$/);
  const answer = card(page);
  // Move a pin onto the real place wherever Atlas missed by enough for it to land nearer; keep
  // Atlas's pin where it was close already. Every moved pin then lands nearer.
  const km = (a: Spot, b: Spot) => {
    const r = Math.PI / 180;
    const h =
      Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
      Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(h));
  };
  let moved = 0;
  for (let i = 0; i < 5; i++) {
    await expect(page.getByText(`Second opinion: photo ${i + 1} of 5`)).toBeVisible();
    const { truth, atlas } = await onScreen(page);
    if (km(atlas, truth) > 300) {
      await pinNear(page, truth);
      await page.getByRole("button", { name: "Guess with your pin" }).click();
      await expect(answer.getByTestId("second-verdict")).toHaveText(/nearer than Atlas's$/);
      moved++;
    } else {
      await page.getByRole("button", { name: "Keep Atlas's pin" }).click();
      await expect(answer.getByTestId("second-verdict")).toHaveText("You kept Atlas's pin");
    }
    await answer.getByRole("button", { name: i === 4 ? "See your score" : "Next photo" }).click();
  }
  await expect(page.getByTestId("second-row")).toHaveCount(5);

  await page.goto("./stamps");
  if (moved >= 3) {
    await expect(page.getByTestId("stamp-second-good-call")).toHaveAttribute("data-earned", "true");
  } else {
    await expect(page.getByTestId("stamp-second-good-call-progress")).toHaveText(
      `${moved} of 3 ${moved === 1 ? "pin" : "pins"} moved nearer`,
    );
  }
  await expect(page.getByTestId("stamp-second-overruled-progress")).toHaveText(
    "5 of 25 photos played",
  );
  await expect(page.getByTestId("stamp-second-overruled")).toContainText(
    /So far: you [\d,]+ points, Atlas [\d,]+/,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  expect(errors).toEqual([]);
});
