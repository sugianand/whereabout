import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

// Every game's header switches between its free games and today's: a one-line text link, 18-20px
// tall, that a thumb on a phone easily missed. Its tap target is now 24px, with no layout change.
const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

const GAMES = [
  "bullseye",
  "clue-mix",
  "close-up",
  "east-or-west",
  "equator",
  "find-country",
  "fooled-atlas",
  "four-corners",
  "further-north",
  "hedge",
  "how-far",
  "left-right",
  "line-up",
  "match-up",
  "name-country",
  "next-door",
  "north-or-south",
  "odd-one-out",
  "on-the-ground",
  "photo-by-photo",
  "push-your-luck",
  "same-country",
  "second-opinion",
  "spot-the-clue",
  "think-like-atlas",
  "to-the-sea",
  "trust-atlas",
  "which-climate",
  "which-way",
];

const SWITCH = /^(Today's (game|run)|Free (games|runs)|Near (Greenwich|the line|the cross))$/;

test("on a phone, each game's free/today switch takes a tap up to 12px above or below its words", async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 1000) >= 768, "a phone check");
  test.setTimeout(240_000);
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  for (const game of GAMES) {
    for (const path of [`./${game}`, `./${game}/daily`]) {
      await page.goto(path);
      const links = page.locator("header").getByRole("link", { name: SWITCH });
      await expect(links.first(), path).toBeVisible();
      const misses = await links.evaluateAll((els) =>
        els.flatMap((el) => {
          const r = el.getBoundingClientRect();
          const x = r.left + r.width / 2;
          const y = r.top + r.height / 2;
          // 12px from the centre: the edge of a 24px target, less half a pixel.
          return [y - 11.5, y + 11.5]
            .filter((at) => document.elementFromPoint(x, at)?.closest("a") !== el)
            .map((at) => `${el.textContent} at ${Math.round(at - y)}px (${Math.round(r.height)}px tall)`);
        }),
      );
      expect(misses, path).toEqual([]);
    }
  }
});
