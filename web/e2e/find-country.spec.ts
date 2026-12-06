import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; country: string }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const COUNTRY = new Map(CATALOG.map((p) => [p.id, p.country.toUpperCase()]));
const ROUNDS = 8;

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** Which photo (1 to 4) on screen was taken in the country named, from the catalog. */
async function answerOnScreen(page: Page): Promise<number> {
  const target = await page.getByTestId("find-target").getAttribute("data-country");
  const ids = await Promise.all(
    [1, 2, 3, 4].map((n) => page.getByTestId(`find-photo-${n}`).getAttribute("data-photo")),
  );
  const where = ids.map((id) => COUNTRY.get(id!));
  expect(where.filter((c) => c === target)).toHaveLength(1);
  expect(new Set(where).size).toBe(4);
  return where.indexOf(target!) + 1;
}

/** Everything in `locator` sits inside the viewport. */
async function expectOnScreen(page: Page, locator: Locator) {
  const { width, height } = page.viewportSize()!;
  const box = (await locator.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
}

test("Find the country opens from the Games menu and plays eight rounds to a best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./further-north");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /Find the country/ }).click();
  await expect(page).toHaveURL(/\/find-country\/?$/);
  await expect(page.getByText(`Find the country: round 1 of ${ROUNDS}`)).toBeVisible();
  await expect(page.getByTestId("find-target")).toHaveText(/^Which photo was taken in .+\?$/);

  for (const n of [1, 2, 3, 4]) {
    const photo = page.getByTestId(`find-photo-${n}`);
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
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Not that one" : "Found it");
    await expectOnScreen(page, card);
    await expect(page.getByTestId("find-atlas")).toContainText("Atlas");
    await expect(page.getByTestId(`find-photo-${answer}`)).toHaveAttribute("data-answer", "true");
    await page.keyboard.press("Enter");
  }

  await expect(
    page.getByRole("heading", { name: `${right} of ${ROUNDS} rounds found` }),
  ).toBeVisible();
  await expect(page.getByTestId("find-best")).toHaveText("That's your new best!");
  expect(await page.evaluate(() => localStorage.getItem("whereabout:find-country-best"))).toBe(
    String(right),
  );

  // The Games menu shows the best on Find the country's card.
  await page.getByRole("button", { name: "Play again" }).click();
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByText(`Best: ${right} of ${ROUNDS} found`)).toBeVisible();
  expect(errors).toEqual([]);
});

test("on a 320px phone the country, all four photos and the answer fit without scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./find-country");
  await expect(page.getByRole("button", { name: "Photo 4" })).toBeEnabled();
  await expectOnScreen(page, page.getByTestId("find-target"));
  for (const n of [1, 2, 3, 4]) await expectOnScreen(page, page.getByTestId(`find-photo-${n}`));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Photo 3" }).click();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  await expectOnScreen(page, card);
  await expectOnScreen(page, card.getByRole("button", { name: "Next round" }));
});

