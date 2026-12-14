import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameRecord } from "@/lib/game/deck";
import { FC_DAILY_KEY, dailyFcOrder, fcCall } from "@/lib/game/fcDaily";
import {
  BEST_FC_CROSS_KEY,
  BEST_FOUR_CORNERS_KEY,
  CORNERS,
  FC_SPREAD_KEY,
  cornerOf,
  cornerTally,
  dealFcPractice,
  dealFourCorners,
  judgeFourCorners,
  type Corner,
  type FourCornersMap,
} from "@/lib/game/fourCorners";
import { QUARTER_CALLS_KEY, loadQuarterCalls } from "@/lib/game/quarterSense";
import type { CatalogPhoto } from "@/lib/game/types";
import { gameFor } from "@/test/deck";

import FourCorners, {
  CornersSquare,
  CornersTally,
  formatPlace,
  fourCornersAtlasLine,
  fourCornersMissLine,
  fourCornersTruthLine,
} from "./FourCorners";

function record(id: string, lat: number, lng: number, pinned: boolean): GameRecord {
  const photo: CatalogPhoto = {
    id,
    imageUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/1280px-${id}.jpg`,
    lng,
    lat,
    place: `Place ${id}`,
    country: "ES",
    credit: { author: "A. Photographer", license: "CC BY 4.0", sourceUrl: `https://c/${id}` },
  };
  const atlas = pinned
    ? { lng: 0, lat: 40, confidence: 0.5, topCountries: [{ country: "ES", p: 0.5 }], clues: [] }
    : null;
  return { photo, atlas };
}

// Two photos in each quarter; Atlas is right on some, wrong on others, and sat one out.
const MAP: FourCornersMap = {
  nw1: { lat: 40.4, lng: -3.7, atlas: { lat: 48.9, lng: 2.4 } },
  nw2: { lat: 40.7, lng: -74, atlas: null },
  ne1: { lat: 48.9, lng: 2.4, atlas: { lat: 50.1, lng: 8.7 } },
  ne2: { lat: 35.7, lng: 139.7, atlas: { lat: 34.7, lng: 135.5 } },
  sw1: { lat: -33.4, lng: -70.7, atlas: { lat: -34.6, lng: -58.4 } },
  sw2: { lat: -12, lng: -77, atlas: { lat: 4.7, lng: -74.1 } },
  se1: { lat: -33.9, lng: 151.2, atlas: { lat: -37.8, lng: 145 } },
  se2: { lat: -1.3, lng: 36.8, atlas: { lat: 9, lng: -8 } },
};
const RECORDS = Object.keys(MAP).map((id) =>
  record(id, MAP[id].lat, MAP[id].lng, MAP[id].atlas !== null),
);
// random() = 0 deals from seed 0.
const ORDER = dealFourCorners(MAP, 0);
const wrong = (c: Corner): Corner => (c === "ne" ? "sw" : "ne");

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function setup(map: FourCornersMap = MAP, r = 0) {
  const game = gameFor(RECORDS);
  const loadRecords = vi.fn(game.loadRecords);
  render(<FourCorners deck={game.deck} corners={map} loadRecords={loadRecords} random={() => r} />);
  return { loadRecords };
}

const photoId = () => screen.getByTestId("fc-photo").getAttribute("data-photo");
const streak = () => screen.getByText("Streak").nextElementSibling;
const card = () => screen.getByRole("region");

/** Wait for the photo on screen and return the quarter it was taken in. */
async function truthOnScreen(): Promise<Corner> {
  await waitFor(() => expect(screen.getByTestId("fc-nw")).toBeEnabled());
  return cornerOf(MAP[photoId()!]);
}

