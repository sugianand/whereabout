import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { continentOf } from "../src/lib/continents";

// A phone held sideways: the photo and the globe share the screen side by side while guessing.
const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
// Each photo's answers, for Clue mix.
const CLUES = new Map(
  (
    JSON.parse(readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8")) as {
      id: string;
      country: string;
      drivingSide?: string;
      climateGroup?: string;
      landCover?: string;
    }[]
  ).map((p) => [p.id, p]),
);

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

const STAGES = [
  "?daily",
  "bullseye",
  "survival",
  "streak",
  "hot-cold",
  "think-like-atlas",
  "second-opinion",
];

for (const size of [
  { width: 740, height: 360 },
  { width: 568, height: 320 },
]) {
  test(`at ${size.width}×${size.height} every globe game sets a tall globe beside its photo`, async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.setViewportSize(size);
    const half = size.width / 2;
    const box = async (selector: string) => (await page.locator(selector).boundingBox())!;

    for (const path of STAGES) {
      await page.goto(`./${path}`);
      await expect(page.getByRole("button", { name: "Zoom in on the photo" }), path).toBeVisible();
      const photo = await box(".wb-photo");
      expect(photo.x + photo.width, path).toBeLessThanOrEqual(half + 1);
      expect(photo.height, path).toBeCloseTo(size.height, 0);
      // The header stays over the photo, and its own buttons inside its half.
      for (const el of await page.locator(".wb-header :is(a, button, select, dl)").all()) {
        if (!(await el.isVisible())) continue;
        const b = (await el.boundingBox())!;
        expect(b.x + b.width, path).toBeLessThanOrEqual(half + 1);
      }
      const globe = await box(".wb-globe-frame");
      expect(globe.x, path).toBeGreaterThanOrEqual(half);
      expect(globe.height, path).toBeGreaterThanOrEqual(140);
      const bar = await box(".wb-guess-bar");
      expect(bar.y, path).toBeGreaterThanOrEqual(globe.y + globe.height);
      expect(bar.y + bar.height, path).toBeLessThanOrEqual(size.height + 1);
    }
  });
}

for (const size of [
  { width: 800, height: 360 },
  { width: 844, height: 390 },
  { width: 932, height: 430 },
]) {
  test(`at ${size.width}×${size.height} every globe game keeps its globe on screen, under the score`, async ({
    page,
  }) => {
    test.setTimeout(150_000);
    await page.setViewportSize(size);
    const box = async (selector: string) => (await page.locator(selector).boundingBox())!;

    for (const path of STAGES) {
      await page.goto(`./${path}`);
      await expect(page.locator(".globe[data-ready]"), path).toBeVisible({ timeout: 20_000 });
      const inPlace = () =>
        expect(async () => {
          const score = await box(".wb-header > :nth-child(2)");
          const globe = await box(".wb-globe-frame");
          expect(globe.y, path).toBeGreaterThanOrEqual(score.y + score.height);
          expect(globe.height, path).toBeGreaterThanOrEqual(90);
          const panel = await box(".wb-globe-panel");
          expect(panel.y + panel.height, path).toBeLessThanOrEqual(size.height);
        }).toPass({ timeout: 5_000 });
      await inPlace();
      // It grows under the cursor, and stays grown once it holds a pin.
      await page.locator(".wb-globe-frame").hover();
      await page.waitForTimeout(400);
      await inPlace();
    }
  });
}