test("today's Find the country deals the day once, keeps each tap through a reload, and shares squares", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const ready = () => expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
  const roundOnScreen = async () =>
    Promise.all(
      [1, 2, 3, 4].map((n) => page.getByTestId(`find-photo-${n}`).getAttribute("data-photo")),
    );

  // The free game links to today's.
  await page.goto("./find-country");
  await ready();
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/find-country\/daily\/?$/, { timeout: 20_000 });
  await ready();
  const first = await roundOnScreen();

  // Everyone on one day gets the same rounds: a fresh player is dealt the same first round.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready();
  expect(await roundOnScreen()).toEqual(first);

  // Round 1 found; once tapped, a reload can't take it back.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  await page.keyboard.press(String(await answerOnScreen(page)));
  await expect(card.getByRole("heading")).toHaveText("Found it");
  await page.reload();
  await expect(page.getByText(`Find the country today: round 2 of ${ROUNDS}`)).toBeVisible();
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);

  // The rest: round 2 missed, the others found.
  for (let i = 2; i <= ROUNDS; i++) {
    await ready();
    const answer = await answerOnScreen(page);
    const tap = i === 2 ? (answer === 1 ? 2 : 1) : answer;
    await page.getByRole("button", { name: `Photo ${tap}` }).click();
    await expect(card.getByRole("heading")).toHaveText(i === 2 ? "Not that one" : "Found it");
    await card
      .getByRole("button", { name: i === ROUNDS ? "See how you did" : "Next round" })
      .click();
  }

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(`${ROUNDS - 1} of ${ROUNDS} rounds found`);
  await page.reload();
  await expect(heading).toHaveText(`${ROUNDS - 1} of ${ROUNDS} rounds found`);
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
      `^Whereabout · Find the country · ${today}\\n🔎 ${ROUNDS - 1} of ${ROUNDS}\\n🟩🟥${"🟩".repeat(ROUNDS - 2)}\\n`,
    ),
  );
  expect(sent).toMatch(/\/whereabout\/find-country\/daily\/?$/);
  expect(await page.evaluate(() => localStorage.getItem("whereabout:find-country-best"))).toBe(
    null,
  );

  // The result fits a 320px phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole("button", { name: "Share today's game" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test("today's Find the country fits a 320px phone, its link to free games on screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./find-country/daily");
  await expect(page.getByRole("button", { name: "Photo 4" })).toBeEnabled();
  await expectOnScreen(page, page.getByRole("link", { name: "Free games" }));
  await expectOnScreen(page, page.getByTestId("find-target"));
  for (const n of [1, 2, 3, 4]) await expectOnScreen(page, page.getByTestId(`find-photo-${n}`));
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("a challenge link deals a friend the same rounds, with the sender's tap after theirs", async ({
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
    (await p.getByTestId("find-target").getAttribute("data-country"))!,
    ...(await Promise.all(
      [1, 2, 3, 4].map(
        async (n) => (await p.getByTestId(`find-photo-${n}`).getAttribute("data-photo"))!,
      ),
    )),
  ];
  const cardOf = (p: Page) => p.getByRole("region").filter({ has: p.getByRole("heading") });

  // The sender taps photo 1 every round.
  await page.goto("./find-country");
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
    new RegExp(`/whereabout/find-country/?\\?challenge=${dealt.join("\\.")}_1{${ROUNDS}}$`),
  );

  // The friend, in a browser of their own, gets the same rounds and finds every country.
  const friend = await browser.newPage({ viewport: page.viewportSize()! });
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  await friend.goto(link);
  await expect(friend.getByTestId("find-challenge")).toHaveText(
    `A friend's challenge: ${senderRight} of ${ROUNDS} to beat`,
  );
  for (let i = 0; i < ROUNDS; i++) {
    await expect(friend.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    expect(await roundOnScreen(friend)).toEqual(dealt.slice(5 * i, 5 * i + 5));
    await expect(friend.getByTestId("find-friend")).toHaveCount(0);
    const answer = await answerOnScreen(friend);
    await friend.keyboard.press(String(answer));
    await expect(cardOf(friend).getByTestId("find-friend")).toHaveText(
      `Friend: tapped photo 1: ${answer === 1 ? "right" : "wrong"}.`,
    );
    await cardOf(friend)
      .getByRole("button", { name: i === ROUNDS - 1 ? "See how you did" : "Next round" })
      .click();
  }
  await expect(friend.getByTestId("find-challenge-line")).toHaveText(
    senderRight === ROUNDS
      ? `A dead heat: you both found ${ROUNDS}.`
      : `You beat your friend's ${senderRight} by ${ROUNDS - senderRight}.`,
  );
  await expect(friend.getByRole("button", { name: "Share head to head" })).toBeVisible();
  await useClipboard(friend);
  await friend.getByRole("button", { name: "Send yours back" }).click();
  await expect(friend.getByText(/^Challenge link copied/)).toBeVisible();
  const back = await sentText(friend);
  expect(back.split("\n")[0]).toMatch(`Find the country: ${ROUNDS} of ${ROUNDS} found.`);
  expect(back).toMatch(new RegExp(`\\?challenge=${dealt.join("\\.")}_[1-4]{${ROUNDS}}$`));
  expect(
    await friend.evaluate(() => localStorage.getItem("whereabout:find-country-best")),
  ).toBeNull();

  // The end with both rows of taps and its buttons fits a 320px phone.
  await friend.setViewportSize({ width: 320, height: 640 });
  await expect(friend.getByRole("button", { name: "Send yours back" })).toBeVisible();
  expect(await friend.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    320,
  );
  await friend.close();
  expect(errors).toEqual([]);
});

