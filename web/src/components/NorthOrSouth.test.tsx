import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameRecord } from "@/lib/game/deck";
import {
  BEST_HEMISPHERE_KEY,
  BEST_HEMI_TROPICS_KEY,
  dealHemiPractice,
  dealHemisphere,
  hemisphereOf,
  hemisphereTally,
  judgeHemisphere,
  type Hemisphere,
  type HemisphereMap,
} from "@/lib/game/hemisphere";
import { HEMI_DAILY_KEY, dailyHemiOrder, hemiCall } from "@/lib/game/hemiDaily";
import { HEMI_CALLS_KEY } from "@/lib/game/hemiSense";
import type { CatalogPhoto } from "@/lib/game/types";
import { gameFor } from "@/test/deck";

import NorthOrSouth, {
  HemiStrip,
  HemiTally,
  hemisphereAtlasLine,
  hemisphereMissLine,
  hemisphereTruthLine,
} from "./NorthOrSouth";

function record(id: string, lat: number, pinned: boolean): GameRecord {
  const photo: CatalogPhoto = {
    id,
    imageUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/1280px-${id}.jpg`,
    lng: 10,
    lat,
    place: `Place ${id}`,
    country: "IT",
    credit: { author: "A. Photographer", license: "CC BY 4.0", sourceUrl: `https://c/${id}` },
  };
  const atlas = pinned
    ? { lng: 11, lat: 0, confidence: 0.5, topCountries: [{ country: "IT", p: 0.5 }], clues: [] }
    : null;
  return { photo, atlas };
}

// Three photos each side; Atlas is right on some, wrong on one, and sat one out.
const MAP: HemisphereMap = {
  n1: { lat: 48.9, atlasLat: 51 },
  n2: { lat: 12.5, atlasLat: -3 },
  n3: { lat: 64.1, atlasLat: null },
  s1: { lat: -33.9, atlasLat: -30 },
  s2: { lat: -14.2, atlasLat: -20 },
  s3: { lat: -41.3, atlasLat: -38 },
};
const RECORDS = Object.keys(MAP).map((id) => record(id, MAP[id].lat, MAP[id].atlasLat !== null));
// random() = 0 deals from seed 0.
const ORDER = dealHemisphere(MAP, 0);
const other = (s: Hemisphere): Hemisphere => (s === "north" ? "south" : "north");

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function setup(map: HemisphereMap = MAP) {
  const game = gameFor(RECORDS);
  const loadRecords = vi.fn(game.loadRecords);
  render(
    <NorthOrSouth deck={game.deck} hemisphere={map} loadRecords={loadRecords} random={() => 0} />,
  );
  return { loadRecords };
}

const photoId = () => screen.getByTestId("hemi-photo").getAttribute("data-photo");
const streak = () => screen.getByText("Streak").nextElementSibling;
const card = () => screen.getByRole("region");

/** Wait for the photo on screen and return the side it was taken on. */
async function truthOnScreen(): Promise<Hemisphere> {
  await waitFor(() => expect(screen.getByTestId("hemi-north")).toBeEnabled());
  return hemisphereOf(MAP[photoId()!].lat);
}