test("a round plays through sideways: the bigger globe and the reveal still take the whole width", async ({
  page,
}) => {
  const size = { width: 740, height: 360 };
  await page.setViewportSize(size);
  await page.goto("./?daily");
  const frame = page.locator(".wb-globe-frame");
  const photo = page.locator(".wb-photo");
  await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();

  await page.getByRole("button", { name: "Full photo" }).click();
  await expect(frame).toBeHidden();
  await expect.poll(async () => (await photo.boundingBox())!.width).toBeCloseTo(size.width, 0);
  await page.getByRole("button", { name: "Back to the globe" }).click();
  await expect(frame).toBeVisible();

  await page.getByRole("button", { name: "Bigger globe" }).click();
  await expect(photo).toBeHidden();
  await expect.poll(async () => (await frame.boundingBox())!.width).toBeGreaterThan(700);
  await page.getByRole("button", { name: "Show the photo" }).click();
  await expect(photo).toBeVisible();

  // A tap on the globe drops the pin, as it does upright.
  const { x, y, width, height } = (await frame.boundingBox())!;
  await expect(page.locator(".globe[data-ready]")).toBeVisible({ timeout: 20_000 });
  // The map sizes its canvas a moment after its frame changes, longer on a slow runner, and a tap
  // before then is read against the wider globe, where this spot is off the edge.
  await expect
    .poll(async () => (await page.locator(".maplibregl-canvas").boundingBox())!.width)
    .toBeLessThanOrEqual(width);
  await page.mouse.click(x + width * 0.4, y + height * 0.55);
  await expect(page.getByText(/^Your pin: /)).toBeVisible();
  await page.getByRole("button", { name: "Guess here" }).click();
  const card = page.getByRole("region").filter({ hasText: "It was taken in" });
  await expect(card.getByRole("button", { name: "Next photo" })).toBeInViewport();
  expect((await frame.boundingBox())!.width).toBeCloseTo(size.width, 0);
});

// The larger phone takes the wide-screen layout, whose card runs past half of so short a screen.
for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`at ${size.width}×${size.height} the answer's pins land beside its card, not under it (motion: ${reducedMotion})`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize(size);
      for (const path of ["?daily", "bullseye"]) {
        await page.goto(`./${path}`);
        await expect(page.locator(".globe[data-ready]")).toBeVisible({ timeout: 20_000 });
        await page.getByRole("application", { name: /Globe/ }).focus();
        await page.keyboard.press("Enter");
        await page.locator(".wb-guess-bar button").last().click();
        const card = page.locator(".wb-card");
        await expect(page.locator(".globe-pin--truth")).toBeVisible();
        // The camera eases into place, so wait for every pin to come clear of the card.
        await expect
          .poll(
            async () => {
              const edge = (await card.boundingBox())!;
              const pins = await page
                .locator(".globe-pin")
                .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().left));
              expect(pins.length).toBeGreaterThanOrEqual(3);
              return Math.min(...pins) - (edge.x + edge.width);
            },
            { message: path },
          )
          .toBeGreaterThanOrEqual(0);
        // And on the screen, short of the globe's own buttons.
        const buttons = (await page.getByRole("group", { name: "Globe view" }).boundingBox())!;
        for (const pin of await page.locator(".globe-pin").all()) {
          const at = (await pin.boundingBox())!;
          expect(at.x + at.width, path).toBeLessThanOrEqual(buttons.x);
          expect(at.y, path).toBeGreaterThanOrEqual(0);
          expect(at.y + at.height, path).toBeLessThanOrEqual(size.height);
        }
      }
    });
  }
}