describe("FourCorners", () => {
  it("deals the run in the die's order, four quarters laid out as on a map", async () => {
    expect(ORDER.length).toBeGreaterThanOrEqual(2);
    setup();
    await truthOnScreen();
    expect(photoId()).toBe(ORDER[0]);
    const buttons = within(screen.getByRole("group")).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual([
      "North-west ↖ north and west",
      "North-east north and east ↗",
      "South-west ↙ south and west",
      "South-east south and east ↘",
    ]);
    expect(buttons.map((b) => b.getAttribute("aria-keyshortcuts"))).toEqual(["1", "2", "3", "4"]);
    expect(screen.queryByRole("region")).toBeNull();
    expect(streak()).toHaveTextContent("0");
  });

  it("plays on while the calls are right, by tap and by key, and keeps the best after each", async () => {
    setup();
    const first = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`fc-${first}`));
    expect(within(card()).getByRole("heading")).toHaveTextContent("Right");
    expect(streak()).toHaveTextContent("1");
    expect(localStorage.getItem(BEST_FOUR_CORNERS_KEY)).toBe("1");
    // The tally by quarter waits for the run to end.
    expect(screen.queryByTestId("fc-tally")).toBeNull();
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));

    const second = await truthOnScreen();
    expect(photoId()).toBe(ORDER[1]);
    fireEvent.keyDown(window, { key: String(CORNERS.indexOf(second) + 1) });
    expect(within(card()).getByRole("heading")).toHaveTextContent("Right");
    expect(streak()).toHaveTextContent("2");
    expect(localStorage.getItem(BEST_FOUR_CORNERS_KEY)).toBe("2");
    // Each call is kept once for Your sense of the quarters, right ones as their own quarter.
    expect(loadQuarterCalls().map((c) => [c.truth, c.pick])).toEqual([
      [CORNERS.indexOf(first), CORNERS.indexOf(first)],
      [CORNERS.indexOf(second), CORNERS.indexOf(second)],
    ]);
  });

  it("keeps how evenly a free run covered the quarters, for the Four winds stamp", async () => {
    // random() = 0.9 deals all eight photos, two from each quarter.
    setup(MAP, 0.9);
    const right = Object.fromEntries(CORNERS.map((c) => [c, 0])) as Record<Corner, number>;
    for (;;) {
      const truth = await truthOnScreen();
      fireEvent.click(screen.getByTestId(`fc-${truth}`));
      right[truth]++;
      const spread = Math.min(...Object.values(right));
      // Stored only once every quarter has a right call, and raised as the run evens out.
      expect(localStorage.getItem(FC_SPREAD_KEY)).toBe(spread === 0 ? null : String(spread));
      fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
      if (screen.queryByText(/You called every photo/)) break;
    }
    expect(right).toEqual({ nw: 2, ne: 2, sw: 2, se: 2 });
    expect(localStorage.getItem(FC_SPREAD_KEY)).toBe("2");
  });

  it("ends the run at the first miss, says so, and deals a new run from the card", async () => {
    localStorage.setItem(BEST_FOUR_CORNERS_KEY, "5");
    setup();
    const first = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`fc-${wrong(first)}`));

    expect(within(card()).getByRole("heading")).toHaveTextContent("Wrong");
    expect(card()).toHaveTextContent("Run over: 0 in a row. Your best is 5 in a row.");
    // The run's one photo is tallied under its own quarter as a miss; the others had none.
    const tally = within(card()).getByRole("list", { name: "This run by quarter" });
    const cell = tally.querySelector(`[data-corner='${first}']`)!;
    expect(cell).toHaveTextContent("You 0 of 1.");
    for (const c of CORNERS.filter((c) => c !== first))
      expect(tally.querySelector(`[data-corner='${c}']`)).toHaveTextContent("No photos");
    expect(localStorage.getItem(BEST_FOUR_CORNERS_KEY)).toBe("5");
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
    fireEvent.click(screen.getByTestId(`fc-${first}`));
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
    const second = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`fc-${wrong(second)}`));
    expect(card()).toHaveTextContent("Run over: 1 in a row. That's your new best!");
  });

  it("says there is nothing to play when a quarter of the globe has no photos", async () => {
    const noSouthWest = Object.fromEntries(
      Object.entries(MAP).filter(([id]) => !id.startsWith("sw")),
    );
    setup(noSouthWest);
    expect(
      await screen.findByRole("heading", { name: "No photos to play yet" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
  });
});

describe("Four corners near the cross", () => {
  it("deals only the photos near the equator or Greenwich and keeps a best of its own", async () => {
    const game = gameFor(RECORDS);
    render(
      <FourCorners
        deck={game.deck}
        corners={MAP}
        loadRecords={game.loadRecords}
        random={() => 0}
        nearCross
      />,
    );
    expect(
      screen.getByText(
        "Four corners near the cross: every photo is within 15° of the equator or Greenwich.",
      ),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Free runs" })).toHaveAttribute(
      "href",
      "/four-corners",
    );
    expect(screen.queryByRole("link", { name: "Near the cross" })).toBeNull();
    const seen: string[] = [];
    for (;;) {
      const truth = await truthOnScreen();
      seen.push(photoId()!);
      fireEvent.click(screen.getByTestId(`fc-${truth}`));
      fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
      if (screen.queryByText(/You called every photo/)) break;
    }
    // Madrid, Paris, Lima and Nairobi are the only photos within 15° of either line.
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((id) => ["nw1", "ne1", "sw2", "se2"].includes(id))).toBe(true);
    expect(localStorage.getItem(BEST_FC_CROSS_KEY)).toBe(String(seen.length));
    expect(localStorage.getItem(BEST_FOUR_CORNERS_KEY)).toBeNull();
  });

  it("is linked from the free runs", () => {
    setup();
    expect(screen.getByRole("link", { name: "Near the cross" })).toHaveAttribute(
      "href",
      "/four-corners/near-the-cross",
    );
    expect(screen.getByRole("link", { name: "Today's run" })).toHaveAttribute(
      "href",
      "/four-corners/daily",
    );
  });
});

