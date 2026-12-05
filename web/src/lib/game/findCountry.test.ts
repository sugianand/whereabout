import { beforeEach, describe, expect, it } from "vitest";

import { continentOf } from "@/lib/continents";

import { bundledById, bundledSameCountries } from "./bundled";
import { mulberry32 } from "./daily";
import {
  BEST_FIND_KEY,
  FIND_CHOICES,
  FIND_ROUNDS,
  atlasFind,
  atlasFindScore,
  atlasFindWeights,
  atlasWeight,
  dealFindRounds,
  findReducer,
  findScore,
  initialFind,
  judgeFind,
  judgeFindWeights,
  loadBestFind,
  rememberFind,
  type FindRound,
  type FindState,
} from "./findCountry";
import type { AtlasGuess } from "./types";

const guess = (...tops: [string, number][]): AtlasGuess => ({
  lng: 0,
  lat: 0,
  confidence: tops[0]?.[1] ?? 0,
  topCountries: tops.map(([country, p]) => ({ country, p })),
  clues: [],
});

describe("dealFindRounds", () => {
  const countryOf = (id: string) => bundledSameCountries[id];

  it("deals whole games from the real catalog: one photo of the named country, three neighbours", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rounds = dealFindRounds(bundledSameCountries, mulberry32(seed));
      expect(rounds).toHaveLength(FIND_ROUNDS);
      const ids = rounds.flatMap((r) => r.ids);
      expect(new Set(ids).size).toBe(ids.length);
      // The real catalog has more than eight countries to name, so none is named twice.
      expect(new Set(rounds.map((r) => r.country)).size).toBe(FIND_ROUNDS);
      for (const { country, ids: photos } of rounds) {
        expect(photos).toHaveLength(FIND_CHOICES);
        const where = photos.map(countryOf);
        expect(where.filter((c) => c === country)).toHaveLength(1);
        expect(new Set(where).size).toBe(FIND_CHOICES);
        for (const c of where) expect(continentOf(c)).toBe(continentOf(country));
        for (const id of photos) expect(bundledById.has(id)).toBe(true);
      }
    }
  });

  it("puts the photo to find in every position over many games", () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      for (const r of dealFindRounds(bundledSameCountries, mulberry32(seed))) {
        seen.add(r.ids.findIndex((id) => countryOf(id) === r.country));
      }
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });

  it("deals the same game from the same randomness", () => {
    expect(dealFindRounds(bundledSameCountries, mulberry32(9))).toEqual(
      dealFindRounds(bundledSameCountries, mulberry32(9)),
    );
  });

  it("names a country again only once the others have had a turn, and stops when photos run out", () => {
    // Four European countries with three photos each: three rounds name all four at most once
    // each, and no continent can make a fourth round once one country runs dry.
    const countries: Record<string, string> = {};
    for (const c of ["FR", "ES", "PT", "IT"]) {
      for (let i = 0; i < 3; i++) countries[`${c}${i}`] = c;
    }
    const rounds = dealFindRounds(countries, mulberry32(3));
    expect(rounds).toHaveLength(3);
    expect(new Set(rounds.map((r) => r.country)).size).toBe(3);
  });

  it("deals nothing when no continent has four countries, and skips unknown countries", () => {
    expect(dealFindRounds({ a: "FR", b: "ES", c: "PT", d: "ZZ", e: "JP" }, mulberry32(1))).toEqual(
      [],
    );
  });
});

describe("Atlas's tap", () => {
  it("reads the weight Atlas gave a country, in any case, 0 when unlisted", () => {
    const g = guess(["ES", 0.5], ["pt", 0.3]);
    expect(atlasWeight(g, "PT")).toBe(0.3);
    expect(atlasWeight(g, "es")).toBe(0.5);
    expect(atlasWeight(g, "FR")).toBe(0);
    expect(atlasWeight(null, "FR")).toBe(0);
  });

  it("taps the photo it gave the country the most, the first on a tie, or sits out", () => {
    const four = [guess(["ES", 0.9]), guess(["PT", 0.2]), guess(["FR", 0.6], ["PT", 0.3]), null];
    expect(atlasFind(four, "PT")).toEqual({ index: 2, p: 0.3 });
    expect(atlasFind(four, "IT")).toBeNull();
    expect(atlasFind([guess(["PT", 0.4]), guess(["PT", 0.4])], "PT")).toEqual({ index: 0, p: 0.4 });
  });

  it("taps from the weights alone as it does from its guesses, skipping junk weights", () => {
    expect(atlasFindWeights([0, 0.2, 0.3, 0])).toEqual({ index: 2, p: 0.3 });
    expect(atlasFindWeights([0.4, 0.4])).toEqual({ index: 0, p: 0.4 });
    expect(atlasFindWeights([0, 0, 0, 0])).toBeNull();
    expect(atlasFindWeights([Number.NaN, -1, 0.1, 0])).toEqual({ index: 2, p: 0.1 });
  });
});

