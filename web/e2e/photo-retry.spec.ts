import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

// A photo that doesn't arrive: what the player can read and do about it. Wikimedia is played by a
// switch here, down until the test brings it back with a local stand-in.
const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

async function photosDown(page: Page) {
  let up = false;
  await page.route(/wikimedia\.org/, (route) =>
    up ? route.fulfill({ body: PHOTO, contentType: "image/png" }) : route.abort(),
  );
  return () => {
    up = true;
  };
}

/** Nothing lies over any corner or the middle of it. */
async function expectClear(target: Locator) {
  await expect
    .poll(() =>
      target.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const xs = [r.left + 8, r.x + r.width / 2, r.right - 8];
        const ys = [r.top + 4, r.y + r.height / 2, r.bottom - 4];
        return xs.every((x) =>
          ys.every((y) => {
            const hit = document.elementFromPoint(x, y);
            return hit !== null && (el.contains(hit) || hit.contains(el));
          }),
        );
      }),
    )
    .toBe(true);
}

test("a photo that didn't load says so in the clear, and loads on Try again", async ({ page }) => {
  const bringBack = await photosDown(page);
  await page.goto("./");
  const notice = page.getByRole("alert").filter({ hasText: "This photo didn't load" });
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(notice).toBeVisible();
  // A first visit's welcome card would sit on top of it.
  await expect(page.locator(".wb-intro")).toBeHidden();

  const sizes =
    page.viewportSize()!.width < 768
      ? [
          { width: 412, height: 839 },
          { width: 320, height: 568 },
          { width: 740, height: 360 },
          { width: 568, height: 320 },
          { width: 844, height: 390 },
        ]
      : [
          { width: 1280, height: 720 },
          { width: 768, height: 1024 },
        ];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expectClear(notice);
    await expectClear(retry);
    // On a wide screen the globe grows under the cursor, and stays so once it holds a pin.
    if (size.width >= 768) {
      await page.locator(".wb-globe-panel").hover();
      await page.waitForTimeout(500);
      await expectClear(notice);
      await expectClear(retry);
      await page.mouse.move(2, 2);
    }
  }
  await page.setViewportSize(sizes[0]!);

  const round = await page.getByText("Round 1 of 5", { exact: true }).count();
  expect(round).toBe(1);
  bringBack();
  await retry.click();
  await expect(page.locator('[data-photo-placeholder="covered"]')).toBeAttached();
  await expect(notice).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeFocused();
});

test("a quick game's photo comes back with the connection", async ({ page }) => {
  const bringBack = await photosDown(page);
  await page.goto("./bullseye");
  await expectClear(page.getByRole("button", { name: "Try again" }));
  bringBack();
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator('[data-photo-placeholder="covered"]')).toBeAttached();
  await expect(page.getByRole("alert").filter({ hasText: "didn't load" })).toHaveCount(0);
});
