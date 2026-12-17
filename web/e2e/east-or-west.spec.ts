import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { shortDay } from "../src/lib/dayWords";
import { meridianSideOf, type MeridianSide } from "../src/lib/game/eastWest";

const PHOTO = readFileSync(resolve(process.cwd(), "e2e/fixtures/photo.png"));
const CATALOG: { id: string; lng: number }[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "src/data/photos.json"), "utf8"),
);
const LNG = new Map(CATALOG.map((p) => [p.id, p.lng]));

test.beforeEach(async ({ page }) => {
  await page.route(/wikimedia\.org/, (route) =>
    route.fulfill({ body: PHOTO, contentType: "image/png" }),
  );
});

/** The side of Greenwich of the photo on screen, read from the catalog's own longitude. */
async function sideOnScreen(page: Page): Promise<MeridianSide> {
  await expect(page.getByTestId("ew-west")).toBeEnabled();
  const photo = page.getByTestId("ew-photo");
  await expect(photo).toHaveAttribute("data-photo", /.+/);
  return meridianSideOf(LNG.get((await photo.getAttribute("data-photo"))!)!);
}

const other = (s: MeridianSide): MeridianSide => (s === "west" ? "east" : "west");

test("East or west? opens from the Games menu, plays a run to the first miss against Atlas, and keeps the best", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("./north-or-south");
  await page.getByRole("button", { name: "Games" }).click();
  await page.getByRole("link", { name: /East or west\?/ }).click();
  await expect(page.getByText("East or west? Which side of Greenwich")).toBeVisible();
  const { width, height } = page.viewportSize()!;
  // Both sides sit on screen, west on the left as on a map, under a photo big enough to read.
  const boxes = [];
  for (const side of ["west", "east"] as const) {
    const button = page.getByTestId(`ew-${side}`);
    await expect(button).toBeEnabled();
    const box = (await button.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    boxes.push(box);
  }
  expect(boxes[0].x).toBeLessThan(boxes[1].x);
  expect((await page.getByTestId("ew-photo").boundingBox())!.height).toBeGreaterThan(200);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  // Three right calls (the second by key), then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 4; n++) {
    const truth = await sideOnScreen(page);
    const pick = n < 3 ? truth : other(truth);
    if (n === 1) await page.keyboard.press(pick === "west" ? "1" : "2");
    else await page.getByTestId(`ew-${pick}`).click();
    await expect(card.getByRole("heading")).toHaveText(n < 3 ? "Right" : "Wrong");
    await expect(card).toContainText(/\d+° [EW]: (east|west) of Greenwich\./);
    await expect(card).toContainText(/Atlas never pinned|Atlas called (east|west)/);
    // On the miss, the meridian crossed and how far over it the photo sat.
    if (n === 3) {
      await expect(card.getByTestId("ew-miss-line")).toHaveText(
        /^Your call crossed (Greenwich|the 180th meridian): the photo sat [\d.]+° (east|west) of it, a (slip|wild miss)\.$/,
      );
    } else await expect(card.getByTestId("ew-miss-line")).toHaveCount(0);
    // The strip from the 180th meridian round to the 180th marks the photo, inside the card.
    const mark = (await card.getByTestId("ew-strip-photo").boundingBox())!;
    expect(mark.x).toBeGreaterThanOrEqual(0);
    expect(mark.x + mark.width).toBeLessThanOrEqual(width + 1);
    // The answer card fits the screen, with its button in reach.
    const box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    if (n < 3) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await expect(card).toContainText("Run over: 3 in a row. That's your new best!");
  // The run summed up by side, west left of east, inside the card (whose fit the loop checked):
  // the four photos tallied, three of them right.
  const tally = card.getByRole("list", { name: "This run by side" });
  const cells = tally.getByRole("listitem");
  await expect(cells).toHaveCount(2);
  const said = (await cells.allTextContents()).join(" ");
  const sums = [...said.matchAll(/You (\d+) of (\d+)\./g)];
  expect(sums.reduce((n, m) => n + Number(m[1]), 0)).toBe(3);
  expect(sums.reduce((n, m) => n + Number(m[2]), 0)).toBe(4);
  const [west, east] = await Promise.all(
    [0, 1].map(async (i) => (await cells.nth(i).boundingBox())!),
  );
  expect(west.x).toBeLessThan(east.x);
  expect(west.y).toBe(east.y);
  await expect(card.getByRole("button", { name: "Start a new run" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card).toBeHidden();
  await expect(page.getByText("Streak").locator("xpath=following-sibling::dd")).toHaveText("0");

  // The best is kept, and the Games menu shows it beside the game's name.
  await page.reload();
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("3");
  await page.getByRole("button", { name: "Games" }).click();
  await expect(page.getByTestId("best-east-or-west")).toHaveText("Best: 3 in a row");
  expect(errors).toEqual([]);
});

test("today's East or west? deals the day once, keeps each call through a reload, and shares squares", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = new Date().toISOString().slice(0, 10);
  const { width, height } = page.viewportSize()!;

  await page.goto("./east-or-west");
  await page.getByRole("link", { name: "Today's run" }).click();
  await expect(page.getByText(`East or west?, today's run (${shortDay(today)})`)).toBeVisible();
  await expect(page.getByText("Best")).toHaveCount(0);

  // One right call, then a reload picks up at the next photo with the streak kept.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // The photo has no id until the run is dealt, which sideOnScreen waits for.
  const call = await sideOnScreen(page);
  const first = await page.getByTestId("ew-photo").getAttribute("data-photo");
  await page.getByTestId(`ew-${call}`).click();
  await expect(card.getByRole("heading")).toHaveText("Right");
  await page.reload();
  await expect(page.getByText("Streak").locator("xpath=following-sibling::dd")).toHaveText("1");
  await sideOnScreen(page);
  await expect(page.getByTestId("ew-photo")).not.toHaveAttribute("data-photo", first!);

  // Then a miss ends the day, with the share in place of a new run.
  await page.getByTestId(`ew-${other(await sideOnScreen(page))}`).click();
  await expect(card.getByRole("heading")).toHaveText("Wrong");
  await expect(card).toContainText("Today's run is over: 1 in a row.");
  await expect(card.getByRole("button", { name: "Start a new run" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Share today's run" })).toBeVisible();
  const box = (await card.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);

  // A reload shows the day's result, never the photos again.
  await page.reload();
  await expect(page.getByRole("heading", { name: "1 in a row" })).toBeVisible();
  await expect(page.getByText(/The next run is dealt in \d+/)).toBeVisible();
  await expect(page.getByTestId("ew-west")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );

  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });
  await page.getByRole("button", { name: "Share today's run" }).click();
  await expect(page.getByText("Result copied. Paste it anywhere.")).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  expect(sent).toContain(`Whereabout · East or west? · ${today}\n🧭 1 photo in a row\n🟩🟥\n`);
  expect(sent).toMatch(/\/whereabout\/east-or-west\/daily\/?$/);
  // Today's run never touches the free runs' best.
  expect(await page.evaluate(() => localStorage.getItem("whereabout:east-west-best"))).toBe(null);
  expect(errors).toEqual([]);
});

test("East or west? near Greenwich deals only photos close to the meridian, with a best of its own", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { width, height } = page.viewportSize()!;
  await page.goto("./east-or-west");
  await page.getByRole("link", { name: "Near Greenwich" }).click();
  await expect(
    page.getByText("East or west? near Greenwich: every photo is within 15° of the meridian."),
  ).toBeVisible();

  // Two right calls near Greenwich, then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  for (let n = 0; n < 3; n++) {
    const truth = await sideOnScreen(page);
    const id = (await page.getByTestId("ew-photo").getAttribute("data-photo"))!;
    expect(Math.abs(LNG.get(id)!)).toBeLessThan(15);
    await page.getByTestId(`ew-${n < 2 ? truth : other(truth)}`).click();
    if (n < 2) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await expect(card).toContainText("Run over: 2 in a row. That's your new best!");
  const box = (await card.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  // Kept apart from the free runs' best.
  expect(
    await page.evaluate(() => localStorage.getItem("whereabout:east-west-greenwich-best")),
  ).toBe("2");
  expect(await page.evaluate(() => localStorage.getItem("whereabout:east-west-best"))).toBe(null);
  await page.getByRole("link", { name: "Free runs" }).click();
  await expect(page.getByText("Best").locator("xpath=following-sibling::dd")).toHaveText("0");
  expect(errors).toEqual([]);
});

test("each call counts once on Your map's sense of the meridian, by the photo's side, with the lean", async ({
  page,
}) => {
  await page.goto("./east-or-west");
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  // One right call, then a miss that ends the run; note each photo's side.
  const truths: MeridianSide[] = [];
  for (const wrong of [false, true]) {
    const truth = await sideOnScreen(page);
    truths.push(truth);
    await page.getByTestId(`ew-${wrong ? other(truth) : truth}`).click();
    await expect(card.getByRole("heading")).toHaveText(wrong ? "Wrong" : "Right");
    if (!wrong) await card.getByRole("button", { name: "Next photo" }).click();
  }

  await page.goto("./map");
  const section = page.getByTestId("meridian-sense");
  await expect(section.getByRole("heading", { name: "Your sense of the meridian" })).toBeVisible();
  await expect(page.getByTestId("meridian-sense-line")).toContainText(
    "Over 2 calls you put 1 right (50%)",
  );
  const shown = await page
    .getByTestId("meridian-sense-side")
    .evaluateAll((els) =>
      els.map((e) => [e.getAttribute("data-side"), Number(e.getAttribute("data-calls"))]),
    );
  const expected = (["west", "east"] as const)
    .map((s): [string, number] => [s, truths.filter((t) => t === s).length])
    .filter(([, n]) => n > 0);
  expect(shown).toEqual(expected);
  // The miss called the photo's other side.
  await expect(page.getByTestId("meridian-sense-lean")).toContainText(
    truths[1] === "east" ? "you lean west." : "you lean east.",
  );
  // A reload counts nothing again, and the section fits the page.
  await page.reload();
  await expect(page.getByTestId("meridian-sense-line")).toContainText("Over 2 calls");
  await section.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  );
});

test("an East or west? run challenges a friend, who plays the same photos and sees the sender's calls", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { width, height } = page.viewportSize()!;
  await page.goto("./east-or-west");
  await page.evaluate(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (t: string) => void ((window as unknown as { sent: string }).sent = t),
      },
      configurable: true,
    });
  });

  // One right call, then a miss.
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const photos: string[] = [];
  for (let n = 0; n < 2; n++) {
    const truth = await sideOnScreen(page);
    photos.push((await page.getByTestId("ew-photo").getAttribute("data-photo"))!);
    await page.getByTestId(`ew-${n === 0 ? truth : other(truth)}`).click();
    if (n === 0) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await card.getByRole("button", { name: "Challenge a friend" }).click();
  await expect(card.getByText(/Challenge link copied/)).toBeVisible();
  const box = (await card.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
  const sent = await page.evaluate(() => (window as unknown as { sent: string }).sent);
  const link = sent.split("\n").at(-1)!;
  expect(link).toMatch(
    new RegExp(`/whereabout/east-or-west/?\\?challenge=${photos.join("\\.")}_[0-9a-z]+_1$`),
  );

  // The friend plays the same photos, and sees each call of the sender's once theirs is in.
  await page.goto(link);
  await expect(page.getByText("A friend's challenge: 1 in a row to beat.")).toBeVisible();
  for (let n = 0; n < 3; n++) {
    const truth = await sideOnScreen(page);
    if (n < 2) await expect(page.getByTestId("ew-photo")).toHaveAttribute("data-photo", photos[n]);
    await page.getByTestId(`ew-${n < 2 ? truth : other(truth)}`).click();
    await expect(card.getByTestId("ew-friend")).toHaveText(
      n === 0
        ? `Your friend called it ${truth}, and got it.`
        : n === 1
          ? `Your friend called it ${other(truth)}: wrong. Their run ended here, at 1 in a row.`
          : "You're past your friend's 1 in a row.",
    );
    if (n < 2) await card.getByRole("button", { name: "Next photo" }).click();
  }
  await expect(card.getByTestId("ew-challenge-line")).toHaveText(
    "Run over: 2 in a row. You beat your friend's 1 in a row by 1.",
  );
  await expect(card.getByRole("button", { name: "Send yours back" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Share head to head" })).toBeVisible();
  const end = (await card.boundingBox())!;
  expect(end.y).toBeGreaterThanOrEqual(0);
  expect(end.y + end.height).toBeLessThanOrEqual(height + 1);
  expect(end.x + end.width).toBeLessThanOrEqual(width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  // A friend's run never counts as a best.
  expect(await page.evaluate(() => localStorage.getItem("whereabout:east-west-best"))).toBe("1");
  expect(errors).toEqual([]);
});

test("Your map's practice link deals a run weighted to the side you miss, with no best", async ({
  page,
}) => {
  // Two western photos called east: west is the side to practise.
  await page.addInitScript(() => {
    if (localStorage.getItem("whereabout:meridian-calls")) return;
    localStorage.setItem(
      "whereabout:meridian-calls",
      JSON.stringify([
        { truth: 0, pick: 1, atlas: 0 },
        { truth: 0, pick: 1, atlas: null },
      ]),
    );
  });
  await page.goto("./map");
  await expect(page.getByTestId("meridian-sense-lean")).toContainText("you lean east.");
  await page
    .getByTestId("meridian-sense")
    .getByRole("link", { name: "Practise the side you miss" })
    .click();
  await expect(
    page.getByText("East or west?, practice: mostly photos west of Greenwich"),
  ).toBeVisible();
  await expect(page.getByText("Best", { exact: true })).toBeHidden();
  const card = page.getByRole("region").filter({ has: page.getByRole("heading") });
  const truth = await sideOnScreen(page);
  await page.getByTestId(`ew-${other(truth)}`).click();
  await expect(card).toContainText("Run over: 0 in a row.");
  await expect(card.getByRole("button", { name: /Challenge a friend/ })).toHaveCount(0);
  const { width, height } = page.viewportSize()!;
  const box = (await card.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    width,
  );
  expect(await page.evaluate(() => localStorage.getItem("whereabout:east-west-best"))).toBeNull();
});