describe("FourCorners, today's run", () => {
  const DAY = "2026-12-13";
  const now = () => new Date(`${DAY}T18:48:00Z`);
  const order = dailyFcOrder(MAP, DAY);
  const dayCorner = (n: number) => cornerOf(MAP[order[n]]);
  const kept = () => JSON.parse(localStorage.getItem(FC_DAILY_KEY)!)[DAY];

  function play() {
    const game = gameFor(RECORDS);
    return render(
      <FourCorners deck={game.deck} corners={MAP} loadRecords={game.loadRecords} daily now={now} />,
    );
  }

  it("deals the day's photos, picks the run back up after a reload, and ends on a miss", async () => {
    expect(order.length).toBeGreaterThanOrEqual(2);
    const first = play();
    await truthOnScreen();
    expect(photoId()).toBe(order[0]);
    expect(screen.getByText(/today's run \(2026-12-13\)/)).toBeInTheDocument();
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free runs" })).toHaveAttribute(
      "href",
      "/four-corners",
    );
    fireEvent.click(screen.getByTestId(`fc-${dayCorner(0)}`));
    await screen.findByRole("button", { name: "Next photo" });
    expect(kept().calls).toEqual([fcCall(order[0], dayCorner(0), MAP[order[0]])]);
    first.unmount();

    // A reload carries on at the next photo, with the streak so far: no fresh start.
    play();
    await truthOnScreen();
    expect(photoId()).toBe(order[1]);
    expect(streak()).toHaveTextContent("1");

    fireEvent.click(screen.getByTestId(`fc-${wrong(dayCorner(1))}`));
    expect(within(card()).getByRole("heading")).toHaveTextContent("Wrong");
    expect(card()).toHaveTextContent("Today's run is over: 1 in a row.");
    expect(within(card()).queryByRole("button", { name: "Start a new run" })).toBeNull();
    expect(within(card()).getByRole("link", { name: "Play a free run" })).toHaveAttribute(
      "href",
      "/four-corners",
    );
    expect(kept().calls).toHaveLength(2);
    // Today's run never touches the free runs' best; its spread is read from the day kept.
    expect(localStorage.getItem(BEST_FOUR_CORNERS_KEY)).toBeNull();
    expect(localStorage.getItem(FC_SPREAD_KEY)).toBeNull();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(within(card()).getByRole("button", { name: "Share today's run" }));
    expect(await within(card()).findByText("Result copied. Paste it anywhere.")).toBeVisible();
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toMatch(/^Whereabout · Four corners · 2026-12-13\n🧭 1 photo in a row\n🟩🟥\n/);
    for (const r of RECORDS) {
      expect(text).not.toContain(r.photo.id);
      expect(text).not.toContain(r.photo.place);
    }
  });

  it("shows the day's result instead of dealing it again once it has ended", async () => {
    const calls = [fcCall(order[0], dayCorner(0), MAP[order[0]])];
    calls.push(fcCall(order[1], wrong(dayCorner(1)), MAP[order[1]]));
    localStorage.setItem(FC_DAILY_KEY, JSON.stringify({ [DAY]: { calls } }));
    play();
    expect(await screen.findByRole("heading", { name: "1 in a row" })).toBeInTheDocument();
    expect(
      screen.getByText(/That's today's run played\..*The next run is dealt in 5h 12m\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share today's run" })).toHaveFocus();
    expect(screen.queryByTestId("fc-nw")).toBeNull();
  });

  it("starts the day afresh when the kept calls aren't the day's own", async () => {
    // The first photo moved into whichever quarter was called, to forge a right call.
    const forged = { ...fcCall(order[0], "sw", MAP[order[0]]), lat: -10, lng: -10 };
    localStorage.setItem(FC_DAILY_KEY, JSON.stringify({ [DAY]: { calls: [forged] } }));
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
      fireEvent.click(screen.getByTestId(`fc-${dayCorner(n)}`));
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
      "/four-corners/daily",
    );
  });
});

describe("the answer's words", () => {
  it("gives the place and the quarter, and what Atlas called and which line it crossed", () => {
    expect(formatPlace({ lat: -33.9, lng: 151.2 })).toBe("34° S, 151° E");
    const madrid = judgeFourCorners("nw1", "nw", MAP.nw1);
    expect(fourCornersTruthLine(madrid)).toBe("40° N, 4° W: the north-west quarter.");
    expect(fourCornersAtlasLine(madrid)).toBe(
      "Atlas called north-east, from its pin at 49° N, 2° E, wrong: a slip, its pin 2.4° past Greenwich.",
    );
    expect(fourCornersAtlasLine(judgeFourCorners("ne1", "ne", MAP.ne1))).toBe(
      "Atlas called north-east, from its pin at 50° N, 9° E, and got it.",
    );
    expect(fourCornersAtlasLine(judgeFourCorners("sw2", "sw", MAP.sw2))).toBe(
      "Atlas called north-west, from its pin at 5° N, 74° W, wrong: a slip, its pin 4.7° past the equator.",
    );
    expect(fourCornersAtlasLine(judgeFourCorners("se2", "se", MAP.se2))).toBe(
      "Atlas called north-west, from its pin at 9° N, 8° W, wrong: a wild miss, its pin 9.0° past the equator and 8.0° past Greenwich.",
    );
    expect(fourCornersAtlasLine(judgeFourCorners("nw2", "nw", MAP.nw2))).toBe(
      "Atlas never pinned this photo.",
    );
    // Far over one line is a wild miss, though just over the other; the 180th is a line too.
    const fiji = { lat: -17.8, lng: 178.1, atlas: { lat: 3, lng: -170 } };
    expect(fourCornersAtlasLine(judgeFourCorners("fj", "se", fiji))).toBe(
      "Atlas called north-west, from its pin at 3° N, 170° W, wrong: a wild miss, its pin 3.0° past the equator and 10° past the 180th meridian.",
    );
    const samoa = { lat: -13.8, lng: -171.8, atlas: { lat: -14, lng: 178 } };
    expect(fourCornersAtlasLine(judgeFourCorners("ws", "sw", samoa))).toBe(
      "Atlas called south-east, from its pin at 14° S, 178° E, wrong: a slip, its pin 2.0° past the 180th meridian.",
    );
  });
});

describe("CornersTally", () => {
  it("lays the run's quarters out as on a map, you beside Atlas in each", () => {
    // Two right in the north-east (Atlas right on one), a miss in the south-west Atlas got,
    // and a south-east photo Atlas never pinned.
    const results = [
      judgeFourCorners("ne1", "ne", MAP.ne1),
      judgeFourCorners("ne2", "ne", { ...MAP.ne2, atlas: { lat: -5, lng: 135 } }),
      judgeFourCorners("se1", "se", { ...MAP.se1, atlas: null }),
      judgeFourCorners("sw1", "nw", MAP.sw1),
    ];
    render(<CornersTally tally={cornerTally(results)} />);
    const items = within(screen.getByRole("list", { name: "This run by quarter" })).getAllByRole(
      "listitem",
    );
    expect(items.map((li) => li.getAttribute("data-corner"))).toEqual(["nw", "ne", "sw", "se"]);
    expect(items[0]).toHaveTextContent("North-westNo photos");
    expect(items[1]).toHaveTextContent("You 2 of 2. Atlas 1 of 2.");
    expect(items[1]).toHaveTextContent("You 2/2 · Atlas 1/2");
    expect(items[2]).toHaveTextContent("You 0 of 1. Atlas 1 of 1.");
    expect(items[3]).toHaveTextContent("You 1 of 1. Atlas sat these out.");
    expect(items[3]).toHaveTextContent("You 1/1 · Atlas –");
  });
});

describe("CornersSquare", () => {
  it("lights the photo's quarter, and marks the photo and Atlas's pin where they sit", () => {
    render(<CornersSquare result={judgeFourCorners("se1", "se", MAP.se1)} />);
    const square = screen.getByTestId("fc-square");
    expect(square).toHaveAttribute("aria-hidden", "true");
    for (const corner of CORNERS) {
      const cls = square.querySelector(`[data-corner='${corner}']`)!.className;
      if (corner === "se") expect(cls).toContain("bg-gold");
      else expect(cls).not.toContain("bg-gold");
    }
    // Sydney, 33.9° S 151.2° E; Atlas's pin at Melbourne, 37.8° S 145° E.
    const photo = screen.getByTestId("fc-square-photo").style;
    expect(photo.left).toBe(`${((151.2 + 180) / 360) * 100}%`);
    expect(photo.top).toBe(`${((90 + 33.9) / 180) * 100}%`);
    const atlas = screen.getByTestId("fc-square-atlas").style;
    expect(atlas.left).toBe(`${((145 + 180) / 360) * 100}%`);
    expect(atlas.top).toBe(`${((90 + 37.8) / 180) * 100}%`);
  });

  it("leaves Atlas off a photo it never pinned", () => {
    render(<CornersSquare result={judgeFourCorners("nw2", "nw", MAP.nw2)} />);
    expect(screen.getByTestId("fc-square-photo")).toBeInTheDocument();
    expect(screen.queryByTestId("fc-square-atlas")).toBeNull();
    expect(screen.queryByText("Atlas")).toBeNull();
  });
});

describe("a friend's Four corners challenge", () => {
  // The friend called the first two of seed 0's deal right and missed the third.
  const FRIEND = `${ORDER.slice(0, 3).join(".")}_0_2`;
  const name = (c: Corner) =>
    ({ nw: "north-west", ne: "north-east", sw: "south-west", se: "south-east" })[c];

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
    window.history.replaceState(null, "", `/four-corners?challenge=${value}&x=1`);
    return setup();
  }

  /** Call the photo on screen, right or wrong, and return the answer card. */
  async function call(n: number, right: boolean) {
    await waitFor(() => expect(photoId()).toBe(ORDER[n]));
    const truth = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`fc-${right ? truth : wrong(truth)}`));
    return { card: card(), truth };
  }

  it("deals the friend's run, shows their call once yours is in, and answers", async () => {
    expect(ORDER.length).toBeGreaterThanOrEqual(5);
    linked(FRIEND);
    expect(await screen.findByText("A friend's challenge: 2 in a row to beat.")).toBeVisible();
    // Four right, past where the friend's run ended, then a miss.
    for (let n = 0; n < 5; n++) {
      await waitFor(() => expect(photoId()).toBe(ORDER[n]));
      expect(screen.queryByTestId("fc-friend")).toBeNull();
      const { card: c, truth } = await call(n, n < 4);
      expect(within(c).getByTestId("fc-friend")).toHaveTextContent(
        n < 2
          ? `Your friend called it ${name(truth)}, and got it.`
          : n === 2
            ? "Your friend called this one wrong. Their run ended here, at 2 in a row."
            : "You're past your friend's 2 in a row.",
      );
      if (n < 4) fireEvent.click(within(c).getByRole("button", { name: "Next photo" }));
    }
    expect(screen.getByTestId("fc-challenge-line")).toHaveTextContent(
      "Run over: 4 in a row. You beat your friend's 2 in a row by 2.",
    );
    // A challenge's photos may have been seen, so it is played for the friend only.
    expect(localStorage.getItem(BEST_FOUR_CORNERS_KEY)).toBeNull();
    expect(localStorage.getItem(FC_SPREAD_KEY)).toBeNull();

    const box = clipboard();
    fireEvent.click(within(card()).getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(screen.getByText(/Challenge link copied/)).toBeInTheDocument());
    const lines = box.sent.split("\n");
    expect(lines[0]).toMatch(/^Whereabout · Four corners: I called 4 in a row\. Atlas got/);
    expect(lines[1]).toBe("That beats your 2. Your turn to find the quarter.");
    expect(lines[2]).toBe(
      `http://localhost:3000/four-corners?challenge=${ORDER.slice(0, 5).join(".")}_0_4`,
    );
    expect(within(card()).getByRole("button", { name: "Share head to head" })).toBeVisible();

    // A fresh run leaves the link behind.
    fireEvent.click(within(card()).getByRole("button", { name: "Start a fresh run" }));
    await waitFor(() =>
      expect(
        screen.getByText("Four corners: which quarter of the globe was it taken in?"),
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
    linked("nw1.gone_0_1");
    expect(
      await screen.findByText(/That challenge's photos aren't in the game any more/),
    ).toBeVisible();
  });

  it("near the cross, sets aside a link naming a photo far from both lines", async () => {
    window.history.replaceState(null, "", "/four-corners/near-the-cross?challenge=ne2.nw1_0_1");
    const game = gameFor(RECORDS);
    render(
      <FourCorners
        deck={game.deck}
        corners={MAP}
        loadRecords={game.loadRecords}
        random={() => 0}
        nearCross
      />,
    );
    expect(
      await screen.findByText(/That challenge's photos aren't in the game any more/),
    ).toBeVisible();
  });

  it("offers a challenge from the end of a free run, with the seed it was dealt from", async () => {
    setup();
    await call(0, true);
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
    await call(1, false);
    expect(screen.queryByTestId("fc-friend")).toBeNull();
    expect(within(card()).queryByRole("button", { name: "Share head to head" })).toBeNull();
    const box = clipboard();
    fireEvent.click(within(card()).getByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(box.sent).not.toBe(""));
    expect(box.sent.split("\n").slice(1)).toEqual([
      "Same photos, same order: each one's quarter of the globe, until your first miss.",
      `http://localhost:3000/?challenge=${ORDER.slice(0, 2).join(".")}_0_1`,
    ]);
  });

  it("offers no challenge on today's run", async () => {
    const game = gameFor(RECORDS);
    render(
      <FourCorners
        deck={game.deck}
        corners={MAP}
        loadRecords={game.loadRecords}
        daily
        now={() => new Date("2026-12-13T12:00:00Z")}
      />,
    );
    const truth = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`fc-${wrong(truth)}`));
    expect(within(card()).queryByRole("button", { name: "Challenge a friend" })).toBeNull();
  });
});

