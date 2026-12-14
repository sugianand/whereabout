import { afterEach, describe, expect, it } from "vitest";

import { bundledById, bundledEastWest } from "./bundled";
import {
  BEST_EAST_WEST_KEY,
  EW_PRACTICE_PHOTOS,
  MERIDIAN_MARGIN_DEG,
  dealEastWest,
  dealEwPractice,
  eastWestMap,
  eastWestOver,
  eastWestReducer,
  eastWestTotals,
  initialEastWest,
  judgeEastWest,
  lngStripPos,
  loadBestEastWest,
  meridianSideOf,
  meridianTally,
  rememberEastWest,
  type EastWestMap,
  type EastWestState,
  BEST_EW_GREENWICH_KEY,
  GREENWICH_NEAR_DEG,
  greenwichMap,
  nearestMeridian,
} from "./eastWest";
import { fairCoinDeal } from "./hemisphere";

/** A deck with `west` photos west of Greenwich and `east` east of it. */
function deck(west: number, east: number, atlasLng: number | null = 10): EastWestMap {
  return Object.fromEntries([
    ...Array.from({ length: west }, (_, i) => [`w${i}`, { lng: -10 - (i % 160), atlasLng }]),
    ...Array.from({ length: east }, (_, i) => [`e${i}`, { lng: 10 + (i % 160), atlasLng }]),
  ]);
}

afterEach(() => localStorage.clear());

const resultsOf = (state: EastWestState) => ("results" in state ? state.results : []);

describe("meridianSideOf", () => {
  it("calls Greenwich itself east and everything west of it west", () => {
    expect(meridianSideOf(0)).toBe("east");
    expect(meridianSideOf(2.35)).toBe("east");
    expect(meridianSideOf(-0.1)).toBe("west");
    expect(meridianSideOf(-74)).toBe("west");
    expect(meridianSideOf(179.9)).toBe("east");
    expect(meridianSideOf(-179.9)).toBe("west");
  });
});

describe("lngStripPos", () => {
  it("runs from the 180th meridian in the west through Greenwich to the 180th in the east", () => {
    expect(lngStripPos(-180)).toBe(0);
    expect(lngStripPos(0)).toBe(0.5);
    expect(lngStripPos(180)).toBe(1);
    expect(lngStripPos(-90)).toBe(0.25);
    expect(lngStripPos(500)).toBe(1);
    expect(lngStripPos(-500)).toBe(0);
  });
});

describe("eastWestMap", () => {
  it("leaves out photos near either meridian or with no real longitude, and rounds to a tenth", () => {
    const map = eastWestMap([
      { id: "greenwich", lng: -MERIDIAN_MARGIN_DEG + 0.1, atlasLng: 5 },
      { id: "edge", lng: MERIDIAN_MARGIN_DEG, atlasLng: 5 },
      { id: "fiji", lng: 179.5, atlasLng: 5 },
      { id: "samoaEdge", lng: -(180 - MERIDIAN_MARGIN_DEG), atlasLng: 5 },
      { id: "bad", lng: Number.NaN, atlasLng: 5 },
      { id: "off", lng: 200, atlasLng: 5 },
      { id: "ok", lng: -3.703_8, atlasLng: 2.352_2 },
      { id: "unpinned", lng: 151.21, atlasLng: null },
      { id: "badPin", lng: -70, atlasLng: Number.NEGATIVE_INFINITY },
    ]);
    expect(map).toEqual({
      ok: { lng: -3.7, atlasLng: 2.4 },
      unpinned: { lng: 151.2, atlasLng: null },
      badPin: { lng: -70, atlasLng: null },
    });
  });

  it("finds photos on both sides of Greenwich in the bundled catalog", () => {
    const ids = Object.keys(bundledEastWest);
    for (const id of ids) {
      expect(bundledEastWest[id].lng).toBeCloseTo(bundledById.get(id)!.photo.lng, 1);
    }
    const west = ids.filter((id) => bundledEastWest[id].lng < 0).length;
    expect(west).toBeGreaterThan(10);
    expect(ids.length - west).toBeGreaterThan(10);
  });
});

describe("fairCoinDeal", () => {
  it("leaves the piles it is given untouched", () => {
    const piles = [["a", "b"], ["c"]];
    fairCoinDeal(piles, 3);
    expect(piles).toEqual([["a", "b"], ["c"]]);
  });
});