test("the tallest answer card, a challenge's last, scrolls sideways instead of losing its verdict off the top", async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  // A friend's run that ended on its first photo, taken in Laos: the globe opens over Africa, so
  // the pin dropped there misses too, and the card tells both misses and the challenge.
  await page.goto("./streak?challenge=wm000_3_0_FR");
  await expect(page.getByRole("button", { name: "Zoom in on the photo" })).toBeVisible();
  await page.getByRole("application", { name: /Globe/ }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /^It's / }).click();

  const card = page.getByRole("region").filter({ has: page.getByRole("heading", { level: 2 }) });
  await expect(card).toBeVisible();
  await card.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  const box = (await card.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(321);
  for (const part of [
    card.getByRole("heading", { level: 2 }),
    card.getByRole("button", { name: "Send yours back" }),
  ]) {
    await part.scrollIntoViewIfNeeded();
    await expect(part).toBeInViewport({ ratio: 0.9 });
  }
});

// The games that show photos over their controls: stacked, a sideways phone left How far apart?
// and Which way? photos 15 to 25px tall.
for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} the side-by-side games keep every photo tall enough to read`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    for (const [path, name] of [
      ["how-far", "Lock it in"],
      ["which-way", "S, headed south"],
      ["line-up", "Lock it in"],
      ["same-country", "Same country"],
      ["further-north", "Photo 2 is further north"],
      ["fooled-atlas", "Photo 2 fooled Atlas"],
    ] as const) {
      await page.goto(`./${path}`);
      const control = page.getByRole("button", { name, exact: true });
      await expect(control, path).toBeEnabled();
      await expect(control, path).toBeInViewport({ ratio: 1 });
      for (const photo of await page.locator("[data-photo]").all()) {
        const box = (await photo.boundingBox())!;
        expect(box.height, path).toBeGreaterThanOrEqual(120);
        expect(box.width, path).toBeGreaterThanOrEqual(120);
        expect(box.y + box.height, path).toBeLessThanOrEqual(size.height);
      }
    }
  });
}

test("How far apart? answers beside its photos sideways, with Next in sight", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto("./how-far");
  await page.getByRole("button", { name: "Lock it in" }).click();
  const photo = (await page.getByTestId("how-far-photo-1").boundingBox())!;
  expect(photo.height).toBeGreaterThanOrEqual(120);
  const next = page.getByRole("button", { name: "Next pair" });
  await expect(next).toBeInViewport({ ratio: 1 });
  await next.click();
  await expect(page.getByRole("button", { name: "Lock it in" })).toBeInViewport({ ratio: 1 });
});

for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} Hedge your bets sets its countries beside the photo, not over all of it`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto("./hedge");
    await expect(page.getByTestId("hedge-left")).toHaveText("10 chips to place");
    const photo = (await page.getByTestId("hedge-photo").boundingBox())!;
    expect(photo.height).toBeGreaterThanOrEqual(120);
    expect(photo.width).toBeGreaterThanOrEqual(240);

    // All ten chips go on by tap, and the bet is there to press, without scrolling.
    const adds = page.getByRole("button", { name: /^Put a chip on / });
    await expect(adds).toHaveCount(4);
    for (const add of await adds.all()) {
      await expect(add).toBeInViewport({ ratio: 1 });
      expect((await add.boundingBox())!.x).toBeGreaterThanOrEqual(photo.x + photo.width);
    }
    for (let i = 0; i < 10; i++) await adds.nth(i % 4).click();
    const bet = page.getByRole("button", { name: "Bet", exact: true });
    await expect(bet).toBeInViewport({ ratio: 1 });
    await bet.click();
    await expect(page.getByRole("button", { name: "Next photo" })).toBeInViewport({ ratio: 1 });
  });
}

// Stacked, the photo was 72px square at 568×320, and each square of its grid 10px.
for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} Spot the clue's squares are big enough to tap, its controls beside them`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto("./spot-the-clue");
    const lock = page.getByRole("button", { name: /^Lock in/ });
    await expect(lock).toBeInViewport({ ratio: 1 });
    const photo = (await page.getByTestId("spot-photo").boundingBox())!;
    expect(photo.height).toBeGreaterThanOrEqual(220);
    expect(photo.y + photo.height).toBeLessThanOrEqual(size.height);
    expect((await lock.boundingBox())!.x).toBeGreaterThanOrEqual(photo.x + photo.width);
    const square = page.getByRole("button", { name: "Row 2, column 3", exact: true });
    expect((await square.boundingBox())!.width).toBeGreaterThanOrEqual(30);

    await square.click();
    await page.getByRole("button", { name: "Lock in row 2, column 3" }).click();
    // Atlas's map stays as big, clear of the answer's card.
    const next = page.getByRole("button", { name: "Next photo" });
    await expect(next).toBeInViewport({ ratio: 1 });
    expect((await page.getByTestId("spot-photo").boundingBox())!.height).toBeCloseTo(
      photo.height,
      0,
    );
    const card = (await page.getByRole("region").filter({ has: next }).boundingBox())!;
    expect(card.x).toBeGreaterThanOrEqual(photo.x + photo.width);
    await next.click();
    await expect(page.getByText("Photo 2 of 5", { exact: true })).toBeVisible();
    await expect(lock).toBeInViewport({ ratio: 1 });
  });
}

