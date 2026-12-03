import { beforeEach, describe, expect, it } from "vitest";

import { continentOf } from "@/lib/continents";

import { bundledById, bundledSameCountries } from "./bundled";
import { mulberry32 } from "./daily";
import type { GameRecord } from "./deck";
import {
  BEST_SAME_KEY,
  SAME_PAIRS,
  atlasCountry,
  atlasSameScore,
  dealSamePairs,
  initialSame,
  judgeSame,
  loadBestSame,
  rememberSame,
  sameCountries,
  sameReducer,
  sameScore,
  type SamePair,
  type SameState,
} from "./sameCountry";
import type { AtlasGuess } from "./types";

const guess = (country: string | null, p = 0.6): AtlasGuess => ({
  lng: 0,
  lat: 0,
  confidence: country ? p : 0,
  topCountries: country ? [{ country, p }] : [],
  clues: [],
});

const rec = (id: string, country: string, atlas: AtlasGuess | null): GameRecord =>
  ({ photo: { id, country, lng: 0, lat: 0 }, atlas }) as unknown as GameRecord;

describe("sameCountries", () => {
  it("keeps photos Atlas named a country for, in countries with a continent", () => {
    expect(
      sameCountries([
        rec("a", "fr", guess("FR")),
        rec("b", "ES", null),
        rec("c", "ES", guess(null)),
        rec("d", "ZZ", guess("FR")),
        rec("e", "JP", guess("CN")),
      ]),
    ).toEqual({ a: "FR", e: "JP" });
  });

  it("deals from the real catalog, each photo's country as catalogued", () => {
    const ids = Object.keys(bundledSameCountries);
    expect(ids.length).toBeGreaterThanOrEqual(SAME_PAIRS * 2);
    for (const id of ids) {
      const record = bundledById.get(id)!;
      expect(bundledSameCountries[id]).toBe(record.photo.country.toUpperCase());
      expect(atlasCountry(record.atlas)).not.toBeNull();
    }
  });
});

describe("dealSamePairs", () => {
  const countryOf = (id: string) => bundledSameCountries[id];

  it("deals a whole game from the real catalog, half one country and half two of a continent", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const pairs = dealSamePairs(bundledSameCountries, mulberry32(seed));
      expect(pairs).toHaveLength(SAME_PAIRS);
      expect(pairs.filter((p) => p.same)).toHaveLength(SAME_PAIRS / 2);
      const ids = pairs.flatMap((p) => p.ids);
      expect(new Set(ids).size).toBe(ids.length);
      for (const {
        ids: [a, b],
        same,
      } of pairs) {
        expect(countryOf(a) === countryOf(b)).toBe(same);
        expect(continentOf(countryOf(a))).toBe(continentOf(countryOf(b)));
      }
    }
  });

  it("mixes the kinds rather than dealing them in a fixed order", () => {
    const orders = new Set(
      Array.from({ length: 20 }, (_, i) =>
        dealSamePairs(bundledSameCountries, mulberry32(i + 1))
          .map((p) => (p.same ? "S" : "D"))
          .join(""),
      ),
    );
    expect(orders.size).toBeGreaterThan(1);
  });

  it("is the same game from the same randomness", () => {
    expect(dealSamePairs(bundledSameCountries, mulberry32(7))).toEqual(
      dealSamePairs(bundledSameCountries, mulberry32(7)),
    );
  });

  it("fills in with the other kind when one runs out, and stops when neither can", () => {
    // One country of two photos and two lone countries of one continent: one pair of each.
    const pairs = dealSamePairs({ a: "FR", b: "FR", c: "ES", d: "PT" }, mulberry32(3), 4);
    expect(pairs).toHaveLength(2);
    expect(pairs.map((p) => p.same).sort()).toEqual([false, true]);
    // Only different continents left: no pair can be dealt fairly.
    expect(dealSamePairs({ a: "FR", b: "JP" }, mulberry32(1))).toEqual([]);
    expect(dealSamePairs({}, mulberry32(1))).toEqual([]);
  });
});

