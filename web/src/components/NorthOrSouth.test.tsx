import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameRecord } from "@/lib/game/deck";
import {
  BEST_HEMISPHERE_KEY,
  dealHemisphere,
  hemisphereOf,
  judgeHemisphere,
  type Hemisphere,
  type HemisphereMap,
} from "@/lib/game/hemisphere";
import type { CatalogPhoto } from "@/lib/game/types";
import { gameFor } from "@/test/deck";

import NorthOrSouth, { HemiStrip, hemisphereAtlasLine, hemisphereTruthLine } from "./NorthOrSouth";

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
    expect(card()).toHaveTextContent("Run over: 1 in a row. Your best is 5 in a row.");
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

describe("the answer's lines", () => {
  it("give the latitude and side, and Atlas's call from its pin", () => {
    const right = judgeHemisphere("s1", "south", MAP.s1);
    expect(hemisphereTruthLine(right)).toBe("33.9° S: south of the equator.");
    expect(hemisphereAtlasLine(right)).toBe(
      "Atlas called south, from its pin at 30.0° S, and got it.",
    );
    const fooled = judgeHemisphere("n2", "north", MAP.n2);
    expect(hemisphereTruthLine(fooled)).toBe("12.5° N: north of the equator.");
    expect(hemisphereAtlasLine(fooled)).toBe("Atlas called south, from its pin at 3.0° S, wrong.");
    expect(hemisphereAtlasLine(judgeHemisphere("n3", "south", MAP.n3))).toBe(
      "Atlas never pinned this photo.",
    );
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
