import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Locator } from "@playwright/test";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

type Box = { x: number; y: number; width: number; height: number };
const meet = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("a first visit's welcome is read in the clear: no button or globe lies over it", async ({
  page,
}) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  const phone = page.viewportSize()!.width < 768;
  const card = page.locator(".wb-intro-card");
  const others: Locator[] = [
    page.locator(".wb-header").getByRole("button"),
    page.locator(".wb-header").getByRole("link"),
    page.locator(".wb-expand-photo"),
    page.locator(".wb-globe-frame"),
  ];
  for (const size of phone
    ? [
        { width: 412, height: 839 },
        { width: 375, height: 667 },
        { width: 360, height: 640 },
        { width: 320, height: 568 },
        { width: 320, height: 480 },
        { width: 568, height: 320 },
        { width: 740, height: 360 },
      ]
    : [
        { width: 1280, height: 720 },
        { width: 1024, height: 768 },
        { width: 844, height: 390 },
        { width: 768, height: 1024 },
      ]) {
    await page.setViewportSize(size);
    if (page.url() === "about:blank") await page.goto("./");
    const at = `at ${size.width}×${size.height}`;
    await expect(card.getByText("Guess where this was taken.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Full photo" })).toBeVisible();
    await expect(async () => {
      const box = (await card.boundingBox())!;
      const photo = (await page.locator(".wb-photo").boundingBox())!;
      expect(box.y, `on the photo ${at}`).toBeGreaterThanOrEqual(photo.y);
      expect(box.y + box.height, `on the photo ${at}`).toBeLessThanOrEqual(photo.y + photo.height);
      for (const other of others) {
        for (const one of await other.all()) {
          const b = await one.boundingBox();
          if (b) expect(meet(box, b), `${await one.innerText()} ${at}`).toBe(false);
        }
      }
    }).toPass({ timeout: 10_000 });
  }

  // On the small phones the link to Atlas's own page made room for it, and is back on a tap.
  await page.setViewportSize(phone ? { width: 320, height: 568 } : { width: 1280, height: 720 });
  const atlas = page.getByRole("link", { name: /Try Atlas on your photo/ });
  await expect(atlas).toBeVisible({ visible: !phone });
  await page.getByRole("button", { name: "Zoom in on the photo" }).click();
  await expect(card).toHaveCount(0);
  await expect(atlas).toBeVisible();
});
