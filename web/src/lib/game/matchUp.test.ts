import { afterEach, describe, expect, it } from "vitest";

import { continentOf } from "@/lib/continents";

import { bundledById, bundledMatchCountries } from "./bundled";
import type { GameRecord } from "./deck";
import {
  BEST_MATCH_KEY,
  BOARD,
  BOARDS,
  MATCH_MAX,
  atlasMatch,
  atlasPairs,
  boardVerdict,
  dealMatch,
  initialMatch,
  loadBestMatch,
  matchCountries,
  matchReducer,
  placeOrder,
  rememberMatch,
  rightPairs,
  type MatchAction,
  type MatchBoard,
  type MatchState,
} from "./matchUp";

afterEach(() => localStorage.clear());

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function record(
  id: string,
  country: string,
  at: { lat: number; lng: number },
  atlas: { lat: number; lng: number } | null = at,
  place = id,
): GameRecord {
  return {
    photo: {
      id,
      imageUrl: `https://upload.wikimedia.org/${id}.jpg`,
      ...at,
      place,
      country,
      credit: { author: "A", license: "CC BY 4.0", sourceUrl: "https://c" },
    },
    atlas: atlas ? { ...atlas, confidence: 0.5, topCountries: [], clues: [] } : null,
  };
}

const run = (state: MatchState, ...actions: MatchAction[]) => actions.reduce(matchReducer, state);

describe("which photos can be dealt", () => {
  it("keeps photos Atlas pinned in a country with a continent", () => {
    const pool = matchCountries([
      record("a", "se", { lat: 59, lng: 18 }),
      record("b", "IT", { lat: 41, lng: 12 }, null),
      record("c", "ZZ", { lat: 0, lng: 0 }),
    ]);
    expect(pool).toEqual({ a: "SE" });
  });

  it("deals three boards of five countries a continent from the real catalog", () => {
    for (let seed = 1; seed <= 25; seed++) {
      const boards = dealMatch(bundledMatchCountries, seeded(seed));
      expect(boards).toHaveLength(BOARDS);
      const seen = new Set<string>();
      for (const board of boards) {
        expect(board.ids).toHaveLength(BOARD);
        expect(board.continent).not.toBeNull();
        const countries = board.ids.map((id) => bundledById.get(id)!.photo.country);
        expect(new Set(countries).size).toBe(BOARD);
        for (const c of countries) expect(continentOf(c)).toBe(board.continent);
        for (const id of board.ids) {
          expect(seen.has(id)).toBe(false);
          seen.add(id);
          expect(bundledById.get(id)!.atlas).not.toBeNull();
        }
      }
      // Enough continents have five countries for every board to be a different one.
      expect(new Set(boards.map((b) => b.continent)).size).toBe(BOARDS);
    }
  });

  it("reuses a continent, then the whole world, when continents run short", () => {
    const pool: Record<string, string> = {};
    // Europe: two photos each of five countries. Asia: one photo each of three countries.
    for (const c of ["SE", "IT", "FR", "DE", "PL"]) {
      pool[`${c}1`] = c;
      pool[`${c}2`] = c;
    }
    for (const c of ["JP", "IN", "TH"]) pool[c] = c;
    pool.US = "US";
    pool.BR = "BR";
    const boards = dealMatch(pool, seeded(3));
    expect(boards.map((b) => b.continent)).toEqual(["Europe", "Europe", null]);
    const all = boards.flatMap((b) => b.ids);
    expect(new Set(all).size).toBe(all.length);
    expect(boards[2].ids.map((id) => pool[id]).sort()).toEqual(
      expect.arrayContaining(["BR", "US"]),
    );
  });

  it("deals what it can from a pool too small for a whole game", () => {
    expect(dealMatch({ a: "SE", b: "IT" }, seeded(1))).toEqual([]);
    const pool = { a: "SE", b: "IT", c: "FR", d: "DE", e: "PL" };
    expect(dealMatch(pool, seeded(1))).toHaveLength(1);
  });

  it("is the same deal for the same randomness", () => {
    expect(dealMatch(bundledMatchCountries, seeded(9))).toEqual(
      dealMatch(bundledMatchCountries, seeded(9)),
    );
  });
});

describe("the places' order", () => {
  it("lists the places by name", () => {
    const recs = [
      record("x", "SE", { lat: 0, lng: 0 }, null, "Sigtuna, Sweden"),
      record("y", "IT", { lat: 0, lng: 0 }, null, "Assisi, Italy"),
      record("z", "FR", { lat: 0, lng: 0 }, null, "Évian, France"),
    ];
    expect(placeOrder(recs)).toEqual(["y", "z", "x"]);
  });
});

