import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; lat: number; lng: number }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const PLACE = new Map(CATALOG.map((p) => [p.id, p]));
const ROUNDS = 8;

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** Great-circle distance in km, as the game measures it. */
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Which photo (1 to 3) on screen was taken nearest the first, from the catalog. */
async function answerOnScreen(page: Page): Promise<number> {
  const anchor = PLACE.get(
    (await page.getByTestId("next-door-anchor").getAttribute("data-photo"))!,
  )!;
  const ids = await Promise.all(
    [1, 2, 3].map((n) => page.getByTestId(`next-door-photo-${n}`).getAttribute("data-photo")),
  );
  const away = ids.map((id) => km(anchor, PLACE.get(id!)!));
  const sorted = [...away].sort((a, b) => a - b);
  // The nearest is clearly nearest: half as far again, and 300 km closer.
  expect(sorted[1]).toBeGreaterThanOrEqual(sorted[0] * 1.5);
  expect(sorted[1] - sorted[0]).toBeGreaterThanOrEqual(300);
  return away.indexOf(sorted[0]) + 1;
}

/** Everything in `locator` sits inside the viewport. */
async function expectOnScreen(page: Page, locator: Locator) {
  const { width, height } = page.viewportSize()!;
  const box = (await locator.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
}

test("Next door opens from the Games menu and plays eight rounds to a best", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./further-north");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /Next door/ }).click();
  await expect(page).toHaveURL(/\/next-door\/?$/);
  await expect(page.getByText(`Next door: round 1 of ${ROUNDS}`)).toBeVisible();
  await expect(page.getByTestId("next-door-ask")).toHaveText(
    "Which photo was taken nearest to this one?",
  );

  for (const photo of [
    page.getByTestId("next-door-anchor"),
    ...[1, 2, 3].map((n) => page.getByTestId(`next-door-photo-${n}`)),
  ]) {
    const box = (await photo.boundingBox())!;
    expect(box.height).toBeGreaterThan(80);
    await expectOnScreen(page, photo);
  }

  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  let right = 0;
  for (let i = 0; i < ROUNDS; i++) {
    await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    const answer = await answerOnScreen(page);
    // Every other round is tapped wrong on purpose; the rest by the number keys.
    const wrong = i % 2 === 1;
    if (wrong) {
      await page.getByRole("button", { name: `Photo ${answer === 1 ? 2 : 1}` }).click();
    } else {
      await page.keyboard.press(String(answer));
      right++;
    }
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Further off" : "Next door");
    await expectOnScreen(page, card);
    await expect(page.getByTestId("next-door-truth")).toContainText(`Photo ${answer} was taken`);
    await expect(page.getByTestId("next-door-atlas")).toContainText("Atlas");
    await expect(page.getByTestId(`next-door-photo-${answer}`)).toHaveAttribute(
      "data-answer",
      "true",
    );
    await expect(page.getByTestId("next-door-away")).toHaveCount(3);
    await page.keyboard.press("Enter");
  }

  await expect(
    page.getByRole("heading", { name: `${right} of ${ROUNDS} rounds right` }),
  ).toBeVisible();
  await expect(page.getByTestId("next-door-best")).toHaveText("That's your new best!");
  expect(await page.evaluate(() => localStorage.getItem("whereabout:next-door-best"))).toBe(
    String(right),
  );

  // The Games menu shows the best on Next door's card.
  await page.getByRole("button", { name: "Play again" }).click();
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByText(`Best: ${right} of ${ROUNDS} right`)).toBeVisible();
  expect(errors).toEqual([]);
});

test("on a 320px phone the photo, all three to pick from and the answer fit without scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./next-door");
  await expect(page.getByRole("button", { name: "Photo 3" })).toBeEnabled();
  await expectOnScreen(page, page.getByTestId("next-door-ask"));
  await expectOnScreen(page, page.getByTestId("next-door-anchor"));
  for (const n of [1, 2, 3]) await expectOnScreen(page, page.getByTestId(`next-door-photo-${n}`));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Photo 2" }).click();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  await expectOnScreen(page, card);
  await expectOnScreen(page, card.getByRole("button", { name: "Next round" }));
});

