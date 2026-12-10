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