describe("NorthOrSouth", () => {
  it("deals the run in the coin's order, two sides to call and nothing shown before a call", async () => {
    expect(ORDER.length).toBeGreaterThanOrEqual(2);
    setup();
    await truthOnScreen();
    expect(photoId()).toBe(ORDER[0]);
    expect(screen.getByTestId("hemi-north")).toHaveTextContent("North");
    expect(screen.getByTestId("hemi-south")).toHaveTextContent("South");
    expect(screen.queryByRole("region")).toBeNull();
    expect(streak()).toHaveTextContent("0");
  });

  it("plays on while the calls are right, by tap and by key, and keeps the best after each", async () => {
    setup();
    const first = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`hemi-${first}`));
    expect(within(card()).getByRole("heading")).toHaveTextContent("Right");
    expect(streak()).toHaveTextContent("1");
    expect(localStorage.getItem(BEST_HEMISPHERE_KEY)).toBe("1");
    // The tally by side waits for the run to end.
    expect(screen.queryByTestId("hemi-tally")).toBeNull();
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));

    const second = await truthOnScreen();
    expect(photoId()).toBe(ORDER[1]);
    fireEvent.keyDown(window, { key: second === "north" ? "1" : "2" });
    expect(within(card()).getByRole("heading")).toHaveTextContent("Right");
    expect(streak()).toHaveTextContent("2");
    expect(localStorage.getItem(BEST_HEMISPHERE_KEY)).toBe("2");
  });

  it("ends the run at the first miss, says so, and deals a new run from the card", async () => {
    localStorage.setItem(BEST_HEMISPHERE_KEY, "5");
    setup();
    const first = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`hemi-${first}`));
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
    const second = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`hemi-${other(second)}`));

    expect(within(card()).getByRole("heading")).toHaveTextContent("Wrong");
    expect(screen.getByTestId("hemi-miss-line")).toHaveTextContent(
      /^Your call crossed the equator: the photo sat [\d,]+ km (north|south) of it, a (slip|wild miss)\.$/,
    );
    expect(card()).toHaveTextContent("Run over: 1 in a row. Your best is 5 in a row.");
    // Both photos tallied under their own sides: the first right, the second a miss.
    const tally = within(card()).getByRole("list", { name: "This run by side" });
    const sides = [...tally.querySelectorAll("li")].map((li) => li.getAttribute("data-side"));
    expect(sides).toEqual(["north", "south"]);
    const said = tally.textContent!;
    const sums = [...said.matchAll(/You (\d+) of (\d+)\./g)];
    expect(sums.reduce((n, m) => n + Number(m[1]), 0)).toBe(1);
    expect(sums.reduce((n, m) => n + Number(m[2]), 0)).toBe(2);
    // The miss doesn't touch the stored best.
    expect(localStorage.getItem(BEST_HEMISPHERE_KEY)).toBe("5");
    // A key pressed on the answer makes no call.
    fireEvent.keyDown(window, { key: "1" });
    expect(within(card()).getByRole("heading")).toHaveTextContent("Wrong");

    fireEvent.click(within(card()).getByRole("button", { name: "Start a new run" }));
    await truthOnScreen();
    expect(screen.queryByRole("region")).toBeNull();
    expect(streak()).toHaveTextContent("0");
  });

  it("calls a beaten best a new best", async () => {
    setup();
    const first = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`hemi-${first}`));
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
    const second = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`hemi-${other(second)}`));
    expect(card()).toHaveTextContent("Run over: 1 in a row. That's your new best!");
  });

  it("says there is nothing to play when one side of the equator has no photos", async () => {
    setup({ n1: MAP.n1, n2: MAP.n2 });
    expect(
      await screen.findByRole("heading", { level: 1, name: "No photos to play yet" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
  });

  it("congratulates a run that calls every photo the deck dealt", async () => {
    setup();
    for (let n = 0; n < ORDER.length; n++) {
      const truth = await truthOnScreen();
      fireEvent.click(screen.getByTestId(`hemi-${truth}`));
      fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
    }
    expect(
      await screen.findByRole("heading", { level: 1, name: "You called every photo" }),
    ).toBeInTheDocument();
    expect(screen.getByText(`${ORDER.length} in a row, every photo the run could deal.`));
    expect(localStorage.getItem(BEST_HEMISPHERE_KEY)).toBe(String(ORDER.length));
  });
});

describe("NorthOrSouth, today's run", () => {
  const DAY = "2026-12-12";
  const now = () => new Date(`${DAY}T18:48:00Z`);
  const order = dailyHemiOrder(MAP, DAY);
  const daySide = (n: number) => hemisphereOf(MAP[order[n]].lat);
  const kept = () => JSON.parse(localStorage.getItem(HEMI_DAILY_KEY)!)[DAY];

  function play() {
    const game = gameFor(RECORDS);
    return render(
      <NorthOrSouth
        deck={game.deck}
        hemisphere={MAP}
        loadRecords={game.loadRecords}
        daily
        now={now}
      />,
    );
  }

  it("deals the day's photos, picks the run back up after a reload, and ends on a miss", async () => {
    expect(order.length).toBeGreaterThanOrEqual(2);
    const first = play();
    await truthOnScreen();
    expect(photoId()).toBe(order[0]);
    expect(screen.getByText(/today's run \(2026-12-12\)/)).toBeInTheDocument();
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free runs" })).toHaveAttribute(
      "href",
      "/north-or-south",
    );
    fireEvent.click(screen.getByTestId(`hemi-${daySide(0)}`));
    await screen.findByRole("button", { name: "Next photo" });
    expect(kept().calls).toEqual([hemiCall(order[0], daySide(0), MAP[order[0]])]);
    first.unmount();

    // A reload carries on at the next photo, with the streak so far: no fresh start.
    play();
    await truthOnScreen();
    expect(photoId()).toBe(order[1]);
    expect(streak()).toHaveTextContent("1");

    fireEvent.click(screen.getByTestId(`hemi-${other(daySide(1))}`));
    expect(within(card()).getByRole("heading")).toHaveTextContent("Wrong");
    expect(card()).toHaveTextContent("Today's run is over: 1 in a row.");
    expect(within(card()).queryByRole("button", { name: "Start a new run" })).toBeNull();
    expect(within(card()).getByRole("link", { name: "Play a free run" })).toHaveAttribute(
      "href",
      "/north-or-south",
    );
    expect(kept().calls).toHaveLength(2);
    // Today's run never touches the free runs' best.
    expect(localStorage.getItem(BEST_HEMISPHERE_KEY)).toBeNull();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(within(card()).getByRole("button", { name: "Share today's run" }));
    expect(await within(card()).findByText("Result copied. Paste it anywhere.")).toBeVisible();
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toMatch(
      /^Whereabout · North or south\? · 2026-12-12\n🌐 1 photo in a row\n🟩🟥\n/,
    );
    for (const r of RECORDS) {
      expect(text).not.toContain(r.photo.id);
      expect(text).not.toContain(r.photo.place);
    }
  });

  it("shows the day's result instead of dealing it again once it has ended", async () => {
    const calls = [hemiCall(order[0], daySide(0), MAP[order[0]])];
    calls.push(hemiCall(order[1], other(daySide(1)), MAP[order[1]]));
    localStorage.setItem(HEMI_DAILY_KEY, JSON.stringify({ [DAY]: { calls } }));
    play();
    expect(await screen.findByRole("heading", { name: "1 in a row" })).toBeInTheDocument();
    expect(
      screen.getByText(/That's today's run played\..*The next run is dealt in 5h 12m\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share today's run" })).toHaveFocus();
    expect(screen.queryByTestId("hemi-north")).toBeNull();
  });

  it("starts the day afresh when the kept calls aren't the day's own", async () => {
    const forged = { ...hemiCall(order[0], daySide(0), MAP[order[0]]), lat: 0.5 };
    localStorage.setItem(HEMI_DAILY_KEY, JSON.stringify({ [DAY]: { calls: [forged] } }));
    play();
    await truthOnScreen();
    expect(photoId()).toBe(order[0]);
    expect(streak()).toHaveTextContent("0");
  });

  it("calls every photo the day deals, then shows the day as cleared", async () => {
    play();
    for (let n = 0; n < order.length; n++) {
      await waitFor(() => expect(photoId()).toBe(order[n]));
      await truthOnScreen();
      fireEvent.click(screen.getByTestId(`hemi-${daySide(n)}`));
      fireEvent.click(await screen.findByRole("button", { name: "Next photo" }));
    }
    expect(
      await screen.findByRole("heading", { name: "You called every photo" }),
    ).toBeInTheDocument();
    expect(kept().calls).toHaveLength(order.length);
  });

  it("links the free runs to today's run", async () => {
    setup();
    await truthOnScreen();
    expect(screen.getByRole("link", { name: "Today's run" })).toHaveAttribute(
      "href",
      "/north-or-south/daily",
    );
  });
});

describe("the answer's lines", () => {
  it("on your miss, say how far over the equator the photo sat, a slip or a wild miss", () => {
    // Quito at 0.2° S is a slip; Cape Town at 33.9° S is a wild miss.
    const quito = { lat: -0.2, atlasLat: null };
    expect(hemisphereMissLine(judgeHemisphere("q", "north", quito))).toBe(
      "Your call crossed the equator: the photo sat 20 km south of it, a slip.",
    );
    expect(hemisphereMissLine(judgeHemisphere("s1", "north", MAP.s1))).toBe(
      "Your call crossed the equator: the photo sat 3,770 km south of it, a wild miss.",
    );
    expect(hemisphereMissLine(judgeHemisphere("n2", "south", MAP.n2), "mi")).toBe(
      "Your call crossed the equator: the photo sat 864 mi north of it, a wild miss.",
    );
    expect(hemisphereMissLine(judgeHemisphere("n1", "north", MAP.n1))).toBeNull();
  });

  it("give the latitude and side, and Atlas's call from its pin", () => {
    const right = judgeHemisphere("s1", "south", MAP.s1);
    expect(hemisphereTruthLine(right)).toBe("33.9° S: south of the equator.");
    expect(hemisphereAtlasLine(right)).toBe(
      "Atlas called south, from its pin at 30.0° S, and got it.",
    );
    const fooled = judgeHemisphere("n2", "north", MAP.n2);
    expect(hemisphereTruthLine(fooled)).toBe("12.5° N: north of the equator.");
    // Fooled from a pin near the line: a slip, told apart from a wild miss, in the player's units.
    expect(hemisphereAtlasLine(fooled)).toBe(
      "Atlas called south, from its pin at 3.0° S, wrong: a slip, its pin 330 km over the line.",
    );
    expect(hemisphereAtlasLine(fooled, "mi")).toBe(
      "Atlas called south, from its pin at 3.0° S, wrong: a slip, its pin 205 mi over the line.",
    );
    expect(hemisphereAtlasLine(judgeHemisphere("x", "north", { lat: 40, atlasLat: -33.9 }))).toBe(
      "Atlas called south, from its pin at 33.9° S, wrong: a wild miss, its pin 3,770 km over the line.",
    );
    expect(hemisphereAtlasLine(judgeHemisphere("n3", "south", MAP.n3))).toBe(
      "Atlas never pinned this photo.",
    );
  });
});

describe("HemiTally", () => {
  it("lays the run out north above south, you beside Atlas on each side", () => {
    // Two right in the north (Atlas right on one), a miss in the south Atlas got, and a south
    // photo Atlas never pinned.
    const results = [
      judgeHemisphere("n1", "north", MAP.n1),
      judgeHemisphere("n2", "north", MAP.n2),
      judgeHemisphere("s1", "north", MAP.s1),
      judgeHemisphere("s2", "south", { ...MAP.s2, atlasLat: null }),
    ];
    render(<HemiTally tally={hemisphereTally(results)} />);
    const items = within(screen.getByRole("list", { name: "This run by side" })).getAllByRole(
      "listitem",
    );
    expect(items.map((li) => li.getAttribute("data-side"))).toEqual(["north", "south"]);
    expect(items[0]).toHaveTextContent("You 2 of 2. Atlas 1 of 2.");
    expect(items[0]).toHaveTextContent("You 2/2 · Atlas 1/2");
    expect(items[1]).toHaveTextContent("You 1 of 2. Atlas 1 of 1.");
    expect(items[1]).toHaveTextContent("You 1/2 · Atlas 1/1");
  });

  it("dims a side with no photos, and dashes Atlas where it sat every photo out", () => {
    render(<HemiTally tally={hemisphereTally([judgeHemisphere("n3", "north", MAP.n3)])} />);
    const items = within(screen.getByRole("list", { name: "This run by side" })).getAllByRole(
      "listitem",
    );
    expect(items[0]).toHaveTextContent("You 1 of 1. Atlas sat these out.");
    expect(items[0]).toHaveTextContent("You 1/1 · Atlas –");
    expect(items[1]).toHaveTextContent("SouthNo photos");
    expect(items[1].className).toContain("text-chalk-dim");
  });
});

describe("HemiStrip", () => {
  it("lights the photo's side, and marks the photo above the line and Atlas's pin below it", () => {
    render(<HemiStrip result={judgeHemisphere("n2", "south", MAP.n2)} />);
    const strip = screen.getByTestId("hemi-strip");
    expect(strip).toHaveAttribute("aria-hidden", "true");
    expect(strip.querySelector("[data-side='north']")!.className).toContain("bg-gold");
    expect(strip.querySelector("[data-side='south']")!.className).not.toContain("bg-gold");
    // 12.5° N sits just north of the middle; Atlas's pin at 3° S just south of it.
    expect(screen.getByTestId("hemi-strip-photo").style.left).toBe(`${((12.5 + 90) / 180) * 100}%`);
    expect(screen.getByTestId("hemi-strip-atlas").style.left).toBe(`${((-3 + 90) / 180) * 100}%`);
  });

  it("keeps a mark near a pole inside the strip, and leaves Atlas off a photo it never pinned", () => {
    render(<HemiStrip result={judgeHemisphere("n3", "north", { lat: 89, atlasLat: null })} />);
    expect(screen.getByTestId("hemi-strip-photo").style.left).toBe("94%");
    expect(screen.queryByTestId("hemi-strip-atlas")).toBeNull();
  });
});

describe("a friend's North or south? challenge", () => {
  // The friend called the first two of seed 0's deal right and missed the third.
  const FRIEND = `${ORDER.slice(0, 3).join(".")}_0_2`;

  afterEach(() => window.history.replaceState(null, "", "/"));

  function clipboard() {
    const box = { sent: "" };
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (t: string) => void (box.sent = t) },
      configurable: true,
    });
    return box;
  }

  function linked(value: string) {
    window.history.replaceState(null, "", `/north-or-south?challenge=${value}&x=1`);
    return setup();
  }

  /** Call the photo on screen, right or wrong, and return the answer card. */
  async function call(n: number, right: boolean) {
    await waitFor(() => expect(photoId()).toBe(ORDER[n]));
    const truth = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`hemi-${right ? truth : other(truth)}`));
    return { card: card(), truth };
  }

  it("deals the friend's run, shows their call once yours is in, and answers", async () => {
    expect(ORDER.length).toBeGreaterThanOrEqual(5);
    linked(FRIEND);
    expect(await screen.findByText("A friend's challenge: 2 in a row to beat.")).toBeVisible();
    // Four right, past where the friend's run ended, then a miss.
    for (let n = 0; n < 5; n++) {
      await waitFor(() => expect(photoId()).toBe(ORDER[n]));
      expect(screen.queryByTestId("hemi-friend")).toBeNull();
      const { card: c, truth } = await call(n, n < 4);
      expect(within(c).getByTestId("hemi-friend")).toHaveTextContent(
        n < 2
          ? `Your friend called it ${truth}, and got it.`
          : n === 2
            ? `Your friend called it ${other(truth)}: wrong. Their run ended here, at 2 in a row.`
            : "You're past your friend's 2 in a row.",
      );
      if (n < 4) fireEvent.click(within(c).getByRole("button", { name: "Next photo" }));
    }
    expect(screen.getByTestId("hemi-challenge-line")).toHaveTextContent(
      "Run over: 4 in a row. You beat your friend's 2 in a row by 2.",
    );
    // A challenge's photos may have been seen, so it is played for the friend only.
    expect(localStorage.getItem(BEST_HEMISPHERE_KEY)).toBeNull();

    const box = clipboard();
    fireEvent.click(within(card()).getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(screen.getByText(/Challenge link copied/)).toBeInTheDocument());
    const lines = box.sent.split("\n");
    expect(lines[0]).toMatch(/^Whereabout · North or south\?: I called 4 in a row\. Atlas got/);
    expect(lines[1]).toBe("That beats your 2. Your turn to read the sun.");
    expect(lines[2]).toBe(
      `http://localhost:3000/north-or-south?challenge=${ORDER.slice(0, 5).join(".")}_0_4`,
    );
    expect(within(card()).getByRole("button", { name: "Share head to head" })).toBeVisible();

    // A fresh run leaves the link behind.
    fireEvent.click(within(card()).getByRole("button", { name: "Start a fresh run" }));
    await waitFor(() =>
      expect(
        screen.getByText("North or south? Which side of the equator was it taken on?"),
      ).toBeVisible(),
    );
    expect(window.location.search).toBe("?x=1");
  });

  it("says when a link is cut short or its photos have gone, and deals a fresh run", async () => {
    linked(`${ORDER.slice(0, 3).join(".")}_0_0`);
    expect(await screen.findByText(/That challenge link was cut short/)).toBeVisible();
    await waitFor(() => expect(photoId()).toBe(ORDER[0]));
    expect(window.location.search).toBe("?x=1");
    cleanup();
    linked("n1.gone_0_1");
    expect(
      await screen.findByText(/That challenge's photos aren't in the game any more/),
    ).toBeVisible();
  });

  it("offers a challenge from the end of a free run, with the seed it was dealt from", async () => {
    setup();
    await call(0, true);
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
    await call(1, false);
    expect(screen.queryByTestId("hemi-friend")).toBeNull();
    expect(within(card()).queryByRole("button", { name: "Share head to head" })).toBeNull();
    const box = clipboard();
    fireEvent.click(within(card()).getByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(box.sent).not.toBe(""));
    expect(box.sent.split("\n").slice(1)).toEqual([
      "Same photos, same order: north or south of the equator, until your first miss.",
      `http://localhost:3000/?challenge=${ORDER.slice(0, 2).join(".")}_0_1`,
    ]);
  });
});