// Stacked under the names, Push your luck's and Photo by photo's photo had no height at all, and
// Name the country's and Close-up's was a 52px strip.
for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} the games that name a photo show it beside the names, at full height`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    for (const [path, photoId, optionId, options] of [
      ["push-your-luck", "luck-photo", "luck-continent", 6],
      ["photo-by-photo", "pbp-photo", "pbp-option", 4],
      ["name-country", "name-photo", "name-option", 4],
      ["close-up", "close-frame", "close-option", 4],
    ] as const) {
      await page.goto(`./${path}`);
      await expect(page.getByTestId(`${optionId}-1`), path).toBeEnabled();
      const photo = (await page.getByTestId(photoId).boundingBox())!;
      expect(photo.height, path).toBeCloseTo(size.height, 0);
      expect(photo.width, path).toBeGreaterThanOrEqual(240);
      for (let n = 1; n <= options; n++) {
        const option = page.getByTestId(`${optionId}-${n}`);
        await expect(option, path).toBeInViewport({ ratio: 1 });
        expect((await option.boundingBox())!.x, path).toBeGreaterThanOrEqual(photo.x + photo.width);
      }
    }
  });

  test(`at ${size.width}×${size.height} Photo by photo's verdict and Next are both in sight, its photo still there`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto("./photo-by-photo");
    await page.getByTestId("pbp-option-1").click();
    const next = page.getByRole("button", { name: "Next country" });
    await expect(next).toBeInViewport({ ratio: 1 });
    const verdict = (await page.getByRole("heading", { level: 2 }).boundingBox())!;
    expect(verdict.y + verdict.height).toBeLessThanOrEqual((await next.boundingBox())!.y);
    // The rest of the card and the names scroll into reach, past a photo that stays where it is.
    await page.getByTestId("pbp-option-4").scrollIntoViewIfNeeded();
    await expect(page.getByTestId("pbp-option-4")).toBeInViewport({ ratio: 1 });
    expect(Math.abs((await page.getByTestId("pbp-photo").boundingBox())!.y)).toBeLessThanOrEqual(1);
  });

  test(`at ${size.width}×${size.height} Name the country's and Close-up's verdicts keep the way on in sight`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const verdict = page.getByRole("heading", { level: 2 });
    for (const [path, optionId, onward] of [
      ["name-country", "name-option", /^(Next photo|Start a new run)$/],
      ["close-up", "close-option", /^Next photo$/],
    ] as const) {
      await page.goto(`./${path}`);
      // One name settles Name the country; Close-up gives three tries at its four.
      const stage = page.locator("main");
      for (let n = 1; n <= 3; n++) {
        if ((await stage.getAttribute("data-phase")) === "revealed") break;
        await page.getByTestId(`${optionId}-${n}`).click();
      }
      const next = page.getByRole("button", { name: onward });
      await expect(next, path).toBeInViewport({ ratio: 1 });
      const said = (await verdict.boundingBox())!;
      expect(said.y, path).toBeGreaterThanOrEqual(0);
      expect(said.y + said.height, path).toBeLessThanOrEqual((await next.boundingBox())!.y);
    }
  });
}

// One photo over a row of answer buttons: stacked, the buttons left it 59 to 132px of a small phone,
// and the answer's card then covered that.
const BUTTON_GAMES = [
  ["equator", "lat-photo", "How far from the equator"],
  ["to-the-sea", "sea-photo", "How far from the sea"],
  ["on-the-ground", "ground-photo", "Land covers"],
  ["which-climate", "climate-photo", "Climates"],
  ["trust-atlas", "trust-photo", "Your call"],
] as const;

