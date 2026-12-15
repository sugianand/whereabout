import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// Every screen a player reaches, checked by axe-core against WCAG 2.2 A and AA and axe's best
// practices, on the desktop and the phone projects, in the dark and the light theme (the device's
// setting, which the site follows until the player picks one). A failure lists each problem with the rule,
// what it asks for and the element, so it reads without opening the trace.

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

// Fades and count-ups settle at once, so axe reads the colours a player reads, not a frame of a
// transition.
test.use({ contextOptions: { reducedMotion: "reduce" } });

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** What axe finds wrong on the page as it stands, one readable line per element. */
async function problems(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id} (${v.impact}): ${v.help} — ${n.target.join(" ")}`),
  );
}

async function expectAccessible(page: Page, scene: string) {
  expect(await problems(page), scene).toEqual([]);
}

/** The globe's keyboard pin where it is looking, then the guess, as a round or Survival takes it. */
async function guessWithKeyboard(page: Page) {
  await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
  await page.getByRole("application", { name: /Globe/ }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Guess here" }).click();
}

const FIRST_SCREENS = [
  "./",
  "./?daily",
  "./?blitz",
  "./streak",
  "./survival",
  "./further-north",
  "./further-north/daily",
  "./odd-one-out",
  "./how-far",
  "./which-way",
  "./hot-cold",
  "./bullseye",
  "./think-like-atlas",
  "./spot-the-clue",
  "./trust-atlas",
  "./hedge",
  "./fooled-atlas",
  "./match-up",
  "./photo-by-photo",
  "./push-your-luck",
  "./second-opinion",
  "./same-country",
  "./find-country",
  "./next-door",
  "./to-the-sea",
  "./equator",
  "./north-or-south",
  "./north-or-south/daily",
  "./east-or-west/daily",
  "./north-or-south/near-the-line",
  "./north-or-south/practice",
  "./east-or-west",
  "./four-corners",
  "./four-corners/daily",
  "./four-corners/near-the-cross",
  "./four-corners/practice",
  "./east-or-west/near-greenwich",
  "./east-or-west/practice",
  "./bullseye/daily",
  "./spot-the-clue/daily",
  "./trust-atlas/daily",
  "./fooled-atlas/daily",
  "./hedge/daily",
  "./match-up/daily",
  "./think-like-atlas/daily",
  "./photo-by-photo/daily",
  "./push-your-luck/daily",
  "./second-opinion/daily",
  "./same-country/daily",
  "./find-country/daily",
  "./next-door/daily",
  "./to-the-sea/daily",
  "./equator/daily",
  "./to-the-sea/practice",
  "./equator/practice",
  "./name-country",
  "./line-up",
  "./close-up",
  "./left-right",
  "./left-right/daily",
  "./which-climate",
  "./which-climate/daily",
  "./which-climate/mix-ups",
  "./on-the-ground/mix-ups",
  "./clue-mix",
  "./clue-mix/daily",
  "./on-the-ground",
  "./on-the-ground/daily",
  "./pass-and-play",
  "./today",
  "./map",
  "./album",
  "./tour",
  "./stamps",
  "./atlas",
  "./you",
];

for (const colorScheme of ["dark", "light"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    for (const path of FIRST_SCREENS) {
      test(`the first screen of ${path} passes axe`, async ({ page }) => {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await expectAccessible(page, path);
      });
    }

    test("a day and a week Atlas took, and a weak spot on Your map, pass axe", async ({ page }) => {
      await page.clock.setFixedTime(new Date("2026-12-22T12:00:00Z"));
      // Atlas ahead on every mark: both days' compass sets, and rounds far off in one continent.
      await page.addInitScript(() => {
        const keep = (game: string, calls: unknown[]) => {
          const run = { calls, dealt: 40 };
          const days = { "2026-12-21": run, "2026-12-22": run };
          localStorage.setItem(`whereabout:${game}-daily`, JSON.stringify(days));
        };
        keep("hemisphere", [{ id: "h", picked: "north", lat: -33, atlasLat: -30 }]);
        keep("east-west", [{ id: "w", picked: "east", lng: -74, atlasLng: -70 }]);
        keep("four-corners", [
          { id: "c", picked: "se", lat: 40.7, lng: -74, atlas: { lat: 41, lng: -70 } },
        ]);
        const round = (i: number, country: string, km: number) => ({
          ...{ id: `seed${i}`, lng: 0, lat: 0, place: `Seeded place ${i}` },
          ...{ country, km, score: 3000, day: "2026-12-01" },
        });
        const rounds = [0, 1, 2, 3, 4].flatMap((i) => [
          round(i, "FR", 50),
          round(i + 5, "AU", 4000),
        ]);
        localStorage.setItem("whereabout:played", JSON.stringify(rounds));
      });
      await page.goto("./today");
      await expect(page.getByTestId("atlas-day-call")).toHaveText("Atlas took the day, 3–0.");
      await expect(page.getByTestId("compass-week-2026-12-21")).toHaveText("MonAtlas");
      await expectAccessible(page, "Today, taken by Atlas");
      await page.goto("./map");
      await expect(page.getByText("Your weak spot", { exact: true })).toBeVisible();
      await expectAccessible(page, "Your map, with a weak spot");
    });

    test("a whole game passes axe: the round, its help, the Games menu, a reveal, the results, then Your map, Your album, Today and Stamps", async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await page.goto("./");
      await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
      await expectAccessible(page, "a round");

      await page.getByRole("button", { name: /^Hint −/ }).click();
      await expect(page.getByRole("list", { name: "Hints" })).toBeVisible();
      await expectAccessible(page, "a round with a hint");

      await page.getByRole("application", { name: /Globe/ }).focus();
      await page.keyboard.press("?");
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page, "the help sheet");
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Games" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page, "the Games menu");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();

      for (let round = 1; round <= 5; round++) {
        await guessWithKeyboard(page);
        const card = page.getByRole("region").filter({ hasText: "It was taken in" });
        await expect(card).toBeVisible();
        if (round === 1) await expectAccessible(page, "a reveal");
        await card
          .getByRole("button", { name: round < 5 ? "Next photo" : "See your results" })
          .click();
      }
      await expect(page.getByText("out of 25,000 points")).toBeVisible();
      await expectAccessible(page, "the results");

      // The pages that read what the browser kept, now with a game in them.
      for (const path of ["./map", "./album", "./today", "./stamps"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await expectAccessible(page, `${path} after a game`);
        if (path === "./album") {
          await page
            .getByRole("button", { name: /^Open your photo from / })
            .first()
            .click();
          await expect(page.getByRole("dialog")).toBeVisible();
          await expectAccessible(page, "a photo opened from the album");
        }
      }
    });

    // The quick games picked with their keys: the reveal after the first pick.
    const KEYED = [
      ["further-north", "1"],
      ["odd-one-out", "1"],
      ["which-way", "8"],
      ["name-country", "1"],
      ["photo-by-photo", "1"],
      ["close-up", "1"],
      ["left-right", "ArrowLeft"],
      ["which-climate", "1"],
      ["clue-mix", "ArrowLeft"],
      ["on-the-ground", "1"],
    ] as const;

    for (const [path, key] of KEYED) {
      test(`${path} passes axe at its first reveal`, async ({ page }) => {
        await page.goto(`./${path}`);
        await expect(page.locator(`[aria-keyshortcuts="${key}"]`).first()).toBeEnabled();
        await page.keyboard.press(key);
        // Picked: the key's button is gone or spent, whether the pick revealed or (Close-up) zoomed out.
        await expect(page.locator(`[aria-keyshortcuts="${key}"]:enabled`)).toHaveCount(0);
        await expectAccessible(page, `${path} reveal`);
      });
    }

    for (const path of ["line-up", "how-far"]) {
      test(`${path} passes axe at its first reveal`, async ({ page }) => {
        await page.goto(`./${path}`);
        const lock = page.getByRole("button", { name: "Lock it in" });
        await expect(lock).toBeEnabled();
        await lock.click();
        await expect(lock).toBeHidden();
        await expectAccessible(page, `${path} reveal`);
      });
    }

    test("survival passes axe at its first reveal", async ({ page }) => {
      await page.goto("./survival");
      await guessWithKeyboard(page);
      await expect(
        page.getByRole("region").filter({ has: page.getByRole("heading", { name: / away$/ }) }),
      ).toBeVisible();
      await expectAccessible(page, "survival reveal");
    });

    // Hot and cold's clue line and arrow sit over the photo and the globe's panel.
    test("hot-cold passes axe after its first pin", async ({ page }) => {
      await page.goto("./hot-cold");
      await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
      await page.getByRole("application", { name: /Globe/ }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("g");
      // A miss gives a heading to follow; a first-pin hit goes straight to the card.
      await expect(
        page
          .getByTestId("hot-cold-clue")
          .or(page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) }))
          .first(),
      ).toBeVisible();
      await expectAccessible(page, "hot-cold after a pin");
    });

    // Bullseye's answer card names both rings over the globe's panel; the bet then shows on
    // Your map's calibration chart.
    test("bullseye passes axe at its first answer, and Your calibration after it", async ({
      page,
    }) => {
      await page.goto("./bullseye");
      await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
      await page.getByRole("application", { name: /Globe/ }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("g");
      await expect(page.getByTestId("bullseye-you")).toBeVisible();
      await expectAccessible(page, "bullseye answer");
      await page.goto("./map");
      await expect(page.getByTestId("calibration-line")).toBeVisible();
      await expectAccessible(page, "your calibration");
    });

    // Think like Atlas's answer card names Atlas's guess and the real place over the globe; the
    // guess then shows on Your map's How you read Atlas.
    test("think like atlas passes axe at its first answer, and How you read Atlas after it", async ({
      page,
    }) => {
      await page.goto("./think-like-atlas");
      await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
      await page.getByRole("application", { name: /Globe/ }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("g");
      await expect(page.getByTestId("think-you")).toBeVisible();
      await expectAccessible(page, "think like atlas answer");
      await page.goto("./map");
      await expect(page.getByTestId("think-read-line")).toBeVisible();
      await expectAccessible(page, "how you read atlas");
    });

    // Second opinion's answer card, after a pin of your own, with Atlas's pin beside it.
    test("second opinion passes axe at an answer to a moved pin and When to overrule", async ({
      page,
    }) => {
      await page.goto("./second-opinion");
      await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
      await page.getByRole("application", { name: /Globe/ }).focus();
      await page.keyboard.press("Enter");
      await page.keyboard.press("g");
      await expect(page.getByTestId("second-atlas")).toBeVisible();
      await expectAccessible(page, "second opinion answer");
      await page.goto("./map");
      await expect(page.getByTestId("overrule-line")).toBeVisible();
      await expectAccessible(page, "when to overrule");
    });

    // Same country?'s answer card after one call, then Where borders blur on Your map.
    test("same country passes axe at an answer and Where borders blur", async ({ page }) => {
      await page.goto("./same-country");
      await expect(page.getByRole("button", { name: "Same country" })).toBeEnabled();
      await page.keyboard.press("s");
      await expect(page.getByTestId("same-atlas")).toBeVisible();
      await expectAccessible(page, "same country answer");
      await page.goto("./map");
      await expect(page.getByTestId("borders-line")).toBeVisible();
      await expectAccessible(page, "where borders blur");
    });

    // Find the country's answer card after one tap, then Who you mistake for whom on Your map.
    test("find the country passes axe at an answer and Who you mistake for whom", async ({
      page,
    }) => {
      await page.goto("./find-country");
      await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
      await page.keyboard.press("1");
      await expect(page.getByTestId("find-atlas")).toBeVisible();
      await expectAccessible(page, "find the country answer");
      await page.goto("./map");
      await expect(page.getByTestId("find-mix-ups-line")).toBeVisible();
      await expectAccessible(page, "who you mistake for whom");
    });

    // Your sense of distance on Your map after one Next door round.
    test("your sense of distance passes axe after a Next door round", async ({ page }) => {
      await page.goto("./next-door");
      await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
      await page.keyboard.press("1");
      await expect(page.getByTestId("next-door-atlas")).toBeVisible();
      await page.goto("./map");
      await expect(page.getByTestId("next-door-sense-line")).toBeVisible();
      await expectAccessible(page, "your sense of distance");
    });

    // Your sense of the sea on Your map after one How far to the sea? call.
    test("your sense of the sea passes axe after a How far to the sea? call", async ({ page }) => {
      await page.goto("./to-the-sea");
      await expect(page.getByTestId("sea-1")).toBeEnabled();
      await page.keyboard.press("1");
      await expect(page.getByTestId("sea-band")).toBeVisible();
      await page.goto("./map");
      await expect(page.getByTestId("sea-sense-line")).toBeVisible();
      await expectAccessible(page, "your sense of the sea");
    });

    // Your sense of latitude on Your map after one How far from the equator? call.
    test("your sense of latitude passes axe after a How far from the equator? call", async ({
      page,
    }) => {
      await page.goto("./equator");
      await expect(page.getByTestId("lat-1")).toBeEnabled();
      await page.keyboard.press("1");
      await expect(page.getByTestId("lat-band")).toBeVisible();
      await page.goto("./map");
      await expect(page.getByTestId("lat-sense-line")).toBeVisible();
      await expectAccessible(page, "your sense of latitude");
    });

    // Your sense of the hemispheres on Your map after one North or south? call.
    test("your sense of the hemispheres passes axe after a North or south? call", async ({
      page,
    }) => {
      await page.goto("./north-or-south");
      await expect(page.getByTestId("hemi-north")).toBeEnabled();
      await page.keyboard.press("1");
      await expect(page.getByRole("button", { name: /Next photo|Start a new run/ })).toBeVisible();
      await page.goto("./map");
      await expect(page.getByTestId("hemi-sense-line")).toBeVisible();
      await expectAccessible(page, "your sense of the hemispheres");
    });

    // Your sense of the meridian on Your map after one East or west? call.
    test("your sense of the meridian passes axe after an East or west? call", async ({ page }) => {
      await page.goto("./east-or-west");
      await expect(page.getByTestId("ew-west")).toBeEnabled();
      await page.keyboard.press("1");
      await expect(page.getByRole("button", { name: /Next photo|Start a new run/ })).toBeVisible();
      await page.goto("./map");
      await expect(page.getByTestId("meridian-sense-line")).toBeVisible();
      await expectAccessible(page, "your sense of the meridian");
    });

    // Your sense of the quarters on Your map after one Four corners call.
    test("your sense of the quarters passes axe after a Four corners call", async ({ page }) => {
      await page.goto("./four-corners");
      await expect(page.getByTestId("fc-nw")).toBeEnabled();
      await page.keyboard.press("1");
      await expect(page.getByRole("button", { name: /Next photo|Start a new run/ })).toBeVisible();
      await page.goto("./map");
      await expect(page.getByTestId("quarter-sense-line")).toBeVisible();
      await expectAccessible(page, "your sense of the quarters");
    });

    // The compass games side by side on Your map, after a Four corners and a North or south? call.
    test("the compass games side by side pass axe", async ({ page }) => {
      await page.goto("./four-corners");
      await expect(page.getByTestId("fc-nw")).toBeEnabled();
      await page.keyboard.press("1");
      await expect(page.getByRole("button", { name: /Next photo|Start a new run/ })).toBeVisible();
      await page.goto("./north-or-south");
      await expect(page.getByTestId("hemi-north")).toBeEnabled();
      await page.getByTestId("hemi-north").click();
      await expect(page.getByRole("button", { name: /Next photo|Start a new run/ })).toBeVisible();
      await page.goto("./map");
      await expect(page.getByTestId("compass-sense")).toBeVisible();
      await expectAccessible(page, "the compass games side by side");
    });

    // Push your luck's names screen, then its answer over the globe after a banked continent.
    test("push your luck passes axe on its names, its answer and When to stop", async ({
      page,
    }) => {
      await page.goto("./push-your-luck");
      await expect(page.getByTestId("luck-continent-1")).toBeEnabled();
      await expectAccessible(page, "push your luck continents");
      // The first continent ends the photo when it's wrong, or goes on to the country names.
      for (let n = 1; n <= 6; n++) {
        if ((await page.locator("main").getAttribute("data-step")) !== "1") break;
        await page.getByTestId(`luck-continent-${n}`).click();
      }
      if ((await page.locator("main").getAttribute("data-step")) === "2") {
        await expectAccessible(page, "push your luck countries");
        await page.getByRole("button", { name: /^Bank/ }).click();
      }
      await expect(page.getByTestId("luck-atlas")).toBeVisible();
      await expectAccessible(page, "push your luck answer");
      await page.goto("./map");
      await expect(page.getByTestId("luck-stops-line")).toBeVisible();
      await expectAccessible(page, "when to stop");
    });

    // Photo by photo's answer card sits under its names; the country then shows on Your map's
    // How early you call it.
    test("photo by photo passes axe at its first answer, and How early you call it after it", async ({
      page,
    }) => {
      await page.goto("./photo-by-photo");
      await expect(page.getByTestId("pbp-option-4")).toBeEnabled();
      await page.keyboard.press("1");
      await expect(page.getByTestId("pbp-atlas")).toBeVisible();
      await expectAccessible(page, "photo by photo answer");
      await page.goto("./map");
      await expect(page.getByTestId("pbp-calls-line")).toBeVisible();
      await expectAccessible(page, "how early you call it");
    });

    // Which fooled Atlas?'s answer card sits over both photos, each tagged with Atlas's miss.
    // Match up's answer tags every photo with its place and Atlas's pairing.
    // The locked board then shows on Your map's Places you mix up.
    test("match up passes axe with a board paired, at its first answer, and Places you mix up after it", async ({
      page,
    }) => {
      await page.goto("./match-up");
      const places = page.getByTestId("match-place");
      await expect(places).toHaveCount(5);
      for (const place of await places.all()) await place.click();
      await expectAccessible(page, "match up paired");
      await page.getByRole("button", { name: "Lock in" }).click();
      await expect(page.getByTestId("match-answer")).toHaveCount(5);
      await expectAccessible(page, "match up answer");
      await page.goto("./map");
      await expect(page.getByTestId("match-mix-ups-line")).toBeVisible();
      await expectAccessible(page, "places you mix up");
    });

    // The pick then shows on Your map's What fools Atlas.
    test("which fooled atlas passes axe at its first answer, and What fools Atlas after it", async ({
      page,
    }) => {
      await page.goto("./fooled-atlas");
      await page.getByRole("button", { name: "Photo 1 fooled Atlas" }).click();
      await expect(page.getByTestId("fooled-photo-1")).toContainText("Atlas off by");
      await expectAccessible(page, "which fooled atlas answer");
      await page.goto("./map");
      await expect(page.getByTestId("fooled-read-line")).toBeVisible();
      await expectAccessible(page, "what fools atlas");
    });

    // Hedge your bets's answer card sits over the photo, both sides' chips on every country.
    test("hedge your bets passes axe with chips placed, at its first answer and on Your odds", async ({
      page,
    }) => {
      await page.goto("./hedge");
      await expect(page.getByTestId("hedge-option")).toHaveCount(4);
      for (const key of ["1", "1", "2", "3", "4"]) await page.keyboard.press(key);
      await expectAccessible(page, "hedge your bets bet");
      for (let i = 0; i < 5; i++) await page.keyboard.press("1");
      await page.getByRole("button", { name: "Bet", exact: true }).click();
      await expect(page.getByTestId("hedge-points")).toBeVisible();
      await expectAccessible(page, "hedge your bets answer");
      await page.goto("./map");
      await expect(page.getByTestId("hedge-odds-line")).toBeVisible();
      await expectAccessible(page, "your odds");
    });

    // Trust Atlas?'s answer card sits over the photo, the real country tagged on it.
    test("trust atlas passes axe at its first answer, and Your trust after it", async ({
      page,
    }) => {
      await page.goto("./trust-atlas");
      await page.getByRole("button", { name: "Trust it: Atlas is right" }).click();
      await expect(page.getByTestId("trust-atlas")).toBeVisible();
      await expectAccessible(page, "trust atlas answer");
      await page.goto("./map");
      await expect(page.getByTestId("trust-read-line")).toBeVisible();
      await expectAccessible(page, "your trust");
    });

    // Spot the clue's answer lays Atlas's map over the photo, with the card under it; the
    // square then shows on Your map's read of Atlas.
    test("spot the clue passes axe at its first answer, and Your read of Atlas after it", async ({
      page,
    }) => {
      await page.goto("./spot-the-clue");
      await page.getByRole("button", { name: /^Lock in row/ }).click();
      await expect(page.getByTestId("spot-atlas")).toBeVisible();
      await expectAccessible(page, "spot the clue answer");
      await page.goto("./map");
      await expect(page.getByTestId("spot-read-line")).toBeVisible();
      await expectAccessible(page, "your read of atlas");
    });
  });
}