describe("dealEastWest", () => {
  it("is pure in the seed and never deals a photo twice", () => {
    const map = deck(30, 30);
    const a = dealEastWest(map, 7);
    expect(dealEastWest(map, 7)).toEqual(a);
    expect(new Set(a).size).toBe(a.length);
    expect(a.length).toBeGreaterThan(0);
  });

  it("flips a fair coin for each photo's side, however lopsided the deck", () => {
    // Two east photos to every west one, as the catalog leans, still deals about half west.
    const map = deck(300, 600);
    let west = 0;
    let dealt = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const run = dealEastWest(map, seed);
      dealt += run.length;
      west += run.filter((id) => id.startsWith("w")).length;
    }
    expect(west / dealt).toBeGreaterThan(0.4);
    expect(west / dealt).toBeLessThan(0.6);
  });

  it("deals nothing when one side has no photos to call", () => {
    expect(dealEastWest(deck(20, 0), 1)).toEqual([]);
    expect(dealEastWest(deck(0, 20), 1)).toEqual([]);
    expect(dealEastWest({}, 1)).toEqual([]);
  });
});

describe("the run", () => {
  const map = deck(3, 3);
  const order = ["w0", "e0", "w1"];
  const start = () => eastWestReducer(initialEastWest, { type: "start", order });
  const pick = (state: EastWestState, side: "west" | "east") =>
    eastWestReducer(state, { type: "picked", side, entry: map[order[resultsOf(state).length]] });

  it("plays on after each right call and clears the deck when every call is right", () => {
    let state = start();
    for (const side of ["west", "east", "west"] as const) {
      state = pick(state, side);
      expect(state.phase).toBe("answered");
      expect(eastWestOver(state)).toBe(false);
      state = eastWestReducer(state, { type: "next" });
    }
    expect(state.phase).toBe("cleared");
    expect(eastWestOver(state)).toBe(true);
    expect(eastWestTotals(resultsOf(state)).streak).toBe(3);
  });

  it("ends the run at the first miss, and ignores a call or a next after it", () => {
    let state = pick(start(), "west");
    state = eastWestReducer(state, { type: "next" });
    state = pick(state, "west");
    expect(eastWestOver(state)).toBe(true);
    expect(eastWestReducer(state, { type: "next" })).toBe(state);
    expect(pick(state, "east")).toBe(state);
    expect(eastWestTotals(resultsOf(state)).streak).toBe(1);
  });

  it("starts an empty deck already over", () => {
    const state = eastWestReducer(initialEastWest, { type: "start", order: [] });
    expect(eastWestOver(state)).toBe(true);
  });

  it("picks up from calls already made, at the next photo or cleared when none are left", () => {
    const made = [judgeEastWest("w0", "west", map.w0)];
    const state = eastWestReducer(initialEastWest, { type: "start", order, from: made });
    expect(state.phase).toBe("picking");
    expect(pick(state, "east").phase).toBe("answered");
    expect(eastWestTotals(resultsOf(pick(state, "east"))).streak).toBe(2);
    const all = order.map((id) => judgeEastWest(id, id[0] === "w" ? "west" : "east", map[id]));
    expect(eastWestReducer(initialEastWest, { type: "start", order, from: all }).phase).toBe(
      "cleared",
    );
  });
});

describe("Atlas's call", () => {
  it("is the side its pin is on, and counts only the photos it pinned", () => {
    const right = judgeEastWest("a", "west", { lng: -3.7, atlasLng: -8.6 });
    const wrong = judgeEastWest("b", "east", { lng: -1.5, atlasLng: 2.3 });
    const sat = judgeEastWest("c", "east", { lng: 30, atlasLng: null });
    expect(right.atlas).toBe("west");
    expect(wrong.atlas).toBe("east");
    expect(wrong.truth).toBe("west");
    expect(sat.atlas).toBeNull();
    expect(eastWestTotals([right, wrong, sat])).toEqual({
      streak: 2,
      atlasRight: 1,
      atlasPlayed: 2,
    });
  });
});

describe("meridianTally", () => {
  it("sorts a run by the photo's own side, Atlas counted only on the photos it pinned", () => {
    const results = [
      judgeEastWest("a", "west", { lng: -3.7, atlasLng: -8.6 }),
      judgeEastWest("b", "west", { lng: -70, atlasLng: 2.3 }),
      // A miss is filed under the side the photo was on, not the one called.
      judgeEastWest("c", "west", { lng: 151.2, atlasLng: 150 }),
      judgeEastWest("d", "east", { lng: 30, atlasLng: null }),
    ];
    expect(meridianTally(results)).toEqual({
      west: { photos: 2, you: 2, atlas: 1, atlasPlayed: 2 },
      east: { photos: 2, you: 1, atlas: 1, atlasPlayed: 1 },
    });
  });

  it("is all zeros, west then east, for a run with no calls", () => {
    const tally = meridianTally([]);
    expect(Object.keys(tally)).toEqual(["west", "east"]);
    expect(tally.west).toEqual({ photos: 0, you: 0, atlas: 0, atlasPlayed: 0 });
    expect(tally.east).toEqual({ photos: 0, you: 0, atlas: 0, atlasPlayed: 0 });
  });
});

