import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { mulberry32 } from "@/lib/game/daily";
import type { GameRecord } from "@/lib/game/deck";
import { BEST_SAME_KEY, SAME_PAIRS } from "@/lib/game/sameCountry";
import type { CatalogPhoto } from "@/lib/game/types";
import { gameFor } from "@/test/deck";

import SameCountry from "./SameCountry";

// Four countries with two photos each and eight with one, all in Europe: a whole game of four
// one-country pairs and four pairs of two neighbours.
const COUNTRIES: Record<string, string> = {
  a: "FR",
  b: "FR",
  c: "ES",
  d: "ES",
  e: "PT",
  f: "PT",
  g: "IT",
  h: "IT",
  i: "DE",
  j: "NL",
  k: "BE",
  l: "AT",
  m: "PL",
  n: "CZ",
  o: "SE",
  p: "NO",
};

// Atlas reads every photo's country right except photo "a", which it puts in Belgium.
function record(id: string): GameRecord {
  const photo: CatalogPhoto = {
    id,
    imageUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/1280px-${id}.jpg`,
    lng: 10,
    lat: 48,
    place: `Place ${id}`,
    country: COUNTRIES[id],
    credit: { author: "A. Photographer", license: "CC BY 4.0", sourceUrl: `https://c/${id}` },
  };
  const country = id === "a" ? "BE" : COUNTRIES[id];
  return {
    photo,
    atlas: { lng: 10, lat: 48, confidence: 0.7, topCountries: [{ country, p: 0.7 }], clues: [] },
  };
}

const RECORDS = Object.keys(COUNTRIES).map(record);

beforeEach(() => {
  localStorage.clear();
});

async function setup() {
  const game = gameFor(RECORDS);
  const loadRecords = vi.fn(game.loadRecords);
  render(
    <SameCountry
      deck={game.deck}
      countries={COUNTRIES}
      loadRecords={loadRecords}
      random={mulberry32(5)}
    />,
  );
  await waitFor(() => expect(callButton(true)).toBeEnabled());
  return { loadRecords };
}

const callButton = (same: boolean) =>
  screen.getByRole("button", { name: same ? "Same country" : "Different countries" });

/** Whether the pair on screen was taken in one country. */
function pairIsSame(): boolean {
  const id = (n: number) => screen.getByTestId(`same-photo-${n}`).getAttribute("data-photo")!;
  return COUNTRIES[id(1)] === COUNTRIES[id(2)];
}

describe("SameCountry", () => {
  it("shows two photos and no place until the call", async () => {
    const { loadRecords } = await setup();
    expect(screen.getByRole("img", { name: "Photo 1" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Photo 2" })).toBeInTheDocument();
    expect(screen.queryByText(/Place /)).toBeNull();
    expect(screen.getByText(`Same country? Pair 1 of ${SAME_PAIRS}: one country, or two?`));
    // Only this pair and the next are fetched.
    expect(loadRecords.mock.calls.flat(2)).toHaveLength(4);
  });

  it("judges a call, names both places and says what Atlas made of the pair", async () => {
    await setup();
    const same = pairIsSame();
    fireEvent.click(callButton(!same));
    const card = await screen.findByRole("region");
    expect(within(card).getByRole("heading")).toHaveTextContent("Wrong");
    expect(card).toHaveTextContent(`You called ${same ? "different countries" : "same country"}.`);
    expect(screen.getAllByText(/^Place [a-p]$/)).toHaveLength(2);
    expect(screen.getByTestId("same-atlas")).toHaveTextContent(/^Atlas put (both|photo 1) in/);
    expect(screen.getByText("Right").nextElementSibling).toHaveTextContent("0");
  });

  it("plays a whole game by keyboard to a perfect score and keeps it as the best", async () => {
    await setup();
    for (let i = 0; i < SAME_PAIRS; i++) {
      await waitFor(() => expect(callButton(true)).toBeEnabled());
      fireEvent.keyDown(window, { key: pairIsSame() ? "s" : "d" });
      const next = await screen.findByRole("button", {
        name: i === SAME_PAIRS - 1 ? "See how you did" : "Next pair",
      });
      expect(within(screen.getByRole("region")).getByRole("heading")).toHaveTextContent("Right");
      fireEvent.click(next);
    }
    expect(
      await screen.findByRole("heading", { name: `${SAME_PAIRS} of ${SAME_PAIRS} pairs right` }),
    ).toBeInTheDocument();
    // Atlas misread one photo, so it lost the pair that photo was dealt in.
    expect(screen.getByTestId("same-versus")).toHaveTextContent(
      `Atlas called ${SAME_PAIRS - 1} of the ${SAME_PAIRS} pairs it played. You beat Atlas!`,
    );
    expect(screen.getByTestId("same-best")).toHaveTextContent("That's your new best!");
    expect(localStorage.getItem(BEST_SAME_KEY)).toBe(String(SAME_PAIRS));
    expect(screen.getAllByText(/^Pair \d: right$/)).toHaveLength(SAME_PAIRS);

    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    await waitFor(() => expect(callButton(true)).toBeEnabled());
    expect(screen.getByText("Best").nextElementSibling).toHaveTextContent(String(SAME_PAIRS));
  });

  it("says so when there is nothing to deal", async () => {
    const game = gameFor(RECORDS);
    render(
      <SameCountry
        deck={game.deck}
        countries={{ a: "FR", o: "JP" }}
        loadRecords={game.loadRecords}
        random={() => 0}
      />,
    );
    expect(
      await screen.findByRole("heading", { name: "No photos to play yet" }),
    ).toBeInTheDocument();
  });
});
