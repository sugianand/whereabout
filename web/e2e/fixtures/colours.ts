import type { Page } from "@playwright/test";

/**
 * Waits for a change of colour scheme to finish. Even with motion reduced every element moves to its
 * new colours over 1ms, and text that inherits its colour starts only once its parent is done. On a
 * busy machine that chain outlasts the switch, and axe read the old theme's text on the new theme's
 * background.
 */
export async function coloursSettled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().length === 0);
}
