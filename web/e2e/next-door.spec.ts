import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; lat: number; lng: number }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const PLACE = new Map(CATALOG.map((p) => [p.id, p]));
const ROUNDS = 8;

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** Great-circle distance in km, as the game measures it. */
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Which photo (1 to 3) on screen was taken nearest the first, from the catalog. */
async function answerOnScreen(page: Page): Promise<number> {
  const anchor = PLACE.get(
    (await page.getByTestId("next-door-anchor").getAttribute("data-photo"))!,
  )!;
  const ids = await Promise.all(
    [1, 2, 3].map((n) => page.getByTestId(`next-door-photo-${n}`).getAttribute("data-photo")),
  );
  const away = ids.map((id) => km(anchor, PLACE.get(id!)!));
  const sorted = [...away].sort((a, b) => a - b);
  // The nearest is clearly nearest: half as far again, and 300 km closer.
  expect(sorted[1]).toBeGreaterThanOrEqual(sorted[0] * 1.5);
  expect(sorted[1] - sorted[0]).toBeGreaterThanOrEqual(300);
  return away.indexOf(sorted[0]) + 1;
}

/** Everything in `locator` sits inside the viewport. */
async function expectOnScreen(page: Page, locator: Locator) {
  const { width, height } = page.viewportSize()!;
  const box = (await locator.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
}

test("Next door opens from the Games menu and plays eight rounds to a best", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./further-north");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /Next door/ }).click();
  await expect(page).toHaveURL(/\/next-door\/?$/);
  await expect(page.getByText(`Next door: round 1 of ${ROUNDS}`)).toBeVisible();
  await expect(page.getByTestId("next-door-ask")).toHaveText(
    "Which photo was taken nearest to this one?",
  );

  for (const photo of [
    page.getByTestId("next-door-anchor"),
    ...[1, 2, 3].map((n) => page.getByTestId(`next-door-photo-${n}`)),
  ]) {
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
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Further off" : "Next door");
    await expectOnScreen(page, card);
    await expect(page.getByTestId("next-door-truth")).toContainText(`Photo ${answer} was taken`);
    await expect(page.getByTestId("next-door-atlas")).toContainText("Atlas");
    await expect(page.getByTestId(`next-door-photo-${answer}`)).toHaveAttribute(
      "data-answer",
      "true",
    );
    await expect(page.getByTestId("next-door-away")).toHaveCount(3);
    await page.keyboard.press("Enter");
  }

  await expect(
    page.getByRole("heading", { name: `${right} of ${ROUNDS} rounds right` }),
  ).toBeVisible();
  await expect(page.getByTestId("next-door-best")).toHaveText("That's your new best!");
  expect(await page.evaluate(() => localStorage.getItem("whereabout:next-door-best"))).toBe(
    String(right),
  );

  // The Games menu shows the best on Next door's card.
  await page.getByRole("button", { name: "Play again" }).click();
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByText(`Best: ${right} of ${ROUNDS} right`)).toBeVisible();
  expect(errors).toEqual([]);
});

test("on a 320px phone the photo, all three to pick from and the answer fit without scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./next-door");
  await expect(page.getByRole("button", { name: "Photo 3" })).toBeEnabled();
  await expectOnScreen(page, page.getByTestId("next-door-ask"));
  await expectOnScreen(page, page.getByTestId("next-door-anchor"));
  for (const n of [1, 2, 3]) await expectOnScreen(page, page.getByTestId(`next-door-photo-${n}`));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Photo 2" }).click();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  await expectOnScreen(page, card);
  await expectOnScreen(page, card.getByRole("button", { name: "Next round" }));
});
