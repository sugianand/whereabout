import { afterEach, describe, expect, it } from "vitest";

import { bundledById, bundledHemisphere } from "./bundled";
import {
  BEST_HEMISPHERE_KEY,
  BEST_HEMI_TROPICS_KEY,
  HEMI_MARGIN_DEG,
  HEMI_PRACTICE_PHOTOS,
  HEMI_TROPICS_DEG,
  dealHemiPractice,
  dealHemisphere,
  hemisphereMap,
  hemisphereOf,
  kmFromEquator,
  hemisphereOver,
  hemisphereReducer,
  hemisphereTally,
  hemisphereTotals,
  initialHemisphere,
  judgeHemisphere,
  loadBestHemisphere,
  rememberHemisphere,
  tropicsMap,
  type HemisphereMap,
  type HemisphereState,
} from "./hemisphere";

/** A deck with `north` photos north of the equator and `south` south of it. */
function deck(north: number, south: number, atlasLat: number | null = 10): HemisphereMap {
  return Object.fromEntries([
    ...Array.from({ length: north }, (_, i) => [`n${i}`, { lat: 10 + i, atlasLat }]),
    ...Array.from({ length: south }, (_, i) => [`s${i}`, { lat: -10 - i, atlasLat }]),
  ]);
}

afterEach(() => localStorage.clear());

const resultsOf = (state: HemisphereState) => ("results" in state ? state.results : []);

describe("hemisphereOf", () => {
  it("calls the equator itself north and everything below it south", () => {
    expect(hemisphereOf(0)).toBe("north");
    expect(hemisphereOf(51.5)).toBe("north");
    expect(hemisphereOf(-0.1)).toBe("south");
    expect(hemisphereOf(-33.9)).toBe("south");
  });
});

describe("hemisphereMap", () => {
  it("leaves out photos too near the equator or with no real latitude, and rounds to a tenth", () => {
    const map = hemisphereMap([
      { id: "near", lat: HEMI_MARGIN_DEG - 0.2, atlasLat: 5 },
      { id: "nearS", lat: -HEMI_MARGIN_DEG, atlasLat: 5 },
      { id: "bad", lat: Number.NaN, atlasLat: 5 },
      { id: "off", lat: 120, atlasLat: 5 },
      { id: "ok", lat: 48.856_6, atlasLat: -12.34 },
      { id: "unpinned", lat: -33.87, atlasLat: null },
      { id: "badPin", lat: 20, atlasLat: Number.POSITIVE_INFINITY },
    ]);
    expect(map).toEqual({
      ok: { lat: 48.9, atlasLat: -12.3 },
      unpinned: { lat: -33.9, atlasLat: null },
      badPin: { lat: 20, atlasLat: null },
    });
  });

  it("finds photos on both sides of the equator in the bundled catalog", () => {
    const ids = Object.keys(bundledHemisphere);
    for (const id of ids) {
      expect(bundledHemisphere[id].lat).toBeCloseTo(bundledById.get(id)!.photo.lat, 1);
    }
    const south = ids.filter((id) => bundledHemisphere[id].lat < 0).length;
    expect(south).toBeGreaterThan(10);
    expect(ids.length - south).toBeGreaterThan(10);
  });
});

describe("dealHemisphere", () => {
  it("is pure in the seed and never deals a photo twice", () => {
    const map = deck(30, 30);
    const a = dealHemisphere(map, 7);
    expect(dealHemisphere(map, 7)).toEqual(a);
    expect(new Set(a).size).toBe(a.length);
    expect(a.length).toBeGreaterThan(0);
  });

  it("flips a fair coin for each photo's side, however lopsided the deck", () => {
    // Nine north photos to every south one, as the catalog leans, still deals about half south.
    const map = deck(900, 100);
    let south = 0;
    let dealt = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const run = dealHemisphere(map, seed);
      dealt += run.length;
      south += run.filter((id) => id.startsWith("s")).length;
    }
    expect(south / dealt).toBeGreaterThan(0.4);
    expect(south / dealt).toBeLessThan(0.6);
  });

  it("ends when the coin lands on a side with no photos left", () => {
    const map = deck(50, 2);
    for (let seed = 1; seed <= 50; seed++) {
      const run = dealHemisphere(map, seed);
      expect(run.filter((id) => id.startsWith("s")).length).toBeLessThanOrEqual(2);
    }
  });

  it("deals nothing when one side has no photos to call", () => {
    expect(dealHemisphere(deck(20, 0), 1)).toEqual([]);
    expect(dealHemisphere(deck(0, 20), 1)).toEqual([]);
    expect(dealHemisphere({}, 1)).toEqual([]);
  });
});

