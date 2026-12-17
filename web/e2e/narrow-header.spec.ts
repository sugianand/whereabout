import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

// The quick games' header on the narrowest phones: wordmark, Games, ? and the score.
const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

const GAMES = [
  "clue-mix",
  "east-or-west",
  "equator",
  "find-country",
  "fooled-atlas",
  "four-corners",
  "further-north",
  "hedge",
  "how-far",
  "left-right",
  "match-up",
  "next-door",
  "north-or-south",
  "odd-one-out",
  "on-the-ground",
  "same-country",
  "to-the-sea",
  "trust-atlas",
  "which-climate",
  "which-way",
];

for (const size of [
  { width: 320, height: 568 },
  { width: 360, height: 640 },
]) {
  test(`at ${size.width}px no quick game's header buttons cover its name or score`, async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.route(/wikimedia\.org/, (route) =>
      route.fulfill({ body: PHOTO, contentType: "image/png" }),
    );
    await page.setViewportSize(size);
    for (const path of GAMES) {
      await page.goto(`./${path}`);
      const header = page.locator("header");
      await expect(header.getByRole("button", { name: "Games" }), path).toBeVisible();
      // A long score is the tightest fit.
      await header.locator("dl dd").first().evaluate((el) => (el.textContent = "5,000"));
      const boxes = await header
        .locator(":scope > div:first-child > *, :scope > div:last-child > *")
        .evaluateAll((els) =>
          els
            .map((el) => {
              // A block is as wide as its column, so measure the text inside it.
              const range = document.createRange();
              range.selectNodeContents(el);
              const r = el.matches("button") ? el.getBoundingClientRect() : range.getBoundingClientRect();
              return { name: el.textContent, x: r.left, y: r.top, right: r.right, bottom: r.bottom };
            })
            .filter((b) => b.right > b.x),
        );
      expect(boxes.length, path).toBeGreaterThanOrEqual(5);
      for (const [i, a] of boxes.entries()) {
        expect(a.x, path).toBeGreaterThanOrEqual(0);
        expect(a.right, path).toBeLessThanOrEqual(size.width);
        for (const b of boxes.slice(i + 1)) {
          const overlaps =
            Math.min(a.right, b.right) - Math.max(a.x, b.x) > 1 &&
            Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y) > 4;
          expect(overlaps, `${path}: "${a.name}" over "${b.name}"`).toBe(false);
        }
      }
    }
  });
}
