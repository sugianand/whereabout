import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameRecord } from "@/lib/game/deck";
import {
  BEST_EAST_WEST_KEY,
  BEST_EW_GREENWICH_KEY,
  dealEastWest,
  judgeEastWest,
  meridianSideOf,
  type EastWestMap,
  type MeridianSide,
} from "@/lib/game/eastWest";
import { EW_DAILY_KEY, dailyEwOrder, ewCall } from "@/lib/game/ewDaily";
import type { CatalogPhoto } from "@/lib/game/types";
import { gameFor } from "@/test/deck";

import EastOrWest, { MeridianStrip, eastWestAtlasLine, eastWestTruthLine } from "./EastOrWest";

function record(id: string, lng: number, pinned: boolean): GameRecord {
  const photo: CatalogPhoto = {
    id,
    imageUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/1280px-${id}.jpg`,
    lng,
    lat: 40,
    place: `Place ${id}`,
    country: "ES",
    credit: { author: "A. Photographer", license: "CC BY 4.0", sourceUrl: `https://c/${id}` },
  };
  const atlas = pinned
    ? { lng: 0, lat: 40, confidence: 0.5, topCountries: [{ country: "ES", p: 0.5 }], clues: [] }
    : null;
  return { photo, atlas };
}

// Three photos each side; Atlas is right on some, wrong on one, and sat one out.
const MAP: EastWestMap = {
  w1: { lng: -3.7, atlasLng: -8.6 },
  w2: { lng: -1.5, atlasLng: 2.3 },
  w3: { lng: -74, atlasLng: null },
  e1: { lng: 2.4, atlasLng: 2.2 },
  e2: { lng: 139.7, atlasLng: 135 },
  e3: { lng: 31.2, atlasLng: 29 },
};
const RECORDS = Object.keys(MAP).map((id) => record(id, MAP[id].lng, MAP[id].atlasLng !== null));
// random() = 0 deals from seed 0.
const ORDER = dealEastWest(MAP, 0);
const other = (s: MeridianSide): MeridianSide => (s === "west" ? "east" : "west");

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function setup(map: EastWestMap = MAP) {
  const game = gameFor(RECORDS);
  const loadRecords = vi.fn(game.loadRecords);
  render(<EastOrWest deck={game.deck} eastWest={map} loadRecords={loadRecords} random={() => 0} />);
  return { loadRecords };
}

const photoId = () => screen.getByTestId("ew-photo").getAttribute("data-photo");
const streak = () => screen.getByText("Streak").nextElementSibling;
const card = () => screen.getByRole("region");

/** Wait for the photo on screen and return the side of Greenwich it was taken on. */
async function truthOnScreen(): Promise<MeridianSide> {
  await waitFor(() => expect(screen.getByTestId("ew-west")).toBeEnabled());
  return meridianSideOf(MAP[photoId()!].lng);
}