describe("judgeFind", () => {
  const round: FindRound = { country: "PT", ids: ["a", "b", "c", "d"] };
  const where = ["ES", "PT", "FR", "IT"];

  it("judges your tap and Atlas's against the photo taken in the named country", () => {
    const atlas = [guess(["PT", 0.5]), guess(["ES", 0.5]), null, null];
    expect(judgeFind(round, 1, where, atlas)).toEqual({
      answer: 1,
      pick: 1,
      correct: true,
      atlas: { index: 0, p: 0.5 },
      atlasCorrect: false,
    });
    expect(judgeFind(round, 3, where, [null, guess(["PT", 0.7]), null, null])).toMatchObject({
      correct: false,
      atlasCorrect: true,
    });
    expect(judgeFind(round, 0, where, [null, null, null, null])).toMatchObject({
      atlas: null,
      atlasCorrect: null,
    });
  });

  it("refuses a tap off the board and a round without exactly one photo to find", () => {
    expect(judgeFind(round, 4, where, [])).toBeNull();
    expect(judgeFind(round, -1, where, [])).toBeNull();
    expect(judgeFind(round, 0, ["ES", "pt", "PT", "IT"], [])).toBeNull();
    expect(judgeFind(round, 0, ["ES", "FR", "IT", "DE"], [])).toBeNull();
  });

  it("judges the same from the weights Atlas gave the country as from its guesses", () => {
    const atlas = [guess(["PT", 0.5]), guess(["ES", 0.5]), null, guess(["PT", 0.1])];
    const weights = atlas.map((g) => atlasWeight(g, "PT"));
    expect(weights).toEqual([0.5, 0, 0, 0.1]);
    for (const pick of [0, 1, 2, 3]) {
      expect(judgeFindWeights(round, pick, where, weights)).toEqual(
        judgeFind(round, pick, where, atlas),
      );
    }
    expect(judgeFindWeights(round, 0, ["ES", "FR", "IT", "DE"], weights)).toBeNull();
  });
});

describe("findReducer", () => {
  const rounds: FindRound[] = [
    { country: "PT", ids: ["a", "b", "c", "d"] },
    { country: "JP", ids: ["e", "f", "g", "h"] },
  ];
  const picked = (pick: number, countries: string[]) =>
    ({ type: "picked", pick, countries, atlas: [null, null, null, null] }) as const;

  it("plays a game through to the end", () => {
    let s: FindState = findReducer(initialFind, { type: "start", rounds });
    expect(s.phase).toBe("picking");
    s = findReducer(s, picked(1, ["ES", "PT", "FR", "IT"]));
    expect(s.phase).toBe("answered");
    // A second tap on an answered round changes nothing.
    expect(findReducer(s, picked(0, ["ES", "PT", "FR", "IT"]))).toBe(s);
    s = findReducer(s, { type: "next" });
    expect(s).toMatchObject({ phase: "picking", index: 1 });
    s = findReducer(s, picked(0, ["CN", "KR", "JP", "TH"]));
    s = findReducer(s, { type: "next" });
    expect(s.phase).toBe("finished");
    if (s.phase !== "finished") return;
    expect(findScore(s.results)).toBe(1);
    expect(atlasFindScore(s.results)).toEqual({ right: 0, played: 0 });
  });

  it("ignores a tap it can't judge, and finishes at once with nothing dealt", () => {
    const s = findReducer(initialFind, { type: "start", rounds });
    expect(findReducer(s, picked(0, ["ES", "FR", "IT", "DE"]))).toBe(s);
    expect(findReducer(initialFind, { type: "start", rounds: [] }).phase).toBe("finished");
    expect(findReducer(initialFind, { type: "next" })).toBe(initialFind);
  });

  it("picks a game back up from rounds already answered, and finishes when all were", () => {
    const first = findReducer(
      findReducer(initialFind, { type: "start", rounds }),
      picked(1, ["ES", "PT", "FR", "IT"]),
    );
    if (first.phase !== "answered") throw new Error("not answered");
    const from = first.results;
    expect(findReducer(initialFind, { type: "start", rounds, from })).toMatchObject({
      phase: "picking",
      index: 1,
      results: from,
    });
    const both = [...from, { ...from[0], answer: 2, pick: 2 }];
    expect(findReducer(initialFind, { type: "start", rounds, from: both })).toMatchObject({
      phase: "finished",
      index: 2,
    });
    // More answers than rounds can't be this deal's, so the game starts afresh.
    const three = [...both, from[0]];
    expect(findReducer(initialFind, { type: "start", rounds, from: three })).toMatchObject({
      phase: "picking",
      index: 0,
      results: [],
    });
  });

  it("counts Atlas only on the rounds it played", () => {
    const results = [
      { answer: 0, pick: 0, correct: true, atlas: { index: 0, p: 0.4 }, atlasCorrect: true },
      { answer: 1, pick: 2, correct: false, atlas: null, atlasCorrect: null },
      { answer: 2, pick: 2, correct: true, atlas: { index: 3, p: 0.1 }, atlasCorrect: false },
    ];
    expect(findScore(results)).toBe(2);
    expect(atlasFindScore(results)).toEqual({ right: 1, played: 2 });
  });
});

describe("the best game", () => {
  beforeEach(() => localStorage.clear());

  it("keeps a whole game's right taps when they beat the best", () => {
    expect(loadBestFind()).toBe(0);
    expect(rememberFind(5, FIND_ROUNDS)).toBe(5);
    expect(rememberFind(3, FIND_ROUNDS)).toBe(5);
    expect(rememberFind(7, FIND_ROUNDS - 1)).toBe(5);
    expect(rememberFind(8, FIND_ROUNDS)).toBe(8);
    expect(loadBestFind()).toBe(8);
  });

  it("refuses junk", () => {
    for (const junk of ["9", "-1", "2.5", "\"6\"", "{", "0"]) {
      localStorage.setItem(BEST_FIND_KEY, junk);
      expect(loadBestFind()).toBe(0);
    }
  });
});
