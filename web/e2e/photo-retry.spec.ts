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

// The games that show photos side by side, with how many each deals: their tiles get small, and
// most are a button all over.
const GRIDS: [path: string, photos: number][] = [
  ["further-north", 2],
  ["fooled-atlas", 2],
  ["how-far", 2],
  ["which-way", 2],
  ["same-country", 2],
  ["odd-one-out", 4],
  ["line-up", 4],
  ["next-door", 4],
  ["find-country", 4],
  ["match-up", 5],
];

for (const [path, photos] of GRIDS) {
  test(`${path}: each photo that didn't load says so, and loads on its own Try again`, async ({
    page,
  }) => {
    const bringBack = await photosDown(page);
    await page.goto(`./${path}`);
    const notices = page.getByRole("alert").filter({ hasText: "didn't load" });
    const retries = page.getByRole("button", { name: "Try again" });
    await expect(notices).toHaveCount(photos);
    // Taps go through the words to the photo's own button; let them count as on top if they are.
    await page.addStyleTag({ content: "[data-photo-failed] { pointer-events: auto !important }" });

    const sizes =
      page.viewportSize()!.width < 768
        ? [
            { width: 412, height: 839 },
            { width: 320, height: 568 },
            { width: 568, height: 320 },
          ]
        : [{ width: 1280, height: 720 }];
    for (const size of sizes) {
      await page.setViewportSize(size);
      for (let i = 0; i < photos; i++) {
        // A longer board (Match them up) scrolls on a small phone.
        await retries.nth(i).scrollIntoViewIfNeeded();
        await expectClear(notices.nth(i));
        await expectClear(retries.nth(i));
      }
    }

    bringBack();
    await retries.first().click();
    // One photo back, by its own button: not an answer, and the others still wait.
    await expect(notices).toHaveCount(photos - 1);
    await expect(page.locator("img:focus")).toHaveJSProperty("complete", true);
    expect(
      await page.locator("img:focus").evaluate((img: HTMLImageElement) => img.naturalWidth),
    ).toBeGreaterThan(0);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(notices).toHaveCount(0);
  });
}

// The games that ask about one photo in a frame of its own, over their answer buttons.
const FRAMED = [
  "north-or-south",
  "east-or-west",
  "four-corners",
  "which-climate",
  "on-the-ground",
  "clue-mix",
  "equator",
  "to-the-sea",
  "left-right",
  "trust-atlas",
  "hedge",
  // These two show part of the photo: a crop, and the square Atlas saw under a grid of buttons.
  "close-up",
  "spot-the-clue",
];

for (const path of FRAMED) {
  test(`${path}: a photo that didn't load says so, and loads on Try again`, async ({ page }) => {
    const bringBack = await photosDown(page);
    await page.goto(`./${path}`);
    const notice = page.getByRole("alert").filter({ hasText: "The photo didn't load" });
    const retry = page.getByRole("button", { name: "Try again" });
    await expect(notice).toBeVisible();
    // Taps go through the words to what is under them; let them count as on top if they are.
    await page.addStyleTag({ content: "[data-photo-failed] { pointer-events: auto !important }" });

    const sizes =
      page.viewportSize()!.width < 768
        ? [
            { width: 412, height: 839 },
            { width: 320, height: 568 },
            { width: 568, height: 320 },
          ]
        : [{ width: 1280, height: 720 }];
    for (const size of sizes) {
      await page.setViewportSize(size);
      await expectClear(notice);
      await expectClear(retry);
    }

    bringBack();
    await retry.click();
    await expect(notice).toHaveCount(0);
    await expect
      .poll(() => page.locator("img:focus").evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
  });
}

test("Spot the clue: a photo that didn't load can still be tried again under Atlas's map", async ({
  page,
}) => {
  const bringBack = await photosDown(page);
  await page.goto("./spot-the-clue");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  // The middle square, where the button is.
  await page.getByRole("button", { name: /^Lock in/ }).click();
  await expect(page.getByTestId("spot-heat")).toBeAttached();
  bringBack();
  await retry.click();
  await expect(retry).toHaveCount(0);
  await expect(page.getByAltText("The square of the photo Atlas saw")).toBeFocused();
});
