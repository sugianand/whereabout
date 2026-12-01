import { beforeEach, describe, expect, it } from "vitest";

import { continentOf } from "@/lib/continents";

import { bundledDeck, bundledRecords } from "./bundled";
import type { GameRecord } from "./deck";
import {
  ATLAS_FLOOR,
  ATLAS_SURE,
  BEST_PBP_KEY,
  PBP_COUNTRIES,
  PBP_MAX,
  PBP_PHOTOS,
  atlasBlend,
  atlasPbp,
  dealPbp,
  initialPbp,
  loadBestPbp,
  pbpCountries,
  pbpOptions,
  pbpPoints,
  pbpReducer,
  pbpTotals,
  pbpVerdict,
  photosWord,
  placeOnly,
  pointsWord,
  rememberPbp,
  type PbpState,
} from "./photoByPhoto";
import type { AtlasGuess } from "./types";

/** Atlas's read of a photo as its whole belief. */
function guess(belief: Record<string, number>): AtlasGuess {
  const top = Object.entries(belief)
    .sort((a, b) => b[1] - a[1])
    .map(([country, p]) => ({ country, p }));
  return { lng: 0, lat: 0, confidence: top[0]?.p ?? 0, topCountries: top, belief, clues: [] };
}

const rec = (id: string, country: string, atlas: AtlasGuess | null): GameRecord =>
  ({ photo: { id, country, lng: 0, lat: 0 }, atlas }) as unknown as GameRecord;

const OPTIONS = ["PE", "CL", "EC", "BR"];

const real = pbpCountries(bundledRecords, bundledDeck.streakIds, bundledDeck.regions);

describe("pbpCountries", () => {
  it("keeps countries with enough photos Atlas guessed that Name the country could deal", () => {
    const records = [
      ...["a", "b", "c", "d"].map((id) => rec(id, "PE", guess({ PE: 1 }))),
      ...["e", "f", "g"].map((id) => rec(id, "CL", guess({ CL: 1 }))),
      rec("h", "CL", null),
      rec("i", "CL", guess({ CL: 1 })),
    ];
    const streakIds = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
    const regions = { "South America": streakIds };
    expect(pbpCountries(records, streakIds, regions)).toEqual({
      CL: ["e", "f", "g", "i"],
      PE: ["a", "b", "c", "d"],
    });
    // A photo off the globe's countries doesn't count toward its country.
    expect(pbpCountries(records, streakIds.slice(1), regions)).toEqual({
      CL: ["e", "f", "g", "i"],
    });
  });

  it("finds a whole game's countries in the real catalog, each with Atlas's guesses", () => {
    const countries = Object.keys(real);
    expect(countries.length).toBeGreaterThanOrEqual(PBP_COUNTRIES);
    const byId = new Map(bundledRecords.map((r) => [r.photo.id, r]));
    for (const [country, ids] of Object.entries(real)) {
      expect(ids.length).toBeGreaterThanOrEqual(PBP_PHOTOS);
      for (const id of ids) {
        expect(byId.get(id)!.photo.country).toBe(country);
        expect(byId.get(id)!.atlas).not.toBeNull();
      }
    }
  });
});

describe("dealPbp", () => {
  it("deals five different countries, four of each one's own photos, the same for a seed", () => {
    for (const seed of [1, 42, 2 ** 31]) {
      const game = dealPbp(real, seed);
      expect(game).toHaveLength(PBP_COUNTRIES);
      expect(new Set(game.map((r) => r.country)).size).toBe(PBP_COUNTRIES);
      for (const round of game) {
        expect(round.ids).toHaveLength(PBP_PHOTOS);
        expect(new Set(round.ids).size).toBe(PBP_PHOTOS);
        for (const id of round.ids) expect(real[round.country]).toContain(id);
      }
      expect(dealPbp(real, seed)).toEqual(game);
    }
    expect(dealPbp(real, 1)).not.toEqual(dealPbp(real, 2));
  });

  it("deals what there is from a small pool, and nothing from none", () => {
    expect(dealPbp({ PE: ["a", "b", "c", "d"] }, 7)).toEqual([
      { country: "PE", ids: expect.arrayContaining(["a", "b", "c", "d"]) },
    ]);
    expect(dealPbp({}, 7)).toEqual([]);
  });
});

