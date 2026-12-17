import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { coloursSettled } from "./fixtures/colours";

// An address with no page, as a mistyped or cut-off link opens it: the host answers with 404.html.
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

for (const path of ["./north-or-sou", "./no/such/page/"]) {
  test(`${path} says there is no page there and leads back to the game`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: "reduce" });
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page).toHaveTitle("Off the map — Whereabout");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Off the map");

    for (const colorScheme of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await coloursSettled(page);
      const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
      expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    }

    // The way back is on screen without scrolling, and nothing spills off a narrow phone.
    await page.setViewportSize({ width: 320, height: 568 });
    await expect(page.getByRole("link", { name: "Play five rounds" })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

    // Every link is from the root, however deep the address that was asked for.
    const places = page.getByRole("list", { name: "Other places to go" }).getByRole("link");
    const hrefs = await places.evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).href));
    expect(hrefs).toHaveLength(3);
    for (const href of hrefs) expect((await page.request.get(href)).status(), href).toBe(200);

    // The Games button opens the same sheet as everywhere else. No card in it is this page, and
    // its links are from the root too.
    const games = page.getByRole("button", { name: "Games" });
    await expect(games).toBeInViewport({ ratio: 1 });
    await games.click();
    const sheet = page.getByRole("dialog", { name: "Ways to play" });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator("[aria-current]")).toHaveCount(0);
    await sheet.getByRole("link", { name: /^World Tour/ }).click();
    await expect(page).toHaveURL(/\/whereabout\/tour\/?$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("World Tour");

    await page.goto(path);
    await page.getByRole("link", { name: "Play five rounds" }).click();
    await expect(page).toHaveURL(/\/whereabout\/$/);
    await expect(page.getByRole("button", { name: "Games" })).toBeVisible();
    expect(errors).toEqual([]);
  });
}