test("a broken Find the country challenge says so and deals a fresh game", async ({ page }) => {
  await page.goto("./find-country?challenge=PT.wm001_1");
  await expect(
    page.getByText("That challenge link was cut short, so here's a fresh game instead."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
  await expect(page.getByTestId("find-challenge")).toHaveCount(0);
  await expect(page).toHaveURL(/\/find-country\/?$/);
});

test("each round counts once on Your map's Who you mistake for whom, beside Atlas", async ({
  page,
}) => {
  await page.goto("./find-country");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // Round 1 tapped right, round 2 tapped wrong on the first photo that isn't the answer.
  let mistake = { named: "", tapped: "" };
  for (const wrong of [false, true]) {
    await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    const answer = await answerOnScreen(page);
    const tap = wrong ? (answer === 1 ? 2 : 1) : answer;
    if (wrong) {
      const id = await page.getByTestId(`find-photo-${tap}`).getAttribute("data-photo");
      mistake = {
        named: (await page.getByTestId("find-target").getAttribute("data-country"))!,
        tapped: COUNTRY.get(id!)!,
      };
    }
    await page.keyboard.press(String(tap));
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Not that one" : "Found it");
    await page.keyboard.press("Enter");
  }

  await page.goto("./map");
  const section = page.getByTestId("find-mix-ups");
  await expect(section.getByRole("heading", { name: "Who you mistake for whom" })).toBeVisible();
  await expect(page.getByTestId("find-mix-ups-line")).toContainText(
    "Over 2 rounds you found 1 (50%)",
  );
  const yours = page.getByTestId("find-mix-up-you");
  await expect(yours).toHaveCount(1);
  await expect(yours).toHaveAttribute("data-named", mistake.named);
  await expect(yours).toHaveAttribute("data-tapped", mistake.tapped);
  await expect(yours).toHaveAttribute("data-you", "1");
  const rounds = await page
    .getByTestId("find-country-tally")
    .evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-rounds"))));
  expect(rounds.reduce((a, b) => a + b, 0)).toBe(2);
  // A reload counts nothing again.
  await page.reload();
  await expect(page.getByTestId("find-mix-ups-line")).toContainText("Over 2 rounds");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("a perfect game from Stamps earns Pathfinder, and its rounds count toward Scout", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Find the country", level: 2 })).toBeVisible();
  await expect(page.getByTestId("stamp-find-pathfinder")).toHaveAttribute("data-earned", "false");
  await expect(page.getByTestId("stamp-find-pathfinder-progress")).toHaveText(
    "0 of 8 countries found",
  );
  await expect(page.getByTestId("stamp-find-scout-progress")).toHaveText("0 of 40 rounds played");

  await page
    .getByTestId("stamps-find-intro")
    .getByRole("link", { name: "Find the country", exact: true })
    .click();
  await expect(page).toHaveURL(/\/find-country\/?$/);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let i = 0; i < ROUNDS; i++) {
    await expect(page.getByText(`Find the country: round ${i + 1} of ${ROUNDS}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Photo 1" })).toBeEnabled();
    await page.keyboard.press(String(await answerOnScreen(page)));
    await expect(card.getByRole("heading")).toHaveText("Found it");
    await page.keyboard.press("Enter");
  }
  await expect(
    page.getByRole("heading", { name: `${ROUNDS} of ${ROUNDS} rounds found` }),
  ).toBeVisible();

  await page.goto("./stamps");
  await expect(page.getByTestId("stamp-find-pathfinder")).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-find-scout-progress")).toHaveText(
    `${ROUNDS} of 40 rounds played`,
  );
  await expect(page.getByTestId("stamp-find-scout")).toContainText(
    /So far, on the \d+ Atlas played, you found \d+, Atlas \d+/,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  expect(errors).toEqual([]);
});