describe("pbpOptions", () => {
  it("offers the country and three more from its continent, steady for a seed", () => {
    for (const country of Object.keys(real)) {
      const options = pbpOptions(country, bundledDeck.countryPool, 99);
      expect(options).toHaveLength(4);
      expect(new Set(options).size).toBe(4);
      expect(options).toContain(country);
      for (const c of options) expect(continentOf(c)).toBe(continentOf(country));
      expect(pbpOptions(country, bundledDeck.countryPool, 99)).toEqual(options);
    }
  });
});

describe("pbpPoints", () => {
  it("pays 4 after one photo, one less for each more, and nothing for a wrong name", () => {
    expect([1, 2, 3, 4].map((n) => pbpPoints(n, true))).toEqual([4, 3, 2, 1]);
    expect([1, 2, 3, 4].map((n) => pbpPoints(n, false))).toEqual([0, 0, 0, 0]);
  });
});

describe("atlasBlend", () => {
  it("multiplies each photo's probabilities and scales the four to sum to 1", () => {
    const blend = atlasBlend([guess({ PE: 0.6, CL: 0.4 }), guess({ PE: 0.5, CL: 0.5 })], OPTIONS);
    expect(blend.map((b) => b.country)).toEqual(["PE", "CL", "EC", "BR"]);
    const pe = 0.6 * 0.5;
    const cl = 0.4 * 0.5;
    const floor = ATLAS_FLOOR * ATLAS_FLOOR;
    const total = pe + cl + 2 * floor;
    expect(blend[0]!.p).toBeCloseTo(pe / total, 10);
    expect(blend[1]!.p).toBeCloseTo(cl / total, 10);
    expect(blend.reduce((s, b) => s + b.p, 0)).toBeCloseTo(1, 10);
  });

  it("lets a later photo bring back a name an earlier one left out", () => {
    const first = guess({ CL: 0.9 });
    const blend = atlasBlend([first, guess({ PE: 0.99 }), guess({ PE: 0.99 })], OPTIONS);
    expect(blend[0]!.country).toBe("PE");
  });

  it("breaks a tie to the earlier name", () => {
    expect(atlasBlend([guess({ CL: 0.5, PE: 0.5 })], OPTIONS)[0]!.country).toBe("PE");
  });
});

describe("atlasPbp", () => {
  it("names the leader as soon as its pooled read is sure enough", () => {
    const sure = guess({ PE: 0.9, CL: 0.1 });
    expect(atlasPbp([sure, sure, sure, sure], OPTIONS, "PE")).toEqual({
      picked: "PE",
      shown: 1,
      p: expect.any(Number),
      correct: true,
      points: 4,
    });
  });

  it("waits for more photos while unsure, and pools them", () => {
    const unsure = guess({ PE: 0.5, CL: 0.3, EC: 0.2 });
    expect(atlasBlend([unsure], OPTIONS)[0]!.p).toBeLessThan(ATLAS_SURE);
    // The same lean twice passes the bar.
    expect(atlasBlend([unsure, unsure], OPTIONS)[0]!.p).toBeGreaterThanOrEqual(ATLAS_SURE);
    const play = atlasPbp([unsure, unsure, unsure, unsure], OPTIONS, "CL")!;
    expect(play).toMatchObject({ picked: "PE", shown: 2, correct: false, points: 0 });
  });

  it("says its lead after the last photo even when never sure", () => {
    const split = guess({ PE: 0.5, CL: 0.5 });
    expect(atlasPbp([split, split, split, split], OPTIONS, "PE")).toMatchObject({
      picked: "PE",
      shown: 4,
      correct: true,
      points: 1,
    });
  });

  it("skips photos it never guessed, and sits out a country it guessed none of", () => {
    const sure = guess({ CL: 0.95 });
    expect(atlasPbp([null, sure, sure, sure], OPTIONS, "CL")).toMatchObject({
      shown: 2,
      points: 3,
    });
    expect(atlasPbp([null, null, null, null], OPTIONS, "CL")).toBeNull();
  });

  it("plays every real country without seeing the answer", () => {
    const byId = new Map(bundledRecords.map((r) => [r.photo.id, r]));
    for (const round of dealPbp(real, 5)) {
      const options = pbpOptions(round.country, bundledDeck.countryPool, 5);
      const guesses = round.ids.map((id) => byId.get(id)!.atlas);
      const play = atlasPbp(guesses, options, round.country)!;
      expect(options).toContain(play.picked);
      // The truth only judges the name: Atlas says the same whatever the answer is.
      const other = options.find((c) => c !== round.country)!;
      expect(atlasPbp(guesses, options, other)).toMatchObject({
        picked: play.picked,
        shown: play.shown,
      });
      expect(play.points).toBe(pbpPoints(play.shown, play.picked === round.country));
    }
  });
});