describe("Atlas's pairs on a board", () => {
  it("pairs each photo by its pin over the places in listed order", () => {
    // Atlas pins Oslo's photo on Rome and Rome's on Oslo; the other three on their own places.
    const recs = [
      record("oslo", "NO", { lat: 59.9, lng: 10.7 }, { lat: 41.9, lng: 12.5 }, "Oslo"),
      record("rome", "IT", { lat: 41.9, lng: 12.5 }, { lat: 59.9, lng: 10.7 }, "Rome"),
      record("lisbon", "PT", { lat: 38.7, lng: -9.1 }, undefined, "Lisbon"),
      record("athens", "GR", { lat: 37.98, lng: 23.7 }, undefined, "Athens"),
      record("warsaw", "PL", { lat: 52.2, lng: 21 }, undefined, "Warsaw"),
    ];
    expect(atlasPairs(recs)).toEqual({
      oslo: "rome",
      rome: "oslo",
      lisbon: "lisbon",
      athens: "athens",
      warsaw: "warsaw",
    });
  });
});

describe("Atlas's pairing", () => {
  const places = [
    { lat: 59.6, lng: 17.7 }, // Sigtuna
    { lat: 43.1, lng: 12.6 }, // Assisi
    { lat: 38.7, lng: -9.1 }, // Lisbon
    { lat: 52.2, lng: 21.0 }, // Warsaw
    { lat: 64.1, lng: -21.9 }, // Reykjavík
  ];

  it("pairs pins on their places with those places", () => {
    expect(atlasMatch(places, places)).toEqual([0, 1, 2, 3, 4]);
  });

  it("pairs each pin with the place it lies nearest when that is a pairing", () => {
    const pins = [places[3], places[0], places[4], places[1], places[2]];
    expect(atlasMatch(pins, places)).toEqual([3, 0, 4, 1, 2]);
  });

  it("finds the pairing nearest in total, not each pin's nearest place", () => {
    // Both pins lie nearest place 0, but the second lies much further from place 1 than the first.
    const pins = [
      { lat: 0, lng: 1 },
      { lat: 0, lng: 0.1 },
    ];
    const two = [
      { lat: 0, lng: 0 },
      { lat: 0, lng: 2 },
    ];
    expect(atlasMatch(pins, two)).toEqual([1, 0]);
  });

  it("breaks a tie by the first pairing in order", () => {
    const same = [
      { lat: 10, lng: 10 },
      { lat: 10, lng: 10 },
    ];
    expect(atlasMatch(same, places.slice(0, 2))).toEqual([0, 1]);
  });

  it("refuses pins and places of different lengths", () => {
    expect(() => atlasMatch(places, places.slice(1))).toThrow();
  });
});

