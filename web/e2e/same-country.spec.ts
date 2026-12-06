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
  // A pair's photos are named only once their records load, a moment after the pair is dealt.
  for (const n of [1, 2]) {
    await expect(page.getByTestId(`same-photo-${n}`)).toHaveAttribute("data-photo", /.+/);
  }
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

test("today's Same country? deals the day once, keeps each call through a reload, and shares squares", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const ready = () => expect(page.getByRole("button", { name: "Same country" })).toBeEnabled();
  const pairOnScreen = async () =>
    Promise.all([1, 2].map((n) => page.getByTestId(`same-photo-${n}`).getAttribute("data-photo")));

  // The free game links to today's.
  await page.goto("./same-country");
  await ready();
  await page.getByRole("link", { name: "Today's game" }).click();
  await expect(page).toHaveURL(/\/same-country\/daily\/?$/, { timeout: 20_000 });
  await ready();
  const first = await pairOnScreen();

  // Everyone on one day gets the same pairs: a fresh player is dealt the same first pair.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await ready();
  expect(await pairOnScreen()).toEqual(first);

  // Pair 1 called right; once called, a reload can't take it back.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  await page.keyboard.press((await pairIsSame(page)) ? "s" : "d");
  await expect(card.getByRole("heading")).toHaveText("Right");
  await page.reload();
  await expect(page.getByText(`Same country? Today: Pair 2 of ${PAIRS}`)).toBeVisible();
  await expect(page.getByText("Best", { exact: true })).toHaveCount(0);

  // The rest: pair 2 called wrong, the others right.
  for (let i = 2; i <= PAIRS; i++) {
    await ready();
    const same = await pairIsSame(page);
    const call = i === 2 ? !same : same;
    await page.getByRole("button", { name: call ? "Same country" : "Different countries" }).click();
    await expect(card.getByRole("heading")).toHaveText(i === 2 ? "Wrong" : "Right");
    await card.getByRole("button", { name: i === PAIRS ? "See how you did" : "Next pair" }).click();
  }

  const heading = page.getByRole("heading", { level: 1 });
  await expect(heading).toHaveText(`${PAIRS - 1} of ${PAIRS} pairs right`);
  await page.reload();
  await expect(heading).toHaveText(`${PAIRS - 1} of ${PAIRS} pairs right`);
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
      `^Whereabout · Same country\\? · ${today}\\n🛂 ${PAIRS - 1} of ${PAIRS}\\n🟩🟥${"🟩".repeat(PAIRS - 2)}\\n`,
    ),
  );
  expect(sent).toMatch(/\/whereabout\/same-country\/daily\/?$/);
  expect(await page.evaluate(() => localStorage.getItem("whereabout:same-country-best"))).toBe(
    null,
  );

  // The result fits a 320px phone.
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(page.getByRole("button", { name: "Share today's game" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test("a challenge link deals a friend the same pairs, with the sender's call after theirs", async ({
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
  const pairOnScreen = (p: Page) =>
    Promise.all([1, 2].map((n) => p.getByTestId(`same-photo-${n}`).getAttribute("data-photo")));
  const cardOf = (p: Page) => p.getByRole("region").filter({ has: p.getByRole("heading") });

  // The sender calls "same country" on every pair.
  await page.goto("./same-country");
  const dealt: string[] = [];
  let senderRight = 0;
  for (let i = 0; i < PAIRS; i++) {
    await expect(page.getByRole("button", { name: "Same country" })).toBeEnabled();
    dealt.push(...((await pairOnScreen(page)) as string[]));
    if (await pairIsSame(page)) senderRight++;
    await page.keyboard.press("s");
    await cardOf(page)
      .getByRole("button", { name: i === PAIRS - 1 ? "See how you did" : "Next pair" })
      .click();
  }
  await useClipboard(page);
  await page.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(page.getByText(/^Challenge link copied/)).toBeVisible();
  const link = (await sentText(page)).split("\n").at(-1)!;
  expect(link).toMatch(
    new RegExp(`/whereabout/same-country/?\\?challenge=${dealt.join("\\.")}_s{${PAIRS}}$`),
  );

  // The friend, in a browser of their own, gets the same pairs and calls every one right.
  const friend = await browser.newPage({ viewport: page.viewportSize()! });
  friend.on("pageerror", (e) => errors.push(e.message));
  await friend.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
  await friend.goto(link);
  await expect(friend.getByTestId("same-challenge")).toHaveText(
    `A friend's challenge: ${senderRight} of ${PAIRS} to beat`,
  );
  for (let i = 0; i < PAIRS; i++) {
    await expect(friend.getByRole("button", { name: "Same country" })).toBeEnabled();
    expect(await pairOnScreen(friend)).toEqual(dealt.slice(2 * i, 2 * i + 2));
    await expect(friend.getByTestId("same-friend")).toHaveCount(0);
    const same = await pairIsSame(friend);
    await friend.keyboard.press(same ? "s" : "d");
    await expect(cardOf(friend).getByTestId("same-friend")).toHaveText(
      `Friend: called same country: ${same ? "right" : "wrong"}.`,
    );
    await cardOf(friend)
      .getByRole("button", { name: i === PAIRS - 1 ? "See how you did" : "Next pair" })
      .click();
  }
  await expect(friend.getByTestId("same-challenge-line")).toHaveText(
    senderRight === PAIRS
      ? `A dead heat: you both called ${PAIRS} right.`
      : `You beat your friend's ${senderRight} by ${PAIRS - senderRight}.`,
  );
  await expect(friend.getByRole("button", { name: "Share head to head" })).toBeVisible();
  await useClipboard(friend);
  await friend.getByRole("button", { name: "Send yours back" }).click();
  const back = await sentText(friend);
  expect(back.split("\n")[0]).toMatch(`Same country?: ${PAIRS} of ${PAIRS} pairs right.`);
  expect(back).toMatch(new RegExp(`\\?challenge=${dealt.join("\\.")}_[sd]{${PAIRS}}$`));
  expect(
    await friend.evaluate(() => localStorage.getItem("whereabout:same-country-best")),
  ).toBeNull();

  // The end with both rows of calls and its buttons fits a 320px phone.
  await friend.setViewportSize({ width: 320, height: 640 });
  await expect(friend.getByRole("button", { name: "Send yours back" })).toBeVisible();
  expect(await friend.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    320,
  );
  await friend.close();
  expect(errors).toEqual([]);
});

test("each pair counts once on Your map's Where borders blur, beside Atlas", async ({ page }) => {
  await page.goto("./same-country");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // Pair 1 called right, pair 2 called wrong.
  const kinds: boolean[] = [];
  for (const wrong of [false, true]) {
    await expect(page.getByRole("button", { name: "Same country" })).toBeEnabled();
    const same = await pairIsSame(page);
    kinds.push(same);
    await page.keyboard.press(same !== wrong ? "s" : "d");
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Wrong" : "Right");
    await page.keyboard.press("Enter");
  }

  await page.goto("./map");
  const section = page.getByTestId("borders");
  await expect(section.getByRole("heading", { name: "Where borders blur" })).toBeVisible();
  await expect(page.getByTestId("borders-line")).toContainText(
    "Over 2 pairs you called 1 right (50%)",
  );
  const sum = async (testId: string, attr: string) =>
    (
      await page
        .getByTestId(testId)
        .evaluateAll((els, a) => els.map((e) => e.getAttribute(a)), attr)
    )
      .map(Number)
      .reduce((a, b) => a + b, 0);
  // Both pairs sit in a kind and on a continent, each counted once.
  expect(await sum("borders-kind", "data-pairs")).toBe(2);
  expect(await sum("borders-kind", "data-right")).toBe(1);
  expect(await sum("borders-continent", "data-pairs")).toBe(2);
  const groups = await page
    .getByTestId("borders-kind")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-group")));
  expect(groups).toEqual(
    (["same", "different"] as const).filter((k) => kinds.includes(k === "same")),
  );
  // A reload counts nothing again.
  await page.reload();
  await expect(page.getByTestId("borders-line")).toContainText("Over 2 pairs");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("a perfect game from Stamps earns Border sense, and its pairs count toward Border guard", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./stamps");
  await expect(page.getByRole("heading", { name: "Same country?", level: 2 })).toBeVisible();
  await expect(page.getByTestId("stamp-same-border-sense")).toHaveAttribute("data-earned", "false");
  await expect(page.getByTestId("stamp-same-border-sense-progress")).toHaveText(
    "0 of 8 right calls",
  );
  await expect(page.getByTestId("stamp-same-border-guard-progress")).toHaveText(
    "0 of 40 pairs called",
  );

  await page
    .getByTestId("stamps-same-intro")
    .getByRole("link", { name: "Same country?", exact: true })
    .click();
  await expect(page).toHaveURL(/\/same-country\/?$/);
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let i = 0; i < PAIRS; i++) {
    await expect(page.getByText(`Same country? Pair ${i + 1} of ${PAIRS}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Same country" })).toBeEnabled();
    await page.keyboard.press((await pairIsSame(page)) ? "s" : "d");
    await expect(card.getByRole("heading")).toHaveText("Right");
    await page.keyboard.press("Enter");
  }
  await expect(
    page.getByRole("heading", { name: `${PAIRS} of ${PAIRS} pairs right` }),
  ).toBeVisible();

  await page.goto("./stamps");
  await expect(page.getByTestId("stamp-same-border-sense")).toHaveAttribute("data-earned", "true");
  await expect(page.getByTestId("stamp-same-border-guard-progress")).toHaveText(
    `${PAIRS} of 40 pairs called`,
  );
  await expect(page.getByTestId("stamp-same-border-guard")).toContainText(
    /So far, on the \d+ Atlas played, you called \d+ right, Atlas \d+/,
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
  expect(errors).toEqual([]);
});
