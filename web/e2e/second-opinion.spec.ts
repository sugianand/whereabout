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