describe("the run", () => {
  const map = deck(3, 3);
  const order = ["n0", "s0", "n1"];
  const start = (from?: Parameters<typeof judgeHemisphere>[]) =>
    hemisphereReducer(initialHemisphere, {
      type: "start",
      order,
      from: from?.map((args) => judgeHemisphere(...args)),
    });
  const pick = (state: HemisphereState, side: "north" | "south") =>
    hemisphereReducer(state, {
      type: "picked",
      side,
      entry: map[order[resultsOf(state).length]],
    });

  it("plays on after each right call and clears the deck when every call is right", () => {
    let state = start();
    for (const side of ["north", "south", "north"] as const) {
      state = pick(state, side);
      expect(state.phase).toBe("answered");
      expect(hemisphereOver(state)).toBe(false);
      state = hemisphereReducer(state, { type: "next" });
    }
    expect(state.phase).toBe("cleared");
    expect(hemisphereOver(state)).toBe(true);
  });

  it("ends the run at the first miss and goes no further", () => {
    let state = pick(start(), "north");
    state = hemisphereReducer(state, { type: "next" });
    state = pick(state, "north");
    expect(hemisphereOver(state)).toBe(true);
    expect(hemisphereReducer(state, { type: "next" })).toBe(state);
    expect(hemisphereTotals(resultsOf(state)).streak).toBe(1);
  });

  it("ignores a second call on an answered photo", () => {
    const state = pick(start(), "north");
    expect(pick(state, "south")).toBe(state);
  });

  it("picks a run back up after the calls it was given", () => {
    const state = start([["n0", "north", map.n0]]);
    expect(state).toMatchObject({ phase: "picking", results: [{ id: "n0" }] });
    expect(start(order.map((id) => [id, "north", map[id]] as const)).phase).toBe("cleared");
  });
});

describe("Atlas's call", () => {
  it("is the side its pin is on, judged on the photo's true side", () => {
    const missed = judgeHemisphere("x", "north", { lat: -30, atlasLat: -2 });
    expect(missed).toMatchObject({ truth: "south", correct: false, atlas: "south" });
    const called = judgeHemisphere("y", "south", { lat: -30, atlasLat: 4 });
    expect(called).toMatchObject({ correct: true, atlas: "north" });
    const none = judgeHemisphere("z", "south", { lat: -30, atlasLat: null });
    expect(none.atlas).toBeNull();
    expect(hemisphereTotals([missed, called, none])).toEqual({
      streak: 2,
      atlasRight: 1,
      atlasPlayed: 2,
    });
  });
});

describe("hemisphereTally", () => {
  it("sorts a run by the photo's own side, Atlas counted only on the photos it pinned", () => {
    const results = [
      judgeHemisphere("a", "north", { lat: 48.9, atlasLat: 51.5 }),
      judgeHemisphere("b", "north", { lat: 35.7, atlasLat: -12 }),
      // A miss is filed under the side the photo was on, not the one called.
      judgeHemisphere("c", "north", { lat: -33.9, atlasLat: -30 }),
      judgeHemisphere("d", "south", { lat: -22.9, atlasLat: null }),
    ];
    expect(hemisphereTally(results)).toEqual({
      north: { photos: 2, you: 2, atlas: 1, atlasPlayed: 2 },
      south: { photos: 2, you: 1, atlas: 1, atlasPlayed: 1 },
    });
  });

  it("is all zeros, north then south, for a run with no calls", () => {
    const tally = hemisphereTally([]);
    expect(Object.keys(tally)).toEqual(["north", "south"]);
    expect(tally.north).toEqual({ photos: 0, you: 0, atlas: 0, atlasPlayed: 0 });
    expect(tally.south).toEqual({ photos: 0, you: 0, atlas: 0, atlasPlayed: 0 });
  });
});