for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} the games answered with a button set them, then the answer, beside a full-height photo`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(size);
    for (const [path, photoId, group] of BUTTON_GAMES) {
      await page.goto(`./${path}`);
      const buttons = page.getByRole("group", { name: group }).getByRole("button");
      await expect(buttons.first(), path).toBeEnabled();
      const frame = page.getByTestId(photoId);
      const photo = (await frame.boundingBox())!;
      expect(photo.height, path).toBeCloseTo(size.height, 0);
      expect(photo.width, path).toBeGreaterThanOrEqual(240);
      for (const button of await buttons.all()) {
        await expect(button, path).toBeInViewport({ ratio: 1 });
        expect((await button.boundingBox())!.x, path).toBeGreaterThanOrEqual(photo.x + photo.width);
      }
      // The wordmark stops short of the header's buttons in so narrow a column.
      const name = (await page.getByRole("link", { name: "Whereabout" }).boundingBox())!;
      const games = (await page.getByRole("button", { name: "Games" }).boundingBox())!;
      expect(name.x + name.width, path).toBeLessThanOrEqual(games.x);

      await buttons.first().click();
      const next = page.getByRole("button", { name: "Next photo" });
      await expect(next, path).toBeInViewport({ ratio: 1 });
      const onward = (await next.boundingBox())!;
      const verdict = (await page.getByRole("heading", { level: 2 }).boundingBox())!;
      expect(verdict.x, path).toBeGreaterThanOrEqual(photo.x + photo.width);
      expect(verdict.y, path).toBeGreaterThanOrEqual(0);
      expect(verdict.y + verdict.height, path).toBeLessThanOrEqual(onward.y);
      // The rest of the card scrolls into reach above Next, past a photo that stays where it is.
      const tally = page.getByText(/Atlas this game: |So far: you /);
      await page.locator("main").evaluate((el) => el.scrollTo(0, el.scrollHeight));
      const said = (await tally.boundingBox())!;
      expect(said.y, path).toBeGreaterThanOrEqual(0);
      expect(said.y + said.height, path).toBeLessThanOrEqual((await next.boundingBox())!.y);
      // Within the half pixel a scrolled column's rounded height can leave it.
      expect(Math.abs((await frame.boundingBox())!.y - photo.y), path).toBeLessThan(1);

      await next.click();
      await expect(buttons.first(), path).toBeInViewport({ ratio: 1 });
    }
  });
}

// These games are runs to the first miss, whose card is the tallest: it adds the run's tally
// and has two or three ways on, where every other card has only Next photo.
const RUN_GAMES = [
  ["north-or-south", "hemi-photo", "hemi-south", "Start a new run", "Challenge a friend"],
  ["east-or-west", "ew-photo", "ew-west", "Start a new run", "Challenge a friend"],
  ["four-corners", "fc-photo", "fc-sw", "Start a new run", "Challenge a friend"],
  ["four-corners/daily", "fc-photo", "fc-sw", "Share today's run", "Play a free run"],
  ["left-right", "side-photo", "side-left", "Start a new run", "Challenge a friend"],
  ["left-right/daily", "side-photo", "side-left", "Share today's run", "Play a free run"],
] as const;

for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} the games played to the first miss set their calls, then the answer and every way on, beside a full-height photo`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(size);
    for (const [path, photoId, call, first, last] of RUN_GAMES) {
      await page.goto(`./${path}`);
      const mine = page.getByTestId(call);
      await expect(mine, path).toBeEnabled();
      const frame = page.getByTestId(photoId);
      const photo = (await frame.boundingBox())!;
      expect(photo.height, path).toBeCloseTo(size.height, 0);
      expect(photo.width, path).toBeGreaterThanOrEqual(240);
      for (const button of await page.getByRole("group").getByRole("button").all()) {
        await expect(button, path).toBeInViewport({ ratio: 1 });
        expect((await button.boundingBox())!.x, path).toBeGreaterThanOrEqual(photo.x + photo.width);
      }
      const name = (await page.getByRole("link", { name: "Whereabout" }).boundingBox())!;
      const games = (await page.getByRole("button", { name: "Games" }).boundingBox())!;
      expect(name.x + name.width, path).toBeLessThanOrEqual(games.x);

      // The same call until it misses: each answer keeps its verdict and its way on in sight.
      const verdict = page.getByRole("heading", { level: 2 });
      for (;;) {
        await expect(mine, path).toBeEnabled();
        await mine.click();
        await expect(verdict, path).toHaveText(/^(Right|Correct|Wrong)$/);
        const missed = (await verdict.textContent()) === "Wrong";
        const onward = page.getByRole("button", { name: missed ? first : "Next photo" });
        await expect(onward, path).toBeInViewport({ ratio: 1 });
        const said = (await verdict.boundingBox())!;
        expect(said.x, path).toBeGreaterThanOrEqual(photo.x + photo.width);
        expect(said.y, path).toBeGreaterThanOrEqual(0);
        expect(said.y + said.height, path).toBeLessThanOrEqual((await onward.boundingBox())!.y);
        if (missed) break;
        await onward.click();
      }

      // The rest scrolls into reach, past a photo that stays where it is.
      const main = page.locator("main");
      await main.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      for (const way of [first, last]) {
        const found = page
          .getByRole("button", { name: way })
          .or(page.getByRole("link", { name: way }));
        await expect(found, path).toBeInViewport({ ratio: 1 });
        const box = (await found.boundingBox())!;
        expect(box.x, path).toBeGreaterThanOrEqual(photo.x + photo.width);
        expect(box.x + box.width, path).toBeLessThanOrEqual(size.width);
      }
      expect(Math.abs((await frame.boundingBox())!.y - photo.y), path).toBeLessThan(1);
      expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth), path).toBe(0);
    }
  });
}