describe("North or south? near the line", () => {
  it("deals only the photos inside the tropics and keeps a best of its own", async () => {
    const game = gameFor(RECORDS);
    render(
      <NorthOrSouth
        deck={game.deck}
        hemisphere={MAP}
        loadRecords={game.loadRecords}
        random={() => 0}
        nearTheLine
      />,
    );
    expect(
      screen.getByText("North or south? near the line: every photo is inside the tropics."),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Free runs" })).toHaveAttribute(
      "href",
      "/north-or-south",
    );
    expect(screen.queryByRole("link", { name: "Near the line" })).toBeNull();
    const seen: string[] = [];
    for (;;) {
      const truth = await truthOnScreen();
      seen.push(photoId()!);
      fireEvent.click(screen.getByTestId(`hemi-${truth}`));
      fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
      if (screen.queryByText("You called every photo")) break;
    }
    // n2 (12.5°) and s2 (-14.2°) are the only photos inside the tropics.
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((id) => ["n2", "s2"].includes(id))).toBe(true);
    expect(localStorage.getItem(BEST_HEMI_TROPICS_KEY)).toBe(String(seen.length));
    expect(localStorage.getItem(BEST_HEMISPHERE_KEY)).toBeNull();
  });

  it("is linked from the free runs", async () => {
    setup();
    expect(screen.getByRole("link", { name: "Near the line" })).toHaveAttribute(
      "href",
      "/north-or-south/near-the-line",
    );
  });
});