describe("the best run", () => {
  it("keeps only a longer run, and reads junk as no best", () => {
    expect(loadBestEastWest()).toBe(0);
    expect(rememberEastWest(4)).toBe(4);
    expect(rememberEastWest(2)).toBe(4);
    expect(loadBestEastWest()).toBe(4);
    localStorage.setItem(BEST_EAST_WEST_KEY, '"lots"');
    expect(loadBestEastWest()).toBe(0);
    localStorage.setItem(BEST_EAST_WEST_KEY, "{");
    expect(loadBestEastWest()).toBe(0);
  });
});

describe("nearestMeridian", () => {
  it("measures from Greenwich up to 90° either side, and from the 180th beyond", () => {
    expect(nearestMeridian(2.34)).toEqual({ meridian: "greenwich", deg: 2.3 });
    expect(nearestMeridian(-0.5)).toEqual({ meridian: "greenwich", deg: 0.5 });
    expect(nearestMeridian(90)).toEqual({ meridian: "greenwich", deg: 90 });
    expect(nearestMeridian(-90.5)).toEqual({ meridian: "antimeridian", deg: 89.5 });
    expect(nearestMeridian(179.2)).toEqual({ meridian: "antimeridian", deg: 0.8 });
    expect(nearestMeridian(-180)).toEqual({ meridian: "antimeridian", deg: 0 });
  });

  it("holds an out-of-range longitude to the 180th", () => {
    expect(nearestMeridian(190)).toEqual({ meridian: "antimeridian", deg: 0 });
  });
});

describe("near Greenwich", () => {
  it("keeps only the photos closer to the prime meridian than the bar", () => {
    const map = {
      madrid: { lng: -3.7, atlasLng: -8.6 },
      lagos: { lng: 3.4, atlasLng: null },
      edge: { lng: -GREENWICH_NEAR_DEG, atlasLng: 0 },
      cairo: { lng: 31.2, atlasLng: 29 },
      fiji: { lng: 178.4, atlasLng: -179 },
    };
    expect(Object.keys(greenwichMap(map)).sort()).toEqual(["lagos", "madrid"]);
  });

  it("leaves the catalog photos on both sides of Greenwich to deal", () => {
    const near = greenwichMap(bundledEastWest);
    const sides = new Set(Object.values(near).map((e) => meridianSideOf(e.lng)));
    expect(sides).toEqual(new Set(["west", "east"]));
    expect(dealEastWest(near, 1).length).toBeGreaterThan(1);
  });

  it("keeps its best apart from the free runs'", () => {
    expect(rememberEastWest(3, BEST_EW_GREENWICH_KEY)).toBe(3);
    expect(loadBestEastWest(BEST_EW_GREENWICH_KEY)).toBe(3);
    expect(loadBestEastWest()).toBe(0);
    expect(rememberEastWest(1)).toBe(1);
    expect(loadBestEastWest(BEST_EW_GREENWICH_KEY)).toBe(3);
  });
});

describe("dealEwPractice", () => {
  const map = Object.fromEntries([
    ...Array.from({ length: 30 }, (_, i) => [`w${i}`, { lng: -10 - i, atlasLng: null }]),
    ...Array.from({ length: 30 }, (_, i) => [`e${i}`, { lng: 10 + i, atlasLng: null }]),
  ]);

  it("deals up to ten different photos, pure in the seed", () => {
    const run = dealEwPractice(map, "west", 7);
    expect(run).toHaveLength(EW_PRACTICE_PHOTOS);
    expect(new Set(run).size).toBe(run.length);
    expect(dealEwPractice(map, "west", 7)).toEqual(run);
  });

  it("leans to the side practised, though the other side still turns up", () => {
    let west = 0;
    let east = 0;
    for (let seed = 0; seed < 200; seed++) {
      for (const id of dealEwPractice(map, "west", seed)) {
        if (id.startsWith("w")) west++;
        else east++;
      }
    }
    const share = west / (west + east);
    expect(share).toBeGreaterThan(0.62);
    expect(share).toBeLessThan(0.78);
    expect(east).toBeGreaterThan(0);
  });

  it("stops when the coin lands on an empty side, and deals nothing without both sides", () => {
    const small = { w0: { lng: -40, atlasLng: null }, e0: { lng: 40, atlasLng: null } };
    for (let seed = 0; seed < 20; seed++) {
      expect(dealEwPractice(small, "east", seed).length).toBeLessThanOrEqual(2);
    }
    expect(dealEwPractice({ e0: small.e0 }, "east", 1)).toEqual([]);
  });
});