test("held sideways, Left or right?'s photo is swiped over its buttons without scrolling them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.goto("./left-right");
  await expect(page.getByTestId("side-right")).toBeEnabled();
  const photo = (await page.getByTestId("side-photo").boundingBox())!;
  const y = photo.y + photo.height / 2;
  await page.mouse.move(photo.x + 40, y);
  await page.mouse.down();
  await page.mouse.move(photo.x + 240, y, { steps: 5 });
  // Mid-swipe the photo is tilted: its corners are past the screen, and nothing scrolls to them.
  const main = page.locator("main");
  expect((await page.getByTestId("side-photo").boundingBox())!.height).toBeGreaterThan(320);
  expect(await main.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
  expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.mouse.up();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(/^(Correct|Wrong)$/);
});

/** The right answer to the clue the photo on screen asks, as its button's test id. */
async function clueAnswer(page: Page) {
  const photo = page.getByTestId("clue-photo");
  await expect(photo).toHaveAttribute("data-photo", /.+/);
  const clue = await photo.getAttribute("data-clue");
  const p = CLUES.get((await photo.getAttribute("data-photo"))!)!;
  const truth =
    clue === "road"
      ? p.drivingSide
      : clue === "climate"
        ? p.climateGroup
        : clue === "continent"
          ? continentOf(p.country)
          : p.landCover;
  return `clue-${truth}`;
}

for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} Clue mix sets each clue's answers, then the verdict, beside a full-height photo`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    for (const [path, first, last] of [
      ["clue-mix", "Start a new run", "Challenge a friend"],
      ["clue-mix/daily", "Share today's run", "Play a free run"],
    ]) {
      await page.goto(`./${path}`);
      const answers = page.getByRole("group").getByRole("button");
      const verdict = page.getByRole("heading", { level: 2 });
      const frame = page.getByTestId("clue-photo");
      // All four clues answered right, then a miss on the fifth.
      for (let step = 0; step < 5; step++) {
        await expect(answers.first(), path).toBeEnabled();
        const right = await clueAnswer(page);
        const photo = (await frame.boundingBox())!;
        expect(photo.height, path).toBeCloseTo(size.height, 0);
        expect(photo.width, path).toBeGreaterThanOrEqual(240);
        const wrong: string[] = [];
        for (const button of await answers.all()) {
          await expect(button, path).toBeInViewport({ ratio: 1 });
          expect((await button.boundingBox())!.x, path).toBeGreaterThanOrEqual(
            photo.x + photo.width,
          );
          expect(await button.evaluate((el) => el.scrollWidth - el.clientWidth), path).toBe(0);
          const id = (await button.getAttribute("data-testid"))!;
          if (id !== right) wrong.push(id);
        }
        const miss = step === 4;
        await page.getByTestId(miss ? wrong[0] : right).click();
        await expect(verdict, path).toHaveText(miss ? "Wrong" : "Correct");
        const onward = page.getByRole("button", { name: miss ? first : "Next photo" });
        await expect(onward, path).toBeInViewport({ ratio: 1 });
        const said = (await verdict.boundingBox())!;
        expect(said.x, path).toBeGreaterThanOrEqual(photo.x + photo.width);
        expect(said.y, path).toBeGreaterThanOrEqual(0);
        expect(said.y + said.height, path).toBeLessThanOrEqual((await onward.boundingBox())!.y);
        if (!miss) await onward.click();
      }

      const main = page.locator("main");
      await main.evaluate((el) => el.scrollTo(0, el.scrollHeight));
      const rest = page
        .getByRole("button", { name: last })
        .or(page.getByRole("link", { name: last }));
      await expect(rest, path).toBeInViewport({ ratio: 1 });
      expect(Math.abs((await frame.boundingBox())!.y), path).toBeLessThan(1);
      expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth), path).toBe(0);
    }
  });
}

