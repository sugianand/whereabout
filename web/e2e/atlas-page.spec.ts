import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// How Atlas guesses is a long read, so it opens with a list of its sections.
test("How Atlas guesses leads to each of its sections, down to a 320px phone", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./atlas");
  const nav = page.getByRole("navigation", { name: "On this page" });
  const links = nav.getByRole("link");

  for (const width of [page.viewportSize()!.width, 320]) {
    await page.setViewportSize({ width, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    for (const link of await links.all()) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  }
  const axe = await new AxeBuilder({ page }).include("nav[aria-labelledby]").analyze();
  expect(axe.violations).toEqual([]);

  for (const title of await links.allTextContents()) {
    await nav.getByRole("link", { name: title }).click();
    const heading = page.getByRole("heading", { level: 2, name: title });
    await expect(heading).toBeInViewport({ ratio: 1 });
    // Back leaves the section for the list, as it would leave a page.
    await page.goBack();
    await expect(nav).toBeInViewport();
  }
});