describe("pbpReducer", () => {
  const rounds = [
    { country: "PE", ids: ["a", "b", "c", "d"] },
    { country: "CL", ids: ["e", "f", "g", "h"] },
  ];
  const atlas = [guess({ PE: 0.9 }), null, null, null];

  it("shows one photo, then more up to four, and scores the name by how many were out", () => {
    let s: PbpState = pbpReducer(initialPbp, { type: "start", rounds });
    expect(s).toMatchObject({ phase: "naming", index: 0, shown: 1 });
    for (let i = 0; i < 5; i++) s = pbpReducer(s, { type: "more" });
    expect(s).toMatchObject({ shown: 4 });
    s = pbpReducer(s, { type: "picked", country: "PE", options: OPTIONS, atlas });
    expect(s).toMatchObject({
      phase: "answered",
      result: { country: "PE", picked: "PE", shown: 4, points: 1, atlas: { shown: 1, points: 4 } },
    });
    // Nothing more shows, and no second name counts, once the country is answered.
    expect(pbpReducer(s, { type: "more" })).toBe(s);
    expect(pbpReducer(s, { type: "picked", country: "CL", options: OPTIONS, atlas })).toBe(s);

    s = pbpReducer(s, { type: "next" });
    expect(s).toMatchObject({ phase: "naming", index: 1, shown: 1 });
    s = pbpReducer(s, { type: "picked", country: "PE", options: OPTIONS, atlas });
    expect(s).toMatchObject({ phase: "answered", result: { points: 0, picked: "PE" } });
    s = pbpReducer(s, { type: "next" });
    expect(s.phase).toBe("finished");
    if (s.phase !== "finished") return;
    expect(pbpTotals(s.results)).toEqual({ you: 1, atlas: 4, right: 1, atlasRight: 1 });
  });

  it("ignores a name that isn't offered, and deals nothing from no rounds", () => {
    const s = pbpReducer(initialPbp, { type: "start", rounds });
    expect(pbpReducer(s, { type: "picked", country: "FR", options: OPTIONS, atlas })).toBe(s);
    expect(pbpReducer(s, { type: "next" })).toBe(s);
    expect(pbpReducer(initialPbp, { type: "start", rounds: [] })).toEqual({ phase: "none" });
  });

  it("picks a game up after the countries already named, or at its end when all are", () => {
    const named = {
      country: "PE",
      picked: "PE",
      shown: 2,
      points: 3,
      atlas: null,
    };
    expect(pbpReducer(initialPbp, { type: "start", rounds, from: [named] })).toMatchObject({
      phase: "naming",
      index: 1,
      shown: 1,
      results: [named],
    });
    const both = [named, { ...named, country: "CL", picked: "PE", points: 0 }];
    expect(pbpReducer(initialPbp, { type: "start", rounds, from: both })).toMatchObject({
      phase: "finished",
      results: both,
    });
  });
});

describe("words", () => {
  it("counts and judges", () => {
    expect(photosWord(1)).toBe("1 photo");
    expect(photosWord(3)).toBe("3 photos");
    expect(pointsWord(1)).toBe("1 point");
    expect(pointsWord(0)).toBe("0 points");
    expect(pbpVerdict(9, 4)).toBe("You beat Atlas");
    expect(pbpVerdict(4, 9)).toBe("Atlas wins this one");
    expect(pbpVerdict(4, 4)).toBe("Level with Atlas");
    expect(placeOnly("Darwin, Australia")).toBe("Darwin");
    expect(placeOnly("Denali National Park, Alaska, USA")).toBe("Denali National Park, Alaska");
    expect(placeOnly("Valletta")).toBe("Valletta");
  });
});

describe("the best game", () => {
  beforeEach(() => localStorage.clear());

  it("keeps a better game only, and refuses junk", () => {
    expect(loadBestPbp()).toBe(0);
    expect(rememberPbp(9)).toBe(9);
    expect(rememberPbp(7)).toBe(9);
    expect(rememberPbp(PBP_MAX)).toBe(PBP_MAX);
    for (const junk of ["21", "-1", "2.5", "nope", '"9"']) {
      localStorage.setItem(BEST_PBP_KEY, junk);
      expect(loadBestPbp()).toBe(0);
    }
  });
});