// Four photos to choose from, two by two: under the score and the question each was a strip 80px
// tall, and the answer's card then covered two of them.
for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} Find the country and Next door set the question, then the answer, beside four tall photos`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    for (const [path, ask, atlas] of [
      ["find-country", "find-target", "find-atlas"],
      ["next-door", "next-door-ask", "next-door-atlas"],
    ] as const) {
      await page.goto(`./${path}`);
      const pick = page.getByRole("button", { name: "Photo 2", exact: true });
      await expect(pick, path).toBeEnabled();
      await expect(page.locator("[data-photo]"), path).toHaveCount(4);
      const photos = await page.locator("[data-photo]").all();
      const edges: number[] = [];
      for (const photo of photos) {
        await expect(photo, path).toBeInViewport({ ratio: 1 });
        const box = (await photo.boundingBox())!;
        expect(box.height, path).toBeGreaterThanOrEqual(145);
        expect(box.width, path).toBeGreaterThanOrEqual(140);
        edges.push(box.x + box.width);
      }
      const edge = Math.max(...edges);
      await expect(page.getByTestId(ask), path).toBeInViewport({ ratio: 1 });
      // The question and the header's buttons and score all fit the column.
      for (const el of [
        page.getByTestId(ask),
        ...(await page.locator("header :is(a, button, dl)").all()),
      ]) {
        const box = (await el.boundingBox())!;
        expect(box.x, path).toBeGreaterThanOrEqual(edge);
        expect(box.x + box.width, path).toBeLessThanOrEqual(size.width);
      }

      await pick.click();
      const next = page.getByRole("button", { name: "Next round" });
      await expect(next, path).toBeInViewport({ ratio: 1 });
      const onward = (await next.boundingBox())!;
      const verdict = (await page.getByRole("heading", { level: 2 }).boundingBox())!;
      expect(verdict.x, path).toBeGreaterThanOrEqual(edge);
      expect(verdict.y, path).toBeGreaterThanOrEqual(0);
      expect(verdict.y + verdict.height, path).toBeLessThanOrEqual(onward.y);
      // The rest of the answer scrolls into reach above Next, past photos that stay where they are.
      await page.locator("main").evaluate((el) => el.scrollTo(0, el.scrollHeight));
      const said = (await page.getByTestId(atlas).boundingBox())!;
      expect(said.y, path).toBeGreaterThanOrEqual(0);
      expect(said.y + said.height, path).toBeLessThanOrEqual((await next.boundingBox())!.y);
      for (const photo of photos) await expect(photo, path).toBeInViewport({ ratio: 1 });

      await next.click();
      await expect(page.getByTestId(ask), path).toBeInViewport({ ratio: 1 });
    }
  });
}

// Odd one out has the same four photos, but runs to the first miss: its last card adds the run's
// tally and a second way on.
for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} Odd one out sets the answer, and the run's end, beside four tall photos`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    for (const [path, first, last] of [
      ["odd-one-out", "Start a new run", "Challenge a friend"],
      ["odd-one-out/daily", "Share today's run", "Play a free run"],
    ]) {
      await page.goto(`./${path}`);
      const main = page.locator("main");
      const verdict = page.getByRole("heading", { level: 2 });
      const tiles = [1, 2, 3, 4].map((n) => page.getByTestId(`odd-photo-${n}`));
      const tap = (n: number) =>
        page.getByRole("button", { name: `Photo ${n} is the odd one out` });
      // One quad answered right, then a miss.
      for (const miss of [false, true]) {
        await expect(tap(1), path).toBeEnabled();
        const edges: number[] = [];
        const continents: string[] = [];
        for (const tile of tiles) {
          await expect(tile, path).toBeInViewport({ ratio: 1 });
          const box = (await tile.boundingBox())!;
          expect(box.height, path).toBeGreaterThanOrEqual(145);
          expect(box.width, path).toBeGreaterThanOrEqual(140);
          edges.push(box.x + box.width);
          continents.push(continentOf(CLUES.get((await tile.getAttribute("data-photo"))!)!.country)!);
        }
        const edge = Math.max(...edges);
        for (const el of [
          page.getByText(/three photos share a continent/),
          ...(await page.locator("header :is(a, button, dl)").all()),
        ]) {
          await expect(el, path).toBeInViewport({ ratio: 1 });
          const box = (await el.boundingBox())!;
          expect(box.x, path).toBeGreaterThanOrEqual(edge);
          expect(box.x + box.width, path).toBeLessThanOrEqual(size.width);
        }

        const odd = continents.findIndex((c) => continents.filter((d) => d === c).length === 1) + 1;
        await tap(miss ? (odd % 4) + 1 : odd).click();
        await expect(verdict, path).toHaveText(miss ? "Wrong" : "Right");
        const onward = page.getByRole("button", { name: miss ? first : "Next four" });
        await expect(onward, path).toBeInViewport({ ratio: 1 });
        const said = (await verdict.boundingBox())!;
        expect(said.x, path).toBeGreaterThanOrEqual(edge);
        expect(said.y, path).toBeGreaterThanOrEqual(0);
        expect(said.y + said.height, path).toBeLessThanOrEqual((await onward.boundingBox())!.y);

        // The rest of the answer scrolls into reach, past photos that stay where they are.
        await main.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        for (const tile of tiles) await expect(tile, path).toBeInViewport({ ratio: 1 });
        expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth), path).toBe(0);
        if (!miss) await onward.click();
      }
      const rest = page
        .getByRole("button", { name: last })
        .or(page.getByRole("link", { name: last }));
      await expect(rest, path).toBeInViewport({ ratio: 1 });
    }
  });
}

