import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mulberry32 } from "@/lib/game/daily";
import type { GameRecord } from "@/lib/game/deck";
import { bordersTotal, loadBorders } from "@/lib/game/sameBorders";
import { BEST_SAME_KEY, SAME_PAIRS } from "@/lib/game/sameCountry";
import { dailySamePairs, loadSameDay } from "@/lib/game/sameDaily";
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
    // Every pair counted once toward where borders blur on Your map, all of them in Europe.
    const borders = loadBorders();
    expect(bordersTotal(borders)).toEqual({
      pairs: SAME_PAIRS,
      right: SAME_PAIRS,
      atlasPlayed: SAME_PAIRS,
      atlasRight: SAME_PAIRS - 1,
      rightWhereAtlas: SAME_PAIRS,
    });
    expect([borders.same.pairs, borders.different.pairs]).toEqual([4, 4]);
    expect(borders.continents.Europe?.pairs).toBe(SAME_PAIRS);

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

function useClipboard() {
  const sent = { text: "" };
  Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async (t: string) => void (sent.text = t) },
    configurable: true,
  });
  return sent;
}

describe("today's Same country?", () => {
  const DAY = "2026-12-05";
  const now = () => new Date(`${DAY}T12:00:00Z`);
  const today = dailySamePairs(COUNTRIES, DAY);
  const shown = () => [1, 2].map((n) => screen.getByTestId(`same-photo-${n}`).dataset.photo);

  async function setupDay() {
    const game = gameFor(RECORDS);
    render(
      <SameCountry
        deck={game.deck}
        countries={COUNTRIES}
        loadRecords={game.loadRecords}
        daily
        now={now}
      />,
    );
  }

  async function onPair(i: number) {
    await waitFor(() => expect(shown()).toEqual([...today[i].ids]));
    await waitFor(() => expect(callButton(true)).toBeEnabled());
  }

  it("deals the day's pairs and picks up after a reload at the next one", async () => {
    await setupDay();
    await onPair(0);
    expect(screen.getByText(`Same country? Today: Pair 1 of ${SAME_PAIRS}: one country, or two?`));
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute(
      "href",
      "/same-country",
    );
    fireEvent.keyDown(window, { key: today[0].same ? "s" : "d" });
    await screen.findByRole("region");
    expect(loadSameDay(DAY)?.calls).toMatchObject([{ ids: today[0].ids, call: today[0].same }]);

    cleanup();
    await setupDay();
    await onPair(1);
    expect(screen.getByText(`Same country? Today: Pair 2 of ${SAME_PAIRS}: one country, or two?`));
    expect(screen.getByText("Right").nextElementSibling).toHaveTextContent("1");
    // The pair called before the reload counts once on Your map, not again on resuming.
    expect(bordersTotal(loadBorders()).pairs).toBe(1);
  });

  it("ends in the day's result with a share of squares, never dealt again, the free best untouched", async () => {
    const sent = useClipboard();
    await setupDay();
    for (let i = 0; i < SAME_PAIRS; i++) {
      await onPair(i);
      // The first pair called wrong, the rest right.
      fireEvent.click(callButton(i === 0 ? !today[i].same : today[i].same));
      const card = await screen.findByRole("region");
      fireEvent.click(within(card).getByRole("button", { name: /Next pair|See how you did/ }));
    }
    expect(
      await screen.findByRole("heading", { level: 1, name: `7 of ${SAME_PAIRS} pairs right` }),
    ).toBeInTheDocument();
    // Atlas misread photo "a", so it lost the pair that photo was dealt in.
    expect(
      screen.getByText(
        `Atlas called ${SAME_PAIRS - 1} of the ${SAME_PAIRS} pairs it played. You drew with Atlas.`,
        { exact: false },
      ),
    ).toBeInTheDocument();
    const share = screen.getByRole("button", { name: "Share today's game" });
    expect(share).toHaveFocus();
    expect(screen.getAllByText(/^Pair \d: (right|wrong)$/)).toHaveLength(SAME_PAIRS);
    expect(localStorage.getItem(BEST_SAME_KEY)).toBeNull();

    fireEvent.click(share);
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    const misread = today.findIndex((p) => p.ids.includes("a"));
    const atlasRow = today.map((_, i) => (i === misread ? "🟥" : "🟩")).join("");
    expect(lines.slice(0, 5)).toEqual([
      `Whereabout · Same country? · ${DAY}`,
      `🛂 7 of ${SAME_PAIRS}`,
      "🟥" + "🟩".repeat(SAME_PAIRS - 1),
      atlasRow,
      `Atlas: ${SAME_PAIRS - 1} of ${SAME_PAIRS}`,
    ]);
    expect(sent.text).not.toMatch(/Place /);

    cleanup();
    await setupDay();
    expect(
      await screen.findByRole("heading", { level: 1, name: `7 of ${SAME_PAIRS} pairs right` }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Same country" })).toBeNull();
  });
});

describe("a Same country? challenge", () => {
  // The friend's eight pairs, in order: three of one country and five of two, all called "same".
  const LINKED = ["a", "b", "c", "i", "g", "h", "d", "j", "e", "f", "k", "l", "m", "n", "o", "p"];
  const SAME = [true, false, true, false, true, false, false, false];
  const FRIEND = `${LINKED.join(".")}_ssssssss`;

  afterEach(() => window.history.replaceState(null, "", "/"));

  const shown = () => [1, 2].map((n) => screen.getByTestId(`same-photo-${n}`).dataset.photo);

  it("deals the friend's pairs, shows their call once you've made yours, and sends yours back", async () => {
    const sent = useClipboard();
    window.history.replaceState(null, "", `/same-country?challenge=${FRIEND}`);
    await setup();
    expect(screen.getByTestId("same-challenge")).toHaveTextContent(
      `A friend's challenge: 3 of ${SAME_PAIRS} to beat`,
    );
    expect(screen.queryByText("Best")).toBeNull();
    let theirs = 0;
    for (let i = 0; i < SAME_PAIRS; i++) {
      await waitFor(() => expect(shown()).toEqual([LINKED[2 * i], LINKED[2 * i + 1]]));
      await waitFor(() => expect(callButton(true)).toBeEnabled());
      expect(screen.getByTestId("same-friend-score")).toHaveTextContent(String(theirs));
      // Nothing of the friend's call shows before you make yours.
      expect(screen.queryByTestId("same-friend")).toBeNull();
      fireEvent.click(callButton(SAME[i]!));
      const card = await screen.findByRole("region");
      expect(within(card).getByTestId("same-friend")).toHaveTextContent(
        `Friend: called same country: ${SAME[i] ? "right" : "wrong"}.`,
      );
      if (SAME[i]) theirs += 1;
      fireEvent.click(within(card).getByRole("button", { name: /Next pair|See how you did/ }));
    }
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: `${SAME_PAIRS} of ${SAME_PAIRS} pairs right`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("same-challenge-line")).toHaveTextContent(
      "You beat your friend's 3 by 5.",
    );
    const friendRow = screen.getByRole("list", { name: "Your friend's calls, pair by pair" });
    expect(within(friendRow).getAllByText(/: right$/)).toHaveLength(3);
    // A challenge's pairs were picked by someone who had seen them: never a best.
    expect(localStorage.getItem(BEST_SAME_KEY)).toBeNull();
    expect(screen.queryByTestId("same-best")).toBeNull();
    expect(screen.getByRole("button", { name: "Share head to head" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const calls = SAME.map((same) => (same ? "s" : "d")).join("");
    expect(sent.text.split("\n")).toEqual([
      `Whereabout · Same country?: ${SAME_PAIRS} of ${SAME_PAIRS} pairs right. Atlas got ${SAME_PAIRS - 1} of the ${SAME_PAIRS} it played.`,
      "That beats your 3. Your turn to tell them apart.",
      `http://localhost:3000/same-country?challenge=${LINKED.join(".")}_${calls}`,
    ]);
    expect(sent.text).not.toMatch(/Place /);

    fireEvent.click(screen.getByRole("button", { name: "Play a fresh game" }));
    await waitFor(() => expect(screen.queryByTestId("same-challenge")).toBeNull());
    expect(window.location.search).toBe("");
  });

  it.each([
    [
      `${LINKED.join(".")}_sss`,
      "That challenge link was cut short, so here's a fresh game instead.",
    ],
    [
      `${LINKED.slice(0, 15).join(".")}.zz_ssssssss`,
      "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
    ],
  ])("sets the link %s aside for a fresh game", async (value, notice) => {
    window.history.replaceState(null, "", `/same-country?challenge=${value}`);
    await setup();
    expect(await screen.findByText(notice)).toBeInTheDocument();
    expect(screen.queryByTestId("same-challenge")).toBeNull();
    expect(window.location.search).toBe("");
    expect(screen.getByText("Best")).toBeInTheDocument();
  });

  it("offers a whole free game to a friend with every call", async () => {
    const sent = useClipboard();
    await setup();
    const dealt: string[] = [];
    for (let i = 0; i < SAME_PAIRS; i++) {
      await waitFor(() => expect(callButton(true)).toBeEnabled());
      dealt.push(...(shown() as string[]));
      fireEvent.keyDown(window, { key: "d" });
      const card = await screen.findByRole("region");
      expect(within(card).queryByTestId("same-friend")).toBeNull();
      fireEvent.click(within(card).getByRole("button", { name: /Next pair|See how you did/ }));
    }
    expect(screen.queryByRole("button", { name: "Share head to head" })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[1]).toBe("Same eight pairs: one country, or two?");
    expect(lines[2]).toBe(
      `http://localhost:3000/?challenge=${dealt.join(".")}_${"d".repeat(SAME_PAIRS)}`,
    );
    expect(await screen.findByText(/^Challenge link copied\./)).toBeInTheDocument();
  });
});