describe("EastOrWest", () => {
  it("deals the run in the coin's order, west then east, nothing shown before a call", async () => {
    expect(ORDER.length).toBeGreaterThanOrEqual(2);
    setup();
    await truthOnScreen();
    expect(photoId()).toBe(ORDER[0]);
    const [west, east] = within(screen.getByRole("group")).getAllByRole("button");
    expect(west).toHaveTextContent("West");
    expect(east).toHaveTextContent("East");
    expect(screen.queryByRole("region")).toBeNull();
    expect(streak()).toHaveTextContent("0");
  });

  it("plays on while the calls are right, by tap and by key, and keeps the best after each", async () => {
    setup();
    const first = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`ew-${first}`));
    expect(within(card()).getByRole("heading")).toHaveTextContent("Right");
    expect(streak()).toHaveTextContent("1");
    expect(localStorage.getItem(BEST_EAST_WEST_KEY)).toBe("1");
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));

    const second = await truthOnScreen();
    expect(photoId()).toBe(ORDER[1]);
    fireEvent.keyDown(window, { key: second === "west" ? "1" : "2" });
    expect(within(card()).getByRole("heading")).toHaveTextContent("Right");
    expect(streak()).toHaveTextContent("2");
    expect(localStorage.getItem(BEST_EAST_WEST_KEY)).toBe("2");
  });

  it("ends the run at the first miss, says so, and deals a new run from the card", async () => {
    localStorage.setItem(BEST_EAST_WEST_KEY, "5");
    setup();
    const first = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`ew-${other(first)}`));

    expect(within(card()).getByRole("heading")).toHaveTextContent("Wrong");
    expect(card()).toHaveTextContent("Run over: 0 in a row. Your best is 5 in a row.");
    expect(localStorage.getItem(BEST_EAST_WEST_KEY)).toBe("5");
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
    fireEvent.click(screen.getByTestId(`ew-${first}`));
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
    const second = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`ew-${other(second)}`));
    expect(card()).toHaveTextContent("Run over: 1 in a row. That's your new best!");
  });

  it("says there is nothing to play when one side of Greenwich has no photos", async () => {
    setup({ e1: MAP.e1, e2: MAP.e2 });
    expect(
      await screen.findByRole("heading", { name: "No photos to play yet" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
  });
});

describe("EastOrWest, today's run", () => {
  const DAY = "2026-12-12";
  const now = () => new Date(`${DAY}T18:48:00Z`);
  const order = dailyEwOrder(MAP, DAY);
  const daySide = (n: number) => meridianSideOf(MAP[order[n]].lng);
  const kept = () => JSON.parse(localStorage.getItem(EW_DAILY_KEY)!)[DAY];

  function play() {
    const game = gameFor(RECORDS);
    return render(
      <EastOrWest deck={game.deck} eastWest={MAP} loadRecords={game.loadRecords} daily now={now} />,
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
      "/east-or-west",
    );
    fireEvent.click(screen.getByTestId(`ew-${daySide(0)}`));
    await screen.findByRole("button", { name: "Next photo" });
    expect(kept().calls).toEqual([ewCall(order[0], daySide(0), MAP[order[0]])]);
    first.unmount();

    // A reload carries on at the next photo, with the streak so far: no fresh start.
    play();
    await truthOnScreen();
    expect(photoId()).toBe(order[1]);
    expect(streak()).toHaveTextContent("1");

    fireEvent.click(screen.getByTestId(`ew-${other(daySide(1))}`));
    expect(within(card()).getByRole("heading")).toHaveTextContent("Wrong");
    expect(card()).toHaveTextContent("Today's run is over: 1 in a row.");
    expect(within(card()).queryByRole("button", { name: "Start a new run" })).toBeNull();
    expect(within(card()).getByRole("link", { name: "Play a free run" })).toHaveAttribute(
      "href",
      "/east-or-west",
    );
    expect(kept().calls).toHaveLength(2);
    // Today's run never touches the free runs' best.
    expect(localStorage.getItem(BEST_EAST_WEST_KEY)).toBeNull();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    fireEvent.click(within(card()).getByRole("button", { name: "Share today's run" }));
    expect(await within(card()).findByText("Result copied. Paste it anywhere.")).toBeVisible();
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toMatch(/^Whereabout · East or west\? · 2026-12-12\n🧭 1 photo in a row\n🟩🟥\n/);
    for (const r of RECORDS) {
      expect(text).not.toContain(r.photo.id);
      expect(text).not.toContain(r.photo.place);
    }
  });

  it("shows the day's result instead of dealing it again once it has ended", async () => {
    const calls = [ewCall(order[0], daySide(0), MAP[order[0]])];
    calls.push(ewCall(order[1], other(daySide(1)), MAP[order[1]]));
    localStorage.setItem(EW_DAILY_KEY, JSON.stringify({ [DAY]: { calls } }));
    play();
    expect(await screen.findByRole("heading", { name: "1 in a row" })).toBeInTheDocument();
    expect(
      screen.getByText(/That's today's run played\..*The next run is dealt in 5h 12m\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share today's run" })).toHaveFocus();
    expect(screen.queryByTestId("ew-west")).toBeNull();
  });

  it("starts the day afresh when the kept calls aren't the day's own", async () => {
    const forged = { ...ewCall(order[0], daySide(0), MAP[order[0]]), lng: 0.5 };
    localStorage.setItem(EW_DAILY_KEY, JSON.stringify({ [DAY]: { calls: [forged] } }));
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
      fireEvent.click(screen.getByTestId(`ew-${daySide(n)}`));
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
      "/east-or-west/daily",
    );
  });
});

describe("East or west? near Greenwich", () => {
  it("deals only the photos near the prime meridian and keeps a best of its own", async () => {
    const game = gameFor(RECORDS);
    render(
      <EastOrWest
        deck={game.deck}
        eastWest={MAP}
        loadRecords={game.loadRecords}
        random={() => 0}
        nearGreenwich
      />,
    );
    expect(
      screen.getByText("East or west? near Greenwich: every photo is within 15° of the meridian."),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Free runs" })).toHaveAttribute(
      "href",
      "/east-or-west",
    );
    expect(screen.queryByRole("link", { name: "Near Greenwich" })).toBeNull();
    const seen: string[] = [];
    for (;;) {
      const truth = await truthOnScreen();
      seen.push(photoId()!);
      fireEvent.click(screen.getByTestId(`ew-${truth}`));
      fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));
      if (screen.queryByText("You called every photo")) break;
    }
    // w1 (3.7° W), w2 (1.5° W) and e1 (2.4° E) are the only photos within 15° of Greenwich.
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((id) => ["w1", "w2", "e1"].includes(id))).toBe(true);
    expect(localStorage.getItem(BEST_EW_GREENWICH_KEY)).toBe(String(seen.length));
    expect(localStorage.getItem(BEST_EAST_WEST_KEY)).toBeNull();
  });

  it("is linked from the free runs", async () => {
    setup();
    expect(screen.getByRole("link", { name: "Near Greenwich" })).toHaveAttribute(
      "href",
      "/east-or-west/near-greenwich",
    );
  });
});

