import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameRecord } from "@/lib/game/deck";
import {
  BEST_EAST_WEST_KEY,
  dealEastWest,
  judgeEastWest,
  meridianSideOf,
  type EastWestMap,
  type MeridianSide,
} from "@/lib/game/eastWest";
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

describe("the answer's words", () => {
  it("gives the longitude and the side, and what Atlas called from its pin", () => {
    const madrid = judgeEastWest("w1", "west", MAP.w1);
    expect(eastWestTruthLine(madrid)).toBe("4° W: west of Greenwich.");
    expect(eastWestAtlasLine(madrid)).toBe("Atlas called west, from its pin at 9° W, and got it.");
    const fooled = judgeEastWest("w2", "west", MAP.w2);
    expect(eastWestAtlasLine(fooled)).toBe("Atlas called east, from its pin at 2° E, wrong.");
    const unpinned = judgeEastWest("w3", "west", MAP.w3);
    expect(eastWestAtlasLine(unpinned)).toBe("Atlas never pinned this photo.");
    expect(eastWestTruthLine(judgeEastWest("e2", "east", MAP.e2))).toBe(
      "140° E: east of Greenwich.",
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