describe("judgeSame", () => {
  it("is right when the call matches the countries, whatever their case", () => {
    expect(judgeSame(true, ["fr", "FR"], ["FR", "FR"])).toMatchObject({
      same: true,
      correct: true,
      atlasCall: true,
      atlasCorrect: true,
    });
    expect(judgeSame(true, ["FR", "ES"], ["FR", "FR"])).toMatchObject({
      same: false,
      correct: false,
      atlas: ["FR", "FR"],
      atlasCall: true,
      atlasCorrect: false,
    });
    expect(judgeSame(false, ["FR", "ES"], ["FR", "PT"])).toMatchObject({
      correct: true,
      atlasCall: false,
      atlasCorrect: true,
    });
  });

  it("leaves Atlas out of a pair it named no country for", () => {
    expect(judgeSame(false, ["FR", "FR"], ["FR", null])).toMatchObject({
      correct: false,
      atlas: null,
      atlasCall: null,
      atlasCorrect: null,
    });
  });
});

describe("atlasCountry", () => {
  it("reads Atlas's top country, or null when it named none", () => {
    expect(
      atlasCountry({
        ...guess("fr", 0.3),
        topCountries: [
          { country: "fr", p: 0.3 },
          { country: "BE", p: 0.6 },
        ],
      }),
    ).toBe("BE");
    expect(atlasCountry(guess(null))).toBeNull();
    expect(atlasCountry(null)).toBeNull();
  });
});

describe("sameReducer", () => {
  const pairs: SamePair[] = [
    { ids: ["a", "b"], same: true },
    { ids: ["c", "d"], same: false },
  ];
  const call = (state: SameState, same: boolean, countries: [string, string]) =>
    sameReducer(state, { type: "called", call: same, countries, atlas: ["FR", "FR"] });

  it("plays every pair through to the end", () => {
    let state = sameReducer(initialSame, { type: "start", pairs });
    expect(state).toMatchObject({ phase: "calling", index: 0 });
    state = call(state, true, ["FR", "FR"]);
    expect(state).toMatchObject({ phase: "answered", index: 0 });
    // A second call on an answered pair changes nothing.
    expect(call(state, false, ["FR", "FR"])).toBe(state);
    state = sameReducer(state, { type: "next" });
    expect(state).toMatchObject({ phase: "calling", index: 1 });
    state = call(state, true, ["FR", "ES"]);
    state = sameReducer(state, { type: "next" });
    expect(state.phase).toBe("finished");
    if (state.phase !== "finished") return;
    expect(sameScore(state.results)).toBe(1);
    expect(atlasSameScore(state.results)).toEqual({ right: 1, played: 2 });
  });

  it("picks today's game up after the pairs already called, or shows it finished", () => {
    const first = judgeSame(true, ["FR", "FR"], ["FR", "FR"]);
    const resumed = sameReducer(initialSame, { type: "start", pairs, from: [first] });
    expect(resumed).toMatchObject({ phase: "calling", index: 1, results: [first] });
    const second = judgeSame(false, ["FR", "ES"], [null, "ES"]);
    const done = sameReducer(initialSame, { type: "start", pairs, from: [first, second] });
    expect(done).toMatchObject({ phase: "finished", results: [first, second] });
    // More calls than pairs can't be this deal's: it starts afresh.
    const longer = sameReducer(initialSame, {
      type: "start",
      pairs: pairs.slice(0, 1),
      from: [first, second],
    });
    expect(longer).toMatchObject({ phase: "calling", index: 0, results: [] });
  });

  it("finishes at once with nothing to deal, and ignores next before an answer", () => {
    expect(sameReducer(initialSame, { type: "start", pairs: [] }).phase).toBe("finished");
    const calling = sameReducer(initialSame, { type: "start", pairs });
    expect(sameReducer(calling, { type: "next" })).toBe(calling);
  });
});

describe("best game", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the most right calls of a whole game", () => {
    expect(loadBestSame()).toBe(0);
    expect(rememberSame(5, SAME_PAIRS)).toBe(5);
    expect(rememberSame(3, SAME_PAIRS)).toBe(5);
    expect(rememberSame(7, SAME_PAIRS)).toBe(7);
    expect(loadBestSame()).toBe(7);
  });

  it("counts only whole games", () => {
    expect(rememberSame(4, 4)).toBe(0);
    expect(loadBestSame()).toBe(0);
  });

  it("refuses junk and impossible bests", () => {
    for (const raw of ["not json", "-1", "2.5", String(SAME_PAIRS + 1), '"6"']) {
      localStorage.setItem(BEST_SAME_KEY, raw);
      expect(loadBestSame()).toBe(0);
    }
  });
});
