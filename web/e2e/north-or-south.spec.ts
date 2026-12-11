import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { hemisphereOf, type Hemisphere } from "../src/lib/game/hemisphere";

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

/** The side of the equator of the photo on screen, read from the catalog's own latitude. */
async function sideOnScreen(page: Page): Promise<Hemisphere> {
  await expect(page.getByTestId("hemi-north")).toBeEnabled();
  const photo = page.getByTestId("hemi-photo");
  await expect(photo).toHaveAttribute("data-photo", /.+/);
  return hemisphereOf(LAT.get((await photo.getAttribute("data-photo"))!)!);
}

const other = (s: Hemisphere): Hemisphere => (s === "north" ? "south" : "north");

test("North or south? opens from the Games menu, plays a run to the first miss against Atlas, and keeps the best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./equator");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /North or south\?/ }).click();
  await expect(page.getByText("North or south? Which side of the equator")).toBeVisible();
  const { width, height } = page.viewportSize()!;
  // Both sides sit on screen, under a photo big enough to read.
  for (const side of ["north", "south"] as const) {
    const button = page.getByTestId(`hemi-${side}`);
    await expect(button).toBeEnabled();
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  }
  expect((await page.getByTestId("hemi-photo").boundingBox())!.height).toBeGreaterThan(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  // Three right calls (the second by key), then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 4; n++) {
    const truth = await sideOnScreen(page);
    const pick = n < 3 ? truth : other(truth);
    if (n === 1) await page.keyboard.press(pick === "north" ? "1" : "2");
    else await page.getByTestId(`hemi-${pick}`).click();
    await expect(card.getByRole("heading")).toHaveText(n < 3 ? "Right" : "Wrong");
    await expect(card).toContainText(/\d+\.\d° [NS]: (north|south) of the equator\./);
    await expect(card).toContainText(/Atlas never pinned|Atlas called (north|south)/);
    // The strip from pole to pole marks the photo's latitude, inside the card.
    const mark = (await card.getByTestId("hemi-strip-photo").boundingBox())!;
    expect(mark.x).toBeGreaterThanOrEqual(0);
    expect(mark.x + mark.width).toBeLessThanOrEqual(width + 1);
    // The answer card fits the screen, with its button in reach.
    const box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    if (n < 3) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await expect(card).toContainText("Run over: 3 in a row. That's your new best!");
  await expect(card.getByRole("button", { name: "Start a new run" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card).toBeHidden();
  await expect(page.getByText("Streak").locator("xpath=following-sibling::dd")).toHaveText("0");

  // The best is kept, and the Games menu shows it beside the game's name.
  await page.reload();
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("3");
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByTestId("best-north-or-south")).toHaveText("Best: 3 in a row");
  expect(errors).toEqual([]);
});