describe("Four corners practice", () => {
  const practise = () => {
    const game = gameFor(RECORDS);
    render(
      <FourCorners
        deck={game.deck}
        corners={MAP}
        loadRecords={game.loadRecords}
        random={() => 0}
        practice
      />,
    );
  };

  it("asks for a miss first when there is nothing to practise", async () => {
    practise();
    expect(await screen.findByText("Nothing to practise yet")).toBeVisible();
    expect(screen.getByRole("link", { name: "Play Four corners" })).toHaveAttribute(
      "href",
      "/four-corners",
    );
  });

  it("deals the quarter you miss, never sets a best and sends no challenge", async () => {
    // Two south-western photos called wrong: the south-west is the quarter to practise.
    localStorage.setItem(
      QUARTER_CALLS_KEY,
      JSON.stringify([
        { truth: 2, pick: 0, atlas: 2 },
        { truth: 2, pick: 3, atlas: null },
        { truth: 1, pick: 0, atlas: 1 },
      ]),
    );
    practise();
    expect(
      await screen.findByText(
        "Four corners, practice: mostly photos from the south-west, the quarter you miss most. It never counts as a best.",
      ),
    ).toBeVisible();
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free runs" })).toHaveAttribute(
      "href",
      "/four-corners",
    );
    const truth = await truthOnScreen();
    expect(photoId()).toBe(dealFcPractice(MAP, "sw", 0)[0]);
    fireEvent.click(screen.getByTestId(`fc-${wrong(truth)}`));
    expect(card()).toHaveTextContent("Run over: 0 in a row.");
    expect(within(card()).queryByRole("button", { name: /Challenge a friend/ })).toBeNull();
    expect(localStorage.getItem(BEST_FOUR_CORNERS_KEY)).toBeNull();
    // The call still feeds Your sense of the quarters.
    expect(loadQuarterCalls()).toHaveLength(4);
  });
});

