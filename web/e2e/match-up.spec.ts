import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { continentOf } from "../src/lib/continents";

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
