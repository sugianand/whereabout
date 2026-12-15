import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

// The real photos are hot-linked from Wikimedia; serve a local stand-in instead.
const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

async function playRound(page: Page) {
  const globe = page.getByRole("application", { name: /Globe/ });
  await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
  await globe.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/^Your pin: /)).toBeVisible();
  await page.getByRole("button", { name: "Guess here" }).click();
  return page.getByRole("region").filter({ hasText: "It was taken in" });
}

test("the results screen shows each quick game's best beside its name, and Blitz starts from it", async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // Bests kept by earlier runs in this browser, under each mode's own key.
  await page.goto("./");
  await page.evaluate(() => {
    localStorage.setItem("whereabout:blitz-best", "17400");
    localStorage.setItem("whereabout:country-streak-best", "2");
    localStorage.setItem("whereabout:country-streak-best:europe", "6");
    localStorage.setItem("whereabout:survival-best", JSON.stringify({ survived: 3, total: 12650 }));
    localStorage.setItem("whereabout:further-north-best", "8");
  });

  await page.goto("./?daily");
  for (let round = 1; round <= 5; round++) {
    const card = await playRound(page);
    await card.getByRole("button", { name: round < 5 ? "Next photo" : "See your results" }).click();
  }
  await expect(page.getByText("out of 25,000 points")).toBeVisible();

  const quick = page.getByRole("region", { name: "Quick games" });
  await expect(quick.getByTestId("best-blitz")).toHaveText("Best: 17,400 points");
  await expect(quick.getByTestId("best-streak")).toHaveText("Best: 6 in a row in Europe");
  await expect(quick.getByTestId("best-survival")).toHaveText("Best: 3 photos, 12,650 points");
  await expect(quick.getByTestId("best-further-north")).toHaveText("Best: 8 in a row");
  await expect(quick.getByTestId("best-odd-one-out")).toHaveText("No best yet");

  // Every card fits the screen's width, a phone's too, with its best on it.
  const width = page.viewportSize()!.width;
  for (const item of await quick.getByRole("listitem").all()) {
    await item.scrollIntoViewIfNeeded();
    const box = (await item.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
  await expect(quick.getByRole("link", { name: /^Survival/ })).toHaveAttribute(
    "href",
    /\/survival\/?$/,
  );

  // The Blitz card deals a Blitz game straight away, its clock running.
  await quick.getByRole("button", { name: /^Blitz/ }).click();
  await expect(page).toHaveURL(/\?blitz$/);
  await expect(page.getByText("Round 1 of 5", { exact: true })).toBeVisible();
  await expect(page.getByTestId("blitz-clock")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the compass games' answer cards scroll inside a phone held sideways, verdict and button both in reach", async ({
  page,
}) => {
  await page.setViewportSize({ width: 740, height: 360 });
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (const [game, button] of [
    ["north-or-south", "hemi-south"],
    ["east-or-west", "ew-west"],
    ["four-corners", "fc-sw"],
  ]) {
    await page.goto(`./${game}`);
    // The same call until the first miss, whose card is the tallest: the run's tally is on it.
    const verdict = card.getByRole("heading");
    for (;;) {
      await expect(page.getByTestId(button)).toBeEnabled();
      await page.getByTestId(button).click();
      await expect(verdict).toHaveText(/^(Right|Wrong)$/);
      if ((await verdict.textContent()) === "Wrong") break;
      await card.getByRole("button", { name: "Next photo" }).click();
    }
    const box = (await card.boundingBox())!;
    expect(box.y, game).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, game).toBeLessThanOrEqual(361);
    await verdict.scrollIntoViewIfNeeded();
    await expect(verdict).toBeInViewport({ ratio: 0.9 });
    const again = card.getByRole("button", { name: "Start a new run" });
    await again.scrollIntoViewIfNeeded();
    await expect(again).toBeInViewport({ ratio: 0.9 });
  }
});

test("the other photo games' answer cards stay inside a phone held sideways, with the way on in reach", async ({
  page,
}) => {
  await page.setViewportSize({ width: 740, height: 360 });
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (const [game, key] of [
    ["equator", "1"],
    ["find-country", "1"],
    ["fooled-atlas", "1"],
    ["further-north", "1"],
    ["left-right", "ArrowLeft"],
    ["next-door", "1"],
    ["on-the-ground", "1"],
    ["same-country", "s"],
    ["to-the-sea", "1"],
    ["trust-atlas", "y"],
    ["which-climate", "1"],
  ]) {
    await page.goto(`./${game}`);
    // Each takes its key as an answer, once its photos have loaded.
    await expect(async () => {
      await page.keyboard.press(key);
      await expect(card).toBeVisible({ timeout: 500 });
    }, game).toPass();
    const box = (await card.boundingBox())!;
    expect(box.y, game).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, game).toBeLessThanOrEqual(361);
    await card.getByRole("heading").first().scrollIntoViewIfNeeded();
    await expect(card.getByRole("heading").first(), game).toBeInViewport({ ratio: 0.9 });
    await card.getByRole("button").last().scrollIntoViewIfNeeded();
    await expect(card.getByRole("button").last(), game).toBeInViewport({ ratio: 0.9 });
  }
});
