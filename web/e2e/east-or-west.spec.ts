import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { meridianSideOf, type MeridianSide } from "../src/lib/game/eastWest";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; lng: number }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const LNG = new Map(CATALOG.map((p) => [p.id, p.lng]));

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** The side of Greenwich of the photo on screen, read from the catalog's own longitude. */
async function sideOnScreen(page: Page): Promise<MeridianSide> {
  await expect(page.getByTestId("ew-west")).toBeEnabled();
  const photo = page.getByTestId("ew-photo");
  await expect(photo).toHaveAttribute("data-photo", /.+/);
  return meridianSideOf(LNG.get((await photo.getAttribute("data-photo"))!)!);
}

const other = (s: MeridianSide): MeridianSide => (s === "west" ? "east" : "west");

test("East or west? opens from the Games menu, plays a run to the first miss against Atlas, and keeps the best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./north-or-south");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /East or west\?/ }).click();
  await expect(page.getByText("East or west? Which side of Greenwich")).toBeVisible();
  const { width, height } = page.viewportSize()!;
  // Both sides sit on screen, west on the left as on a map, under a photo big enough to read.
  const boxes = [];
  for (const side of ["west", "east"] as const) {
    const button = page.getByTestId(`ew-${side}`);
    await expect(button).toBeEnabled();
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    boxes.push(box);
  }
  expect(boxes[0].x).toBeLessThan(boxes[1].x);
  expect((await page.getByTestId("ew-photo").boundingBox())!.height).toBeGreaterThan(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  // Three right calls (the second by key), then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 4; n++) {
    const truth = await sideOnScreen(page);
    const pick = n < 3 ? truth : other(truth);
    if (n === 1) await page.keyboard.press(pick === "west" ? "1" : "2");
    else await page.getByTestId(`ew-${pick}`).click();
    await expect(card.getByRole("heading")).toHaveText(n < 3 ? "Right" : "Wrong");
    await expect(card).toContainText(/\d+° [EW]: (east|west) of Greenwich\./);
    await expect(card).toContainText(/Atlas never pinned|Atlas called (east|west)/);
    // The strip from the 180th meridian round to the 180th marks the photo, inside the card.
    const mark = (await card.getByTestId("ew-strip-photo").boundingBox())!;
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
  await expect(page.getByTestId("best-east-or-west")).toHaveText("Best: 3 in a row");
  expect(errors).toEqual([]);
});