test("today's Next door deals the day once, keeps each tap through a reload, and shares squares", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const ready = () => expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
  const roundOnScreen = async () =>
    Promise.all(
      ["next-door-anchor", ...[1, 2, 3].map((n) => `next-door-photo-${n}`)].map((id) =>
        page.getByTestId(id).getAttribute("data-photo"),
      ),
    );

  // The free game links to today's.
  await page.goto("./next-door");
  await ready();
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/next-door\/daily\/?$/, { timeout: 20_000 });
  await ready();
  const first = await roundOnScreen();

  // Everyone on one day gets the same rounds: a fresh player is dealt the same first round.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready();
  expect(await roundOnScreen()).toEqual(first);

  // Round 1 right; once tapped, a reload can't take it back.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  await page.keyboard.press(String(await answerOnScreen(page)));
  await expect(card.getByRole("heading")).toHaveText("Next door");
  await page.reload();
  await expect(page.getByText(`Next door today: round 2 of ${ROUNDS}`)).toBeVisible();
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);

  // The rest: round 2 wrong, the others right.
  for (let i = 2; i <= ROUNDS; i++) {
    await ready();
    const answer = await answerOnScreen(page);
    const tap = i === 2 ? (answer === 1 ? 2 : 1) : answer;
    await page.getByRole("button", { name: `Photo ${tap}` }).click();
    await expect(card.getByRole("heading")).toHaveText(i === 2 ? "Further off" : "Next door");
    await card
      .getByRole("button", { name: i === ROUNDS ? "See how you did" : "Next round" })
      .click();
  }

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(`${ROUNDS - 1} of ${ROUNDS} rounds right`);
  await page.reload();
  await expect(heading).toHaveText(`${ROUNDS - 1} of ${ROUNDS} rounds right`);
  await expect(page.getByText(/The next game is dealt in/)).toBeVisible();

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });
  await page.getByRole("button", { name: "Share today's game" }).click();
  await expect(page.getByText("Result copied. Paste it anywhere.")).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  expect(sent).toMatch(
    new RegExp(
      `^Whereabout · Next door · ${today}\\n🏘️ ${ROUNDS - 1} of ${ROUNDS}\\n🟩🟥${"🟩".repeat(ROUNDS - 2)}\\n`,
    ),
  );
  expect(sent).toMatch(/\/whereabout\/next-door\/daily\/?$/);
  expect(await page.evaluate(() => localStorage.getItem("whereabout:next-door-best"))).toBe(null);

  // The result fits a 320px phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole("button", { name: "Share today's game" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test("today's Next door fits a 320px phone, its link to free games on screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./next-door/daily");
  await expect(page.getByRole("button", { name: "Photo 3" })).toBeEnabled();
  await expectOnScreen(page, page.getByRole("link", { name: "Free games" }));
  await expectOnScreen(page, page.getByTestId("next-door-ask"));
  await expectOnScreen(page, page.getByTestId("next-door-anchor"));
  for (const n of [1, 2, 3]) await expectOnScreen(page, page.getByTestId(`next-door-photo-${n}`));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("a Next door challenge link deals a friend the same rounds, with the sender's tap after theirs", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const useClipboard = (p: Page) =>
    p.evaluate(() => {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
        },
        configurable: true,
      });
    });
  const sentText = (p: Page) => p.evaluate(() => (window as unknown as { sent: string }).sent);
  const roundOnScreen = async (p: Page) => [
    (await p.getByTestId("next-door-anchor").getAttribute("data-photo"))!,
    ...(await Promise.all(
      [1, 2, 3].map(
        async (n) => (await p.getByTestId(`next-door-photo-${n}`).getAttribute("data-photo"))!,
      ),
    )),
  ];
  const cardOf = (p: Page) => p.getByRole("region").filter({ has: p.getByRole("heading") });

  // The sender taps photo 1 every round.
  await page.goto("./next-door");
  const dealt: string[] = [];
  let senderRight = 0;
  for (let i = 0; i < ROUNDS; i++) {
    await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    dealt.push(...(await roundOnScreen(page)));
    if ((await answerOnScreen(page)) === 1) senderRight++;
    await page.keyboard.press("1");
    await cardOf(page)
      .getByRole("button", { name: i === ROUNDS - 1 ? "See how you did" : "Next round" })
      .click();
  }
  await useClipboard(page);
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(page.getByText(/^Challenge link copied/)).toBeVisible();
  const link = (await sentText(page)).split("\n").at(-1)!;
  expect(link).toMatch(
    new RegExp(`/whereabout/next-door/?\\?challenge=${dealt.join("\\.")}_1{${ROUNDS}}$`),
  );

  // The friend, in a browser of their own on a small phone, gets the same rounds and finds every
  // neighbour; the sender's tap shows only after theirs.
  const friend = await browser.newPage({ viewport: { width: 320, height: 568 } });
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  await friend.goto(link);
  await expect(friend.getByTestId("next-door-challenge")).toBeVisible();
  let theirs = 0;
  for (let i = 0; i < ROUNDS; i++) {
    await expect(friend.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    expect(await roundOnScreen(friend)).toEqual(dealt.slice(4 * i, 4 * i + 4));
    await expect(friend.getByTestId("next-door-friend-score")).toHaveText(String(theirs));
    await expect(friend.getByTestId("next-door-friend")).toHaveCount(0);
    if (i === 0) {
      // The challenge's extra line still leaves every photo on a 320px screen.
      await expectOnScreen(friend, friend.getByTestId("next-door-anchor"));
      for (const n of [1, 2, 3]) {
        await expectOnScreen(friend, friend.getByTestId(`next-door-photo-${n}`));
      }
    }
    const answer = await answerOnScreen(friend);
    await friend.keyboard.press(String(answer));
    await expect(cardOf(friend).getByTestId("next-door-friend")).toHaveText(
      `Friend: tapped photo 1: ${answer === 1 ? "right" : "wrong"}.`,
    );
    if (answer === 1) theirs++;
    await cardOf(friend)
      .getByRole("button", { name: i === ROUNDS - 1 ? "See how you did" : "Next round" })
      .click();
  }
  expect(theirs).toBe(senderRight);
  await expect(friend.getByTestId("next-door-challenge-line")).toHaveText(
    senderRight === ROUNDS
      ? `A dead heat: you both found ${ROUNDS}.`
      : `You beat your friend's ${senderRight} by ${ROUNDS - senderRight}.`,
  );
  await expect(friend.getByRole("button", { name: "Share head to head" })).toBeVisible();
  await useClipboard(friend);
  await friend.getByRole("button", { name: "Send yours back" }).click();
  await expect(friend.getByText(/^Challenge link copied/)).toBeVisible();
  const back = await sentText(friend);
  expect(back.split("\n")[0]).toMatch(`Next door: ${ROUNDS} of ${ROUNDS} neighbours found.`);
  expect(back).toMatch(new RegExp(`\\?challenge=${dealt.join("\\.")}_[1-3]{${ROUNDS}}$`));
  expect(await friend.evaluate(() => localStorage.getItem("whereabout:next-door-best"))).toBeNull();
  // The end with both rows of taps and its buttons fits the 320px phone.
  expect(await friend.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    320,
  );
  await friend.close();
  expect(errors).toEqual([]);
});

