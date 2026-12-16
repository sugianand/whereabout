import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

// The globe's round buttons share its frame with "Bigger globe", which short frames put over them.
const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

const STAGES = [
  "?daily",
  "bullseye",
  "survival",
  "streak",
  "hot-cold",
  "think-like-atlas",
  "second-opinion",
];

const GLOBE_BUTTONS = ["Zoom in on the globe", "Zoom out of the globe", "Recenter the globe"];

for (const size of [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
  { width: 568, height: 320 },
  { width: 1280, height: 720 },
]) {
  test(`at ${size.width}×${size.height} the globe's buttons keep clear of each other and its frame`, async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.route(/wikimedia\.org/, (route) =>
      route.fulfill({ body: PHOTO, contentType: "image/png" }),
    );
    await page.setViewportSize(size);
    for (const path of STAGES) {
      await page.goto(`./${path}`);
      await expect(page.locator(".globe[data-ready]"), path).toBeVisible({ timeout: 20_000 });
      const frame = (await page.locator(".wb-globe-frame").boundingBox())!;
      const boxes = [];
      // Only the main game has a bigger globe to open.
      for (const name of path === "?daily" ? [...GLOBE_BUTTONS, "Bigger globe"] : GLOBE_BUTTONS) {
        const button = page.getByRole("button", { name });
        await expect(button, path).toBeVisible();
        const b = (await button.boundingBox())!;
        boxes.push({ name, x: b.x, y: b.y, right: b.x + b.width, bottom: b.y + b.height });
      }
for (const [i, a] of boxes.entries()) {
        const what = `${path}: ${a.name}`;
        expect(a.y, what).toBeGreaterThanOrEqual(frame.y);
        expect(a.bottom, what).toBeLessThanOrEqual(frame.y + frame.height);
        // Small enough to fit, still big enough to tap.
        expect(a.bottom - a.y, what).toBeGreaterThanOrEqual(28);
        for (const b of boxes.slice(i + 1)) {
          const apart =
            a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y;
          expect(apart, `${what} and ${b.name} overlap`).toBe(true);
        }
      }
    }
  });
}

for (const path of ["?daily", "bullseye"]) {
  test(`on a 320px phone the map's credits wait behind their ⓘ, off the globe (${path})`, async ({
    page,
  }) => {
    await page.route(/wikimedia\.org/, (route) =>
      route.fulfill({ body: PHOTO, contentType: "image/png" }),
    );
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto(`./${path}`);
    await expect(page.locator(".globe[data-ready]")).toBeVisible({ timeout: 20_000 });
    const credits = page.locator(".maplibregl-ctrl-attrib-inner");
    await expect(credits).toBeHidden();

    // A real tap: it fails if a globe button covers the ⓘ.
    const info = page.locator(".maplibregl-ctrl-attrib-button");
    await info.click();
    await expect(credits).toBeVisible();
    await expect(credits).toContainText("Natural Earth");
    await info.click();
    await expect(credits).toBeHidden();
  });
}

for (const locale of ["de-DE", "en-US"]) {
  test.describe(`in a ${locale} browser`, () => {
    test.use({ locale });

    test("on a 320px phone Bullseye's ring sizes keep to one line, leaving the globe its height", async ({
      page,
    }) => {
      await page.route(/wikimedia\.org/, (route) =>
        route.fulfill({ body: PHOTO, contentType: "image/png" }),
      );
      await page.setViewportSize({ width: 320, height: 568 });
      await page.goto("./bullseye");
      await expect(page.locator(".globe[data-ready]")).toBeVisible({ timeout: 20_000 });
      const sizes = page.locator(".wb-guess-bar label > span:first-of-type");
      await expect(sizes).toHaveCount(4);
      await expect(sizes.last()).toContainText(locale === "de-DE" ? "km" : "mi");
      for (const size of await sizes.all()) {
        const lines = await size.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        });
        expect(lines, (await size.textContent())!).toBe(1);
      }
      expect((await page.locator(".wb-globe-frame").boundingBox())!.height).toBeGreaterThan(110);
    });
  });
}
