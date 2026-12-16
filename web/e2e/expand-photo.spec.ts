import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

test("Full photo keeps clear of the guess button, and of the zoom hint", async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  await page.goto("./?daily");
  const full = page.getByRole("button", { name: "Full photo" });
  await expect(full).toBeVisible();
  const others = [
    page.getByRole("button", { name: "Place your pin on the globe" }),
    page.getByText("Tap to zoom", { exact: true }),
  ];
  const phone = page.viewportSize()!.width < 768;
  for (const size of phone
    ? [page.viewportSize()!, { width: 844, height: 390 }]
    : [
        { width: 1280, height: 720 },
        { width: 1920, height: 1080 },
        { width: 768, height: 1024 },
      ]) {
    await page.setViewportSize(size);
    for (const other of others) {
      await expect(async () => {
        const a = (await full.boundingBox())!;
        const b = (await other.boundingBox())!;
        const apart =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        expect(apart, `at ${size.width}×${size.height}`).toBe(true);
      }).toPass({ timeout: 5_000 });
    }
  }
  // There and back from the same spot.
  await full.click();
  await page.getByRole("button", { name: "Back to the globe" }).click();
  await expect(page.locator(".wb-globe-frame")).toBeVisible();
});