// Match up's places came after its photos down the page, so sideways no photo was on screen with
// the places it could go to, and Lock in was a scroll further on.
for (const size of [
  { width: 568, height: 320 },
  { width: 740, height: 360 },
  { width: 844, height: 390 },
]) {
  test(`at ${size.width}×${size.height} Match up shows its five photos, their places and Lock in together`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    for (const path of ["match-up", "match-up/daily"]) {
      await page.goto(`./${path}`);
      const photo = (n: number) => page.getByRole("button", { name: `Photo ${n}`, exact: true });
      const places = page.getByTestId("match-place");
      const lock = page.getByRole("button", { name: "Lock in" });
      const main = page.locator("main");
      await expect(photo(5), path).toBeEnabled();
      await expect(places, path).toHaveCount(5);

      let edge = 0;
      for (let n = 1; n <= 5; n++) {
        await expect(photo(n), path).toBeInViewport({ ratio: 1 });
        const box = (await photo(n).boundingBox())!;
        expect(box.height, path).toBeGreaterThanOrEqual(75);
        expect(box.width, path).toBeGreaterThanOrEqual(120);
        edge = Math.max(edge, box.x + box.width);
      }
      // Lock in takes the sixth cell: level with the fifth photo, right of it, over none of them.
      await expect(lock, path).toBeInViewport({ ratio: 1 });
      const fifth = (await photo(5).boundingBox())!;
      const cell = (await lock.boundingBox())!;
      expect(cell.x, path).toBeGreaterThanOrEqual(fifth.x + fifth.width);
      expect(cell.x + cell.width, path).toBeLessThanOrEqual(edge + 3);
      const fourth = (await photo(4).boundingBox())!;
      expect(cell.y, path).toBeGreaterThanOrEqual(fourth.y + fourth.height);
      await expect(places.first(), path).toBeInViewport({ ratio: 1 });

      // Pairing all five never moves the photos, even where long names make the places scroll.
      for (let n = 1; n <= 5; n++) {
        await photo(n).click();
        await places.nth(n - 1).click();
        await expect(places.nth(n - 1), path).toBeInViewport({ ratio: 1 });
        await expect(places.nth(n - 1), path).toHaveAccessibleName(new RegExp(`Photo ${n}$`));
        expect((await places.nth(n - 1).boundingBox())!.x, path).toBeGreaterThanOrEqual(edge);
      }
      expect((await photo(1).boundingBox())!.y, path).toBeGreaterThanOrEqual(0);
      expect(await main.evaluate((el) => el.scrollHeight - el.clientHeight), path).toBe(0);
      expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth), path).toBe(0);

      // The verdict and the way on are in sight at once, and stay there down to the fifth answer.
      await lock.click();
      const verdict = page.getByRole("heading", { name: /of 5 right|Every pair right/ });
      const next = page.getByRole("button", { name: "Next board" });
      await page.getByTestId("match-answer").last().scrollIntoViewIfNeeded();
      for (const el of [verdict, next, page.getByTestId("match-answer").last()]) {
        await expect(el, path).toBeInViewport({ ratio: 1 });
      }
      await next.click();
      await expect(photo(1), path).toBeInViewport({ ratio: 1 });
      await expect(places.first(), path).toBeInViewport({ ratio: 1 });
    }
  });
}