test("a broken Next door challenge says so and deals a fresh game", async ({ page }) => {
  await page.goto("./next-door?challenge=wm001.wm002_1");
  await expect(
    page.getByText("That challenge link was cut short, so here's a fresh game instead."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
  await expect(page.getByTestId("next-door-challenge")).toHaveCount(0);
  await expect(page).toHaveURL(/\/next-door\/?$/);
});

test("each round counts once on Your map's sense of distance, banded by how far the neighbour was", async ({
  page,
}) => {
  await page.goto("./next-door");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // Round 1 tapped right, round 2 tapped wrong; note how far each round's neighbour was.
  const bands: string[] = [];
  for (const wrong of [false, true]) {
    await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    const answer = await answerOnScreen(page);
    const anchor = PLACE.get(
      (await page.getByTestId("next-door-anchor").getAttribute("data-photo"))!,
    )!;
    const near = PLACE.get(
      (await page.getByTestId(`next-door-photo-${answer}`).getAttribute("data-photo"))!,
    )!;
    const d = Math.round(km(anchor, near));
    bands.push(d < 300 ? "near" : d < 1000 ? "middle" : "far");
    await page.keyboard.press(String(wrong ? (answer === 1 ? 2 : 1) : answer));
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Further off" : "Next door");
    await page.keyboard.press("Enter");
  }

  await page.goto("./map");
  const section = page.getByTestId("next-door-sense");
  await expect(section.getByRole("heading", { name: "Your sense of distance" })).toBeVisible();
  await expect(page.getByTestId("next-door-sense-line")).toContainText(
    "Over 2 rounds you found the neighbour 1 time (50%)",
  );
  const shown = await page
    .getByTestId("next-door-band")
    .evaluateAll((els) =>
      els.map((e) => [e.getAttribute("data-band"), Number(e.getAttribute("data-rounds"))]),
    );
  const expected = ["near", "middle", "far"]
    .map((b): [string, number] => [b, bands.filter((x) => x === b).length])
    .filter(([, n]) => n > 0);
  expect(shown).toEqual(expected);
  // A reload counts nothing again, and the section fits the page.
  await page.reload();
  await expect(page.getByTestId("next-door-sense-line")).toContainText("Over 2 rounds");
  await section.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("a perfect game from Stamps earns Good neighbour, and its rounds count toward Surveyor", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Next door", level: 2 })).toBeVisible();
  await expect(page.getByTestId("stamp-next-door-good-neighbour")).toHaveAttribute(
    "data-earned",
    "false",
  );
  await expect(page.getByTestId("stamp-next-door-good-neighbour-progress")).toHaveText(
    "0 of 8 neighbours found",
  );
  await expect(page.getByTestId("stamp-next-door-surveyor-progress")).toHaveText(
    "0 of 40 rounds played",
  );

  await page
    .getByTestId("stamps-next-door-intro")
    .getByRole("link", { name: "Next door", exact: true })
    .click();
  await expect(page).toHaveURL(/\/next-door\/?$/);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let i = 0; i < ROUNDS; i++) {
    await expect(page.getByText(`Next door: round ${i + 1} of ${ROUNDS}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    await page.keyboard.press(String(await answerOnScreen(page)));
    await expect(card.getByRole("heading")).toHaveText("Next door");
    await page.keyboard.press("Enter");
  }
  await expect(
    page.getByRole("heading", { name: `${ROUNDS} of ${ROUNDS} rounds right` }),
  ).toBeVisible();

  await page.goto("./stamps");
  await expect(page.getByTestId("stamp-next-door-good-neighbour")).toHaveAttribute(
    "data-earned",
    "true",
  );
  await expect(page.getByTestId("stamp-next-door-surveyor-progress")).toHaveText(
    `${ROUNDS} of 40 rounds played`,
  );
  await expect(page.getByTestId("stamp-next-door-surveyor")).toContainText(
    /So far, on the \d+ Atlas played, you found \d+, Atlas \d+/,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  expect(errors).toEqual([]);
});