describe("the best run", () => {
  it("keeps a longer run, not a shorter one", () => {
    expect(loadBestHemisphere()).toBe(0);
    expect(rememberHemisphere(4)).toBe(4);
    expect(rememberHemisphere(2)).toBe(4);
    expect(loadBestHemisphere()).toBe(4);
  });

  it("keeps Near the line's best apart from the free runs'", () => {
    expect(rememberHemisphere(3)).toBe(3);
    expect(loadBestHemisphere(BEST_HEMI_TROPICS_KEY)).toBe(0);
    expect(rememberHemisphere(2, BEST_HEMI_TROPICS_KEY)).toBe(2);
    expect(rememberHemisphere(1, BEST_HEMI_TROPICS_KEY)).toBe(2);
    expect(loadBestHemisphere(BEST_HEMI_TROPICS_KEY)).toBe(2);
    expect(loadBestHemisphere()).toBe(3);
  });

  it("reads anything but a positive whole number as no best", () => {
    for (const raw of ["-3", "2.5", '"7"', "{", "0"]) {
      localStorage.setItem(BEST_HEMISPHERE_KEY, raw);
      expect(loadBestHemisphere()).toBe(0);
    }
  });
});

describe("near the line", () => {
  it("keeps only the photos inside the tropics, either side", () => {
    const map: HemisphereMap = {
      in1: { lat: 12.5, atlasLat: 40 },
      in2: { lat: -23.3, atlasLat: null },
      edge: { lat: 23.4, atlasLat: 20 },
      out: { lat: -33.9, atlasLat: -30 },
    };
    expect(HEMI_TROPICS_DEG).toBe(23.4);
    expect(tropicsMap(map)).toEqual({ in1: map.in1, in2: map.in2 });
  });

  it("deals the bundled catalog a run with photos from both sides", () => {
    const near = tropicsMap(bundledHemisphere);
    const ids = Object.keys(near);
    expect(ids.some((id) => near[id].lat > 0) && ids.some((id) => near[id].lat < 0)).toBe(true);
    const run = dealHemisphere(near, 1);
    expect(run.length).toBeGreaterThan(0);
    expect(run.every((id) => Math.abs(near[id].lat) < HEMI_TROPICS_DEG)).toBe(true);
  });
});

describe("kmFromEquator", () => {
  it("measures along the meridian, either side alike, to the nearest ten kilometres", () => {
    expect(kmFromEquator(0)).toBe(0);
    expect(kmFromEquator(3)).toBe(330);
    expect(kmFromEquator(-3)).toBe(330);
    expect(kmFromEquator(0.1)).toBe(10);
    // A quarter of the way round a meridian: pole to equator, about 10,008 km.
    expect(kmFromEquator(90)).toBe(10010);
  });
});

describe("dealHemiPractice", () => {
  const map = Object.fromEntries([
    ...Array.from({ length: 30 }, (_, i) => [`n${i}`, { lat: 10 + i, atlasLat: null }]),
    ...Array.from({ length: 30 }, (_, i) => [`s${i}`, { lat: -10 - i, atlasLat: null }]),
  ]);

  it("deals up to ten different photos, pure in the seed", () => {
    const run = dealHemiPractice(map, "south", 7);
    expect(run).toHaveLength(HEMI_PRACTICE_PHOTOS);
    expect(new Set(run).size).toBe(run.length);
    expect(dealHemiPractice(map, "south", 7)).toEqual(run);
  });

  it("leans to the side practised, though the other side still turns up", () => {
    let south = 0;
    let north = 0;
    for (let seed = 0; seed < 200; seed++) {
      for (const id of dealHemiPractice(map, "south", seed)) {
        if (id.startsWith("s")) south++;
        else north++;
      }
    }
    const share = south / (south + north);
    expect(share).toBeGreaterThan(0.62);
    expect(share).toBeLessThan(0.78);
    expect(north).toBeGreaterThan(0);
  });

  it("stops when the coin lands on an empty side, and deals nothing without both sides", () => {
    const small = { n0: { lat: 40, atlasLat: null }, s0: { lat: -40, atlasLat: null } };
    for (let seed = 0; seed < 20; seed++) {
      expect(dealHemiPractice(small, "north", seed).length).toBeLessThanOrEqual(2);
    }
    expect(dealHemiPractice({ n0: small.n0 }, "north", 1)).toEqual([]);
  });
});
