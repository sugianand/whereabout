import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; country: string }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const COUNTRY = new Map(CATALOG.map((p) => [p.id, p.country.toUpperCase()]));
const ROUNDS = 8;

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** Which photo (1 to 4) on screen was taken in the country named, from the catalog. */
async function answerOnScreen(page: Page): Promise<number> {
  const target = await page.getByTestId("find-target").getAttribute("data-country");
  const ids = await Promise.all(
    [1, 2, 3, 4].map((n) => page.getByTestId(`find-photo-${n}`).getAttribute("data-photo")),
  );
  const where = ids.map((id) => COUNTRY.get(id!));
  expect(where.filter((c) => c === target)).toHaveLength(1);
  expect(new Set(where).size).toBe(4);
  return where.indexOf(target!) + 1;
}

/** Everything in `locator` sits inside the viewport. */
async function expectOnScreen(page: Page, locator: Locator) {
  const { width, height } = page.viewportSize()!;
  const box = (await locator.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
}

test("Find the country opens from the Games menu and plays eight rounds to a best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./further-north");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /Find the country/ }).click();
  await expect(page).toHaveURL(/\/find-country\/?$/);
  await expect(page.getByText(`Find the country: round 1 of ${ROUNDS}`)).toBeVisible();
  await expect(page.getByTestId("find-target")).toHaveText(/^Which photo was taken in .+\?$/);

  for (const n of [1, 2, 3, 4]) {
    const photo = page.getByTestId(`find-photo-${n}`);
    const box = (await photo.boundingBox())!;
    expect(box.height).toBeGreaterThan(80);
    await expectOnScreen(page, photo);
  }

  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  let right = 0;
  for (let i = 0; i < ROUNDS; i++) {
    await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    const answer = await answerOnScreen(page);
    // Every other round is tapped wrong on purpose; the rest by the number keys.
    const wrong = i % 2 === 1;
    if (wrong) {
      await page.getByRole("button", { name: `Photo ${answer === 1 ? 2 : 1}` }).click();
    } else {
      await page.keyboard.press(String(answer));
      right++;
    }
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Not that one" : "Found it");
    await expectOnScreen(page, card);
    await expect(page.getByTestId("find-atlas")).toContainText("Atlas");
    await expect(page.getByTestId(`find-photo-${answer}`)).toHaveAttribute("data-answer", "true");
    await page.keyboard.press("Enter");
  }

  await expect(
    page.getByRole("heading", { name: `${right} of ${ROUNDS} rounds found` }),
  ).toBeVisible();
  await expect(page.getByTestId("find-best")).toHaveText("That's your new best!");
  expect(await page.evaluate(() => localStorage.getItem("whereabout:find-country-best"))).toBe(
    String(right),
  );

  // The Games menu shows the best on Find the country's card.
  await page.getByRole("button", { name: "Play again" }).click();
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByText(`Best: ${right} of ${ROUNDS} found`)).toBeVisible();
  expect(errors).toEqual([]);
});

test("on a 320px phone the country, all four photos and the answer fit without scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./find-country");
  await expect(page.getByRole("button", { name: "Photo 4" })).toBeEnabled();
  await expectOnScreen(page, page.getByTestId("find-target"));
  for (const n of [1, 2, 3, 4]) await expectOnScreen(page, page.getByTestId(`find-photo-${n}`));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Photo 3" }).click();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  await expectOnScreen(page, card);
  await expectOnScreen(page, card.getByRole("button", { name: "Next round" }));
});