describe("the answer's words", () => {
  it("gives the longitude and the side, and what Atlas called from its pin", () => {
    const madrid = judgeEastWest("w1", "west", MAP.w1);
    expect(eastWestTruthLine(madrid)).toBe("4° W: west of Greenwich.");
    expect(eastWestAtlasLine(madrid)).toBe("Atlas called west, from its pin at 9° W, and got it.");
    const fooled = judgeEastWest("w2", "west", MAP.w2);
    expect(eastWestAtlasLine(fooled)).toBe(
      "Atlas called east, from its pin at 2° E, wrong: a slip, its pin 2.3° past Greenwich.",
    );
    const unpinned = judgeEastWest("w3", "west", MAP.w3);
    expect(eastWestAtlasLine(unpinned)).toBe("Atlas never pinned this photo.");
    expect(eastWestTruthLine(judgeEastWest("e2", "east", MAP.e2))).toBe(
      "140° E: east of Greenwich.",
    );
  });
});

describe("Atlas's wrong side", () => {
  const call = (lng: number, atlasLng: number) =>
    eastWestAtlasLine(judgeEastWest("x", "west", { lng, atlasLng }));

  it("calls a pin a few degrees over Greenwich a slip, and one far over it a wild miss", () => {
    expect(call(-8.6, 4.9)).toBe(
      "Atlas called east, from its pin at 5° E, wrong: a slip, its pin 4.9° past Greenwich.",
    );
    expect(call(-8.6, 5)).toBe(
      "Atlas called east, from its pin at 5° E, wrong: a wild miss, its pin 5.0° past Greenwich.",
    );
    expect(call(-74, 31.2)).toBe(
      "Atlas called east, from its pin at 31° E, wrong: a wild miss, its pin 31° past Greenwich.",
    );
  });

  it("measures a pin near the 180th meridian from that line, not from Greenwich", () => {
    expect(call(-178.2, 178.4)).toBe(
      "Atlas called east, from its pin at 178° E, wrong: a slip, its pin 1.6° past the 180th meridian.",
    );
    expect(call(150, -120)).toBe(
      "Atlas called west, from its pin at 120° W, wrong: a wild miss, its pin 60° past the 180th meridian.",
    );
  });
});

describe("MeridianStrip", () => {
  it("lights the photo's side, and marks the photo above the strip and Atlas's pin below it", () => {
    render(<MeridianStrip result={judgeEastWest("w2", "west", MAP.w2)} />);
    const strip = screen.getByTestId("ew-strip");
    expect(strip).toHaveAttribute("aria-hidden", "true");
    expect(strip.querySelector("[data-side='west']")!.className).toContain("bg-gold");
    expect(strip.querySelector("[data-side='east']")!.className).not.toContain("bg-gold");
    // 1.5° W sits just west of Greenwich in the middle; Atlas's pin at 2.3° E just east of it.
    expect(screen.getByTestId("ew-strip-photo").style.left).toBe(`${((-1.5 + 180) / 360) * 100}%`);
    expect(screen.getByTestId("ew-strip-atlas").style.left).toBe(`${((2.3 + 180) / 360) * 100}%`);
  });

  it("keeps a mark near the 180th meridian inside the strip, and leaves Atlas off a photo it never pinned", () => {
    render(<MeridianStrip result={judgeEastWest("e9", "east", { lng: 178, atlasLng: null })} />);
    expect(screen.getByTestId("ew-strip-photo").style.left).toBe("94%");
    expect(screen.queryByTestId("ew-strip-atlas")).toBeNull();
  });
});
