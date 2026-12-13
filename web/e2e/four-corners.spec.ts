import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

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