describe("the line your miss crossed", () => {
  it("names the line and how far the photo sat from it: a slip near it, a wild miss far off", () => {
    expect(fourCornersMissLine(judgeFourCorners("se2", "ne", MAP.se2))).toBe(
      "Your call crossed the equator: the photo sat 1.3° south of it, a slip.",
    );
    expect(fourCornersMissLine(judgeFourCorners("nw1", "se", MAP.nw1))).toBe(
      "Your call crossed the equator and Greenwich: the photo sat 40° north of the equator and 3.7° west of Greenwich, a wild miss.",
    );
    const fiji = { lat: -17.8, lng: 178.1, atlas: null };
    expect(fourCornersMissLine(judgeFourCorners("fj", "sw", fiji))).toBe(
      "Your call crossed the 180th meridian: the photo sat 1.9° west of it, a slip.",
    );
    expect(fourCornersMissLine(judgeFourCorners("ne1", "ne", MAP.ne1))).toBeNull();
  });

  it("shows on the answer card after a miss, and not after a right call", async () => {
    setup();
    const truth = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`fc-${truth}`));
    expect(screen.queryByTestId("fc-miss-line")).toBeNull();
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
    const next = await truthOnScreen();
    const id = photoId()!;
    fireEvent.click(screen.getByTestId(`fc-${wrong(next)}`));
    expect(screen.getByTestId("fc-miss-line")).toHaveTextContent(
      fourCornersMissLine(judgeFourCorners(id, wrong(next), MAP[id]))!,
    );
  });
});
