import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameRecord } from "@/lib/game/deck";
import {
  BEST_FOUR_CORNERS_KEY,
  CORNERS,
  cornerOf,
  dealFourCorners,
  judgeFourCorners,
  type Corner,
  type FourCornersMap,
} from "@/lib/game/fourCorners";
import type { CatalogPhoto } from "@/lib/game/types";
import { gameFor } from "@/test/deck";

import FourCorners, {
  CornersSquare,
  formatPlace,
  fourCornersAtlasLine,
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

function setup(map: FourCornersMap = MAP) {
  const game = gameFor(RECORDS);
  const loadRecords = vi.fn(game.loadRecords);
  render(<FourCorners deck={game.deck} corners={map} loadRecords={loadRecords} random={() => 0} />);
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
    fireEvent.click(within(card()).getByRole("button", { name: "Next photo" }));

    const second = await truthOnScreen();
    expect(photoId()).toBe(ORDER[1]);
    fireEvent.keyDown(window, { key: String(CORNERS.indexOf(second) + 1) });
    expect(within(card()).getByRole("heading")).toHaveTextContent("Right");
    expect(streak()).toHaveTextContent("2");
    expect(localStorage.getItem(BEST_FOUR_CORNERS_KEY)).toBe("2");
  });

  it("ends the run at the first miss, says so, and deals a new run from the card", async () => {
    localStorage.setItem(BEST_FOUR_CORNERS_KEY, "5");
    setup();
    const first = await truthOnScreen();
    fireEvent.click(screen.getByTestId(`fc-${wrong(first)}`));

    expect(within(card()).getByRole("heading")).toHaveTextContent("Wrong");
    expect(card()).toHaveTextContent("Run over: 0 in a row. Your best is 5 in a row.");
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

describe("the answer's words", () => {
  it("gives the place and the quarter, and what Atlas called and which line it crossed", () => {
    expect(formatPlace({ lat: -33.9, lng: 151.2 })).toBe("34° S, 151° E");
    const madrid = judgeFourCorners("nw1", "nw", MAP.nw1);
    expect(fourCornersTruthLine(madrid)).toBe("40° N, 4° W: the north-west quarter.");
    expect(fourCornersAtlasLine(madrid)).toBe(
      "Atlas called north-east, from its pin at 49° N, 2° E, wrong side of Greenwich.",
    );
    expect(fourCornersAtlasLine(judgeFourCorners("ne1", "ne", MAP.ne1))).toBe(
      "Atlas called north-east, from its pin at 50° N, 9° E, and got it.",
    );
    expect(fourCornersAtlasLine(judgeFourCorners("sw2", "sw", MAP.sw2))).toBe(
      "Atlas called north-west, from its pin at 5° N, 74° W, wrong side of the equator.",
    );
    expect(fourCornersAtlasLine(judgeFourCorners("se2", "se", MAP.se2))).toBe(
      "Atlas called north-west, from its pin at 9° N, 8° W, wrong side of the equator and Greenwich.",
    );
    expect(fourCornersAtlasLine(judgeFourCorners("nw2", "nw", MAP.nw2))).toBe(
      "Atlas never pinned this photo.",
    );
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
