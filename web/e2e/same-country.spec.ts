import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; country: string }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const COUNTRY = new Map(CATALOG.map((p) => [p.id, p.country.toUpperCase()]));
const PAIRS = 8;

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** Whether the pair on screen was taken in one country, from the catalog. */
async function pairIsSame(page: Page): Promise<boolean> {
  const id = (n: number) => page.getByTestId(`same-photo-${n}`).getAttribute("data-photo");
  const [a, b] = await Promise.all([id(1), id(2)]);
  expect(COUNTRY.get(a!)).toBeTruthy();
  return COUNTRY.get(a!) === COUNTRY.get(b!);
}

/** Everything in `locator` sits inside the viewport. */
async function expectOnScreen(page: Page, locator: ReturnType<Page["getByRole"]>) {
  const { width, height } = page.viewportSize()!;
  const box = (await locator.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
}

test("Same country? opens from the Games menu and plays eight pairs to a best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./further-north");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /Same country\?/ }).click();
  await expect(page).toHaveURL(/\/same-country\/?$/);
  await expect(page.getByText(`Same country? Pair 1 of ${PAIRS}`)).toBeVisible();

  for (const n of [1, 2]) {
    const box = (await page.getByTestId(`same-photo-${n}`).boundingBox())!;
    expect(box.height).toBeGreaterThan(120);
  }
  await expectOnScreen(page, page.getByRole("button", { name: "Different countries" }));

  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  let right = 0;
  for (let i = 0; i < PAIRS; i++) {
    const same = await pairIsSame(page);
    // Every other pair is called wrong on purpose; the rest by the S and D keys.
    const wrong = i % 2 === 1;
    if (wrong) {
      await page
        .getByRole("button", { name: same ? "Different countries" : "Same country" })
        .click();
    } else {
      await expect(page.getByRole("button", { name: "Same country" })).toBeEnabled();
      await page.keyboard.press(same ? "s" : "d");
      right++;
    }
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Wrong" : "Right");
    await expectOnScreen(page, card);
    await expect(page.getByTestId("same-atlas")).toContainText("Atlas put");
    // The places show only now.
    await expect(page.getByTestId("same-photo-1")).toContainText(/\w/);
    await page.keyboard.press("Enter");
  }

  await expect(
    page.getByRole("heading", { name: `${right} of ${PAIRS} pairs right` }),
  ).toBeVisible();
  await expect(page.getByTestId("same-best")).toHaveText("That's your new best!");
  expect(await page.evaluate(() => localStorage.getItem("whereabout:same-country-best"))).toBe(
    String(right),
  );

  // The Games menu shows the best on Same country?'s card.
  await page.getByRole("button", { name: "Play again" }).click();
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByText(`Best: ${right} of ${PAIRS} called right`)).toBeVisible();
  expect(errors).toEqual([]);
});

test("on a 320px phone both photos, the calls and the answer fit without scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./same-country");
  const same = page.getByRole("button", { name: "Same country" });
  await expect(same).toBeEnabled();
  await expectOnScreen(page, same);
  await expectOnScreen(page, page.getByRole("button", { name: "Different countries" }));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await same.click();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  await expectOnScreen(page, card);
  await expectOnScreen(page, card.getByRole("button", { name: "Next pair" }));
});