describe("North or south? practice", () => {
  const practise = () => {
    const game = gameFor(RECORDS);
    render(
      <NorthOrSouth
        deck={game.deck}
        hemisphere={MAP}
        loadRecords={game.loadRecords}
        random={() => 0}
        practice
      />,
    );
  };

  it("asks for a miss first when there is nothing to practise", async () => {
    practise();
    expect(await screen.findByText("Nothing to practise yet")).toBeVisible();
    expect(screen.getByRole("link", { name: "Play North or south?" })).toHaveAttribute(
      "href",
      "/north-or-south",
    );
  });

  it("deals the side you miss, never sets a best and sends no challenge", async () => {
    // Two southern photos called north: south is the side to practise.
    localStorage.setItem(
      HEMI_CALLS_KEY,
      JSON.stringify([
        { truth: 1, pick: 0, atlas: 1 },
        { truth: 1, pick: 0, atlas: null },
        { truth: 0, pick: 0, atlas: 0 },
      ]),
    );
    practise();
    expect(
      await screen.findByText(
        "North or south?, practice: mostly photos south of the equator, the side you miss most. It never counts as a best.",
      ),
    ).toBeVisible();
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free runs" })).toHaveAttribute(
      "href",
      "/north-or-south",
    );
    const truth = await truthOnScreen();
    expect(photoId()).toBe(dealHemiPractice(MAP, "south", 0)[0]);
    fireEvent.click(screen.getByTestId(`hemi-${truth}`));
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
    const next = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`hemi-${other(next)}`));
    expect(within(card()).getByText("Run over: 1 in a row.")).toBeVisible();
    expect(within(card()).queryByRole("button", { name: /Challenge a friend/ })).toBeNull();
    expect(localStorage.getItem(BEST_HEMISPHERE_KEY)).toBeNull();
    // The calls still feed Your sense of the hemispheres.
    expect(JSON.parse(localStorage.getItem(HEMI_CALLS_KEY)!)).toHaveLength(5);
  });
});