describe("a game", () => {
  const boards: MatchBoard[] = [
    { continent: "Europe", ids: ["a", "b", "c", "d", "e"] },
    { continent: "Asia", ids: ["f", "g", "h", "i", "j"] },
  ];
  const pairAll = (ids: readonly string[], to: readonly string[]): MatchAction[] =>
    ids.flatMap((id, i) => [
      { type: "select", photo: id },
      { type: "place", place: to[i] },
    ]);

  it("starts on the first board with its first photo selected", () => {
    const s = run(initialMatch, { type: "start", boards });
    expect(s).toMatchObject({ phase: "matching", board: 0, pairs: {}, selected: "a" });
  });

  it("ends at once with nothing to deal", () => {
    expect(run(initialMatch, { type: "start", boards: [] }).phase).toBe("over");
  });

  it("pairs the selected photo and moves on to the next unpaired one", () => {
    const s = run(
      initialMatch,
      { type: "start", boards },
      { type: "place", place: "c" },
      { type: "place", place: "a" },
    );
    expect(s).toMatchObject({ pairs: { a: "c", b: "a" }, selected: "c" });
  });

  it("goes round the board to a photo left unpaired", () => {
    const s = run(
      initialMatch,
      { type: "start", boards },
      { type: "select", photo: "e" },
      { type: "place", place: "e" },
    );
    expect(s).toMatchObject({ selected: "a" });
  });

  it("takes a place from the photo it was on when paired again", () => {
    const s = run(
      initialMatch,
      { type: "start", boards },
      { type: "place", place: "c" },
      { type: "place", place: "c" },
    );
    expect(s).toMatchObject({ pairs: { b: "c" } });
  });

  it("re-pairs a paired photo, and keeps a photo selected when tapped again", () => {
    let s = run(initialMatch, { type: "start", boards }, { type: "place", place: "c" });
    s = run(s, { type: "select", photo: "a" }, { type: "place", place: "d" });
    expect(s).toMatchObject({ pairs: { a: "d" } });
    s = run(s, { type: "select", photo: "e" });
    expect(run(s, { type: "select", photo: "e" })).toBe(s);
  });

  it("places nothing once every photo is paired and none is selected", () => {
    const s = run(
      initialMatch,
      { type: "start", boards },
      ...pairAll(boards[0].ids, boards[0].ids),
    );
    expect(s).toMatchObject({ selected: null });
    expect(run(s, { type: "place", place: "a" })).toBe(s);
  });

  it("ignores photos and places from another board", () => {
    const s = run(initialMatch, { type: "start", boards });
    expect(run(s, { type: "select", photo: "f" })).toBe(s);
    expect(run(s, { type: "place", place: "f" })).toBe(s);
  });

  it("locks only once every photo is paired, and scores both sides", () => {
    let s = run(
      initialMatch,
      { type: "start", boards },
      ...pairAll(boards[0].ids.slice(0, 4), boards[0].ids),
    );
    expect(run(s, { type: "lock", atlas: {} })).toBe(s);
    s = run(s, ...pairAll(["e"], ["e"]));
    s = run(s, { type: "lock", atlas: { a: "b", b: "a", c: "c", d: "d", e: "e" } });
    expect(s).toMatchObject({
      phase: "revealed",
      right: 5,
      atlasRight: 3,
      total: 5,
      atlasTotal: 3,
    });
    expect(run(s, { type: "place", place: "a" })).toBe(s);
  });

  it("plays every board, then ends with the totals", () => {
    let s = run(
      initialMatch,
      { type: "start", boards },
      ...pairAll(boards[0].ids, ["b", "a", "c", "d", "e"]),
    );
    s = run(s, { type: "lock", atlas: Object.fromEntries(boards[0].ids.map((id) => [id, id])) });
    s = run(s, { type: "next" });
    expect(s).toMatchObject({ phase: "matching", board: 1, pairs: {}, selected: "f" });
    s = run(s, ...pairAll(boards[1].ids, boards[1].ids), {
      type: "lock",
      atlas: { f: "g", g: "f" },
    });
    s = run(s, { type: "next" });
    expect(s).toMatchObject({
      phase: "over",
      total: 8,
      atlasTotal: 5,
      scores: [
        { you: 3, atlas: 5 },
        { you: 5, atlas: 0 },
      ],
    });
  });

  it("keeps each locked board's photos and both sides' pairs", () => {
    const yours = { a: "b", b: "a", c: "c", d: "d", e: "e" };
    const atlas = Object.fromEntries(boards[0].ids.map((id) => [id, id]));
    const s = run(
      initialMatch,
      { type: "start", boards },
      ...pairAll(boards[0].ids, ["b", "a", "c", "d", "e"]),
      { type: "lock", atlas },
      { type: "next" },
    );
    expect(s).toMatchObject({ locked: [{ ids: boards[0].ids, pairs: yours, atlas }] });
  });

  it("picks a game back up after the boards already locked", () => {
    const same = Object.fromEntries(boards[0].ids.map((id) => [id, id]));
    const from = [{ ids: boards[0].ids, pairs: { ...same, a: "b", b: "a" }, atlas: same }];
    const s = run(initialMatch, { type: "start", boards, from });
    expect(s).toMatchObject({
      phase: "matching",
      board: 1,
      selected: "f",
      total: 3,
      atlasTotal: 5,
      scores: [{ you: 3, atlas: 5 }],
      locked: from,
    });
  });

  it("is over at once when every board was already locked", () => {
    const pairs = (ids: readonly string[]) => Object.fromEntries(ids.map((id) => [id, id]));
    const from = boards.map((b) => ({ ids: b.ids, pairs: pairs(b.ids), atlas: pairs(b.ids) }));
    const s = run(initialMatch, { type: "start", boards, from });
    expect(s).toMatchObject({ phase: "over", board: 2, total: 10, atlasTotal: 10 });
  });

  it("counts right pairs", () => {
    expect(rightPairs({ a: "a", b: "c", c: "b" })).toBe(1);
  });

  it("says how a board went beside Atlas", () => {
    expect(boardVerdict(5, 3)).toBe("Every pair right, ahead of Atlas");
    expect(boardVerdict(2, 2)).toBe("2 of 5 right, level with Atlas");
    expect(boardVerdict(1, 4)).toBe("1 of 5 right, behind Atlas");
  });
});

describe("the best", () => {
  it("keeps the best whole game", () => {
    expect(loadBestMatch()).toBe(0);
    expect(rememberMatch(9)).toBe(9);
    expect(rememberMatch(7)).toBe(9);
    expect(loadBestMatch()).toBe(9);
  });

  it("refuses a best no game could score", () => {
    for (const junk of ["{", '"9"', "-1", "2.5", String(MATCH_MAX + 1)]) {
      localStorage.setItem(BEST_MATCH_KEY, junk);
      expect(loadBestMatch()).toBe(0);
    }
    localStorage.setItem(BEST_MATCH_KEY, String(MATCH_MAX));
    expect(loadBestMatch()).toBe(MATCH_MAX);
  });
});
