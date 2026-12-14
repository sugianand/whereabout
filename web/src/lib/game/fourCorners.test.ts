import { afterEach, describe, expect, it } from "vitest";

import { bundledById, bundledFourCorners } from "./bundled";
import {
  BEST_FC_CROSS_KEY,
  BEST_FOUR_CORNERS_KEY,
  CROSS_NEAR_DEG,
  crossMap,
  dealFcPractice,
  FC_PRACTICE_PHOTOS,
  CORNERS,
  CORNER_MARGIN_DEG,
  CORNER_SLIP_DEG,
  cornerOf,
  cornerSpread,
  cornerTally,
  isCornerSlip,
  dealFourCorners,
  fourCornersMap,
  fourCornersOver,
  fourCornersReducer,
  fourCornersTotals,
  initialFourCorners,
  judgeFourCorners,
  linesCrossed,
  linesMissed,
  linesPassed,
  loadBestFourCorners,
  rememberFourCorners,
  type Corner,
  type FourCornersEntry,
  type FourCornersMap,
  type FourCornersState,
  worldSquarePos,
} from "./fourCorners";

const SIGN: Record<Corner, [number, number]> = {
  nw: [1, -1],
  ne: [1, 1],
  sw: [-1, -1],
  se: [-1, 1],
};

/** A deck with `counts[c]` photos in each quarter, Atlas pinning each one at `atlas`. */
function deck(
  counts: Partial<Record<Corner, number>>,
  atlas: FourCornersEntry["atlas"] = { lat: 10, lng: 10 },
): FourCornersMap {
  return Object.fromEntries(
    CORNERS.flatMap((c) =>
      Array.from({ length: counts[c] ?? 0 }, (_, i) => [
        `${c}${i}`,
        { lat: SIGN[c][0] * (10 + (i % 70)), lng: SIGN[c][1] * (10 + (i % 160)), atlas },
      ]),
    ),
  );
}

afterEach(() => localStorage.clear());

const resultsOf = (state: FourCornersState) => ("results" in state ? state.results : []);

describe("cornerOf", () => {
  it("puts a point in its quarter, the equator counting north and Greenwich east", () => {
    expect(cornerOf({ lat: 51.5, lng: -0.1 })).toBe("nw");
    expect(cornerOf({ lat: 48.9, lng: 2.4 })).toBe("ne");
    expect(cornerOf({ lat: -33.9, lng: -70.7 })).toBe("sw");
    expect(cornerOf({ lat: -33.9, lng: 151.2 })).toBe("se");
    expect(cornerOf({ lat: 0, lng: 0 })).toBe("ne");
    expect(cornerOf({ lat: -0.1, lng: 0 })).toBe("se");
    expect(cornerOf({ lat: 0, lng: -0.1 })).toBe("nw");
  });
});

describe("linesCrossed", () => {
  it("names the line or lines a wrong quarter is across", () => {
    expect(linesCrossed("ne", "ne")).toEqual([]);
    expect(linesCrossed("ne", "se")).toEqual(["equator"]);
    expect(linesCrossed("ne", "nw")).toEqual(["meridian"]);
    expect(linesCrossed("ne", "sw")).toEqual(["equator", "meridian"]);
  });
});

describe("linesPassed", () => {
  it("is empty for a pin in the photo's own quarter", () => {
    expect(linesPassed({ lat: 50, lng: 9 }, "ne")).toEqual([]);
  });

  it("measures latitude past the equator and longitude past the nearer meridian", () => {
    expect(linesPassed({ lat: -3.24, lng: 20 }, "ne")).toEqual([{ line: "equator", deg: 3.2 }]);
    expect(linesPassed({ lat: 48.9, lng: 2.35 }, "nw")).toEqual([{ line: "greenwich", deg: 2.4 }]);
    expect(linesPassed({ lat: -14, lng: 178 }, "sw")).toEqual([{ line: "antimeridian", deg: 2 }]);
    expect(linesPassed({ lat: 9, lng: -8 }, "se")).toEqual([
      { line: "equator", deg: 9 },
      { line: "greenwich", deg: 8 },
    ]);
  });
});

describe("isCornerSlip", () => {
  it("is a slip only when every line crossed was crossed by less than the bar", () => {
    const under = CORNER_SLIP_DEG - 0.1;
    expect(isCornerSlip([])).toBe(false);
    expect(isCornerSlip([{ line: "equator", deg: under }])).toBe(true);
    expect(isCornerSlip([{ line: "greenwich", deg: CORNER_SLIP_DEG }])).toBe(false);
    expect(
      isCornerSlip([
        { line: "equator", deg: under },
        { line: "antimeridian", deg: 1 },
      ]),
    ).toBe(true);
    expect(
      isCornerSlip([
        { line: "equator", deg: 1 },
        { line: "greenwich", deg: 30 },
      ]),
    ).toBe(false);
  });
});

describe("worldSquarePos", () => {
  it("runs west to east across and north to south down, with Greenwich and the equator in the middle", () => {
    expect(worldSquarePos({ lat: 0, lng: 0 })).toEqual({ x: 0.5, y: 0.5 });
    expect(worldSquarePos({ lat: 90, lng: -180 })).toEqual({ x: 0, y: 0 });
    expect(worldSquarePos({ lat: -90, lng: 180 })).toEqual({ x: 1, y: 1 });
    expect(worldSquarePos({ lat: 45, lng: 90 })).toEqual({ x: 0.75, y: 0.25 });
  });

  it("holds out-of-range values to the edges", () => {
    expect(worldSquarePos({ lat: 200, lng: -500 })).toEqual({ x: 0, y: 0 });
    expect(worldSquarePos({ lat: -200, lng: 500 })).toEqual({ x: 1, y: 1 });
  });
});

describe("fourCornersMap", () => {
  it("leaves out photos near the equator or either meridian, or with no real place", () => {
    const map = fourCornersMap([
      { id: "equator", lat: CORNER_MARGIN_DEG, lng: 30, atlas: null },
      { id: "greenwich", lat: 50, lng: -CORNER_MARGIN_DEG + 0.2, atlas: null },
      { id: "fiji", lat: -17, lng: 179.5, atlas: null },
      { id: "nanLat", lat: Number.NaN, lng: 10, atlas: null },
      { id: "offLng", lat: 10, lng: 200, atlas: null },
      { id: "offLat", lat: 95, lng: 10, atlas: null },
      { id: "madrid", lat: 40.416_8, lng: -3.703_8, atlas: { lat: 48.856_6, lng: 2.352_2 } },
      { id: "unpinned", lat: -33.87, lng: 151.21, atlas: null },
      { id: "badPin", lat: -12, lng: -77, atlas: { lat: Number.NaN, lng: 5 } },
    ]);
    expect(map).toEqual({
      madrid: { lat: 40.4, lng: -3.7, atlas: { lat: 48.9, lng: 2.4 } },
      unpinned: { lat: -33.9, lng: 151.2, atlas: null },
      badPin: { lat: -12, lng: -77, atlas: null },
    });
  });

  it("finds photos in all four quarters of the bundled catalog", () => {
    const ids = Object.keys(bundledFourCorners);
    for (const id of ids) {
      const photo = bundledById.get(id)!.photo;
      expect(bundledFourCorners[id].lat).toBeCloseTo(photo.lat, 1);
      expect(bundledFourCorners[id].lng).toBeCloseTo(photo.lng, 1);
    }
    for (const corner of CORNERS) {
      expect(
        ids.filter((id) => cornerOf(bundledFourCorners[id]) === corner).length,
      ).toBeGreaterThan(3);
    }
  });
});

describe("dealFourCorners", () => {
  it("is pure in the seed, deals each photo at most once, and differs between seeds", () => {
    const map = deck({ nw: 30, ne: 30, sw: 30, se: 30 });
    const a = dealFourCorners(map, 7);
    expect(dealFourCorners(map, 7)).toEqual(a);
    expect(new Set(a).size).toBe(a.length);
    expect(a.every((id) => id in map)).toBe(true);
    expect(dealFourCorners(map, 8)).not.toEqual(a);
  });

  it("rolls a fair die for the quarter, however lopsided the deck", () => {
    // Nine in ten photos north-east: a deal that followed the deck would pay "north-east" always.
    const map = deck({ nw: 400, ne: 3600, sw: 400, se: 400 });
    const tally: Record<Corner, number> = { nw: 0, ne: 0, sw: 0, se: 0 };
    for (let seed = 1; seed <= 300; seed++) {
      for (const id of dealFourCorners(map, seed).slice(0, 8)) tally[cornerOf(map[id])]++;
    }
    const total = Object.values(tally).reduce((a, b) => a + b, 0);
    for (const corner of CORNERS) {
      expect(tally[corner] / total).toBeGreaterThan(0.2);
      expect(tally[corner] / total).toBeLessThan(0.3);
    }
  });

  it("stops when the die lands on an emptied quarter", () => {
    const map = deck({ nw: 1, ne: 50, sw: 50, se: 50 });
    for (let seed = 1; seed <= 20; seed++) {
      const order = dealFourCorners(map, seed);
      expect(order.filter((id) => id.startsWith("nw")).length).toBeLessThanOrEqual(1);
      expect(order.length).toBeLessThan(151);
    }
  });

  it("deals nothing when a quarter has no photos", () => {
    expect(dealFourCorners(deck({ nw: 5, ne: 5, sw: 5 }), 1)).toEqual([]);
    expect(dealFourCorners({}, 1)).toEqual([]);
  });
});

describe("judgeFourCorners", () => {
  it("marks the call and the quarter Atlas's pin is in", () => {
    const entry = { lat: 40.4, lng: -3.7, atlas: { lat: 48.9, lng: 2.4 } };
    expect(judgeFourCorners("madrid", "nw", entry)).toEqual({
      id: "madrid",
      picked: "nw",
      truth: "nw",
      correct: true,
      lat: 40.4,
      lng: -3.7,
      atlas: "ne",
      atlasPin: { lat: 48.9, lng: 2.4 },
    });
    const sat = judgeFourCorners("x", "se", { lat: -20, lng: 30, atlas: null });
    expect(sat.correct).toBe(true);
    expect(sat.atlas).toBeNull();
  });
});

describe("fourCornersReducer", () => {
  const map = deck({ nw: 1, ne: 1, sw: 1, se: 1 }, null);
  const order = ["nw0", "ne0", "sw0"];
  const start = fourCornersReducer(initialFourCorners, { type: "start", order });

  it("plays on through right calls and clears the deck", () => {
    let state = start;
    for (const id of order) {
      state = fourCornersReducer(state, {
        type: "picked",
        corner: cornerOf(map[id]),
        entry: map[id],
      });
      expect(state.phase).toBe("answered");
      expect(fourCornersOver(state)).toBe(false);
      state = fourCornersReducer(state, { type: "next" });
    }
    expect(state.phase).toBe("cleared");
    expect(fourCornersOver(state)).toBe(true);
    expect(fourCornersTotals(resultsOf(state)).streak).toBe(3);
  });

  it("ends the run at the first miss, and a further next does nothing", () => {
    let state = fourCornersReducer(start, { type: "picked", corner: "se", entry: map.nw0 });
    expect(fourCornersOver(state)).toBe(true);
    expect(fourCornersReducer(state, { type: "next" })).toBe(state);
    state = fourCornersReducer(state, { type: "picked", corner: "nw", entry: map.nw0 });
    expect(resultsOf(state)).toHaveLength(1);
  });

  it("ignores a call outside picking and picks up from calls already made", () => {
    expect(
      fourCornersReducer(initialFourCorners, { type: "picked", corner: "ne", entry: map.ne0 }),
    ).toBe(initialFourCorners);
    const first = judgeFourCorners("nw0", "nw", map.nw0);
    const resumed = fourCornersReducer(initialFourCorners, { type: "start", order, from: [first] });
    expect(resumed.phase).toBe("picking");
    expect(resultsOf(resumed)).toEqual([first]);
    const done = fourCornersReducer(initialFourCorners, {
      type: "start",
      order: ["nw0"],
      from: [first],
    });
    expect(done.phase).toBe("cleared");
  });
});

describe("fourCornersTotals", () => {
  it("counts Atlas's right calls only over the photos it pinned", () => {
    const results = [
      judgeFourCorners("a", "ne", { lat: 10, lng: 10, atlas: { lat: 20, lng: 20 } }),
      judgeFourCorners("b", "sw", { lat: -10, lng: -10, atlas: { lat: 5, lng: -10 } }),
      judgeFourCorners("c", "nw", { lat: -10, lng: 10, atlas: null }),
    ];
    expect(fourCornersTotals(results)).toEqual({ streak: 2, atlasRight: 1, atlasPlayed: 2 });
  });
});

describe("cornerTally", () => {
  it("sorts a run by the photo's own quarter, Atlas counted only on the photos it pinned", () => {
    const results = [
      judgeFourCorners("a", "ne", { lat: 10, lng: 10, atlas: { lat: 20, lng: 20 } }),
      judgeFourCorners("b", "ne", { lat: 30, lng: 40, atlas: { lat: -5, lng: 40 } }),
      judgeFourCorners("c", "se", { lat: -10, lng: 10, atlas: null }),
      // A miss is filed under the quarter the photo was in, not the one called.
      judgeFourCorners("d", "nw", { lat: -10, lng: -10, atlas: { lat: -20, lng: -30 } }),
    ];
    expect(cornerTally(results)).toEqual({
      nw: { photos: 0, you: 0, atlas: 0, atlasPlayed: 0 },
      ne: { photos: 2, you: 2, atlas: 1, atlasPlayed: 2 },
      sw: { photos: 1, you: 0, atlas: 1, atlasPlayed: 1 },
      se: { photos: 1, you: 1, atlas: 0, atlasPlayed: 0 },
    });
  });

  it("is all zeros for a run with no calls", () => {
    const tally = cornerTally([]);
    expect(Object.keys(tally)).toEqual([...CORNERS]);
    for (const c of CORNERS)
      expect(tally[c]).toEqual({ photos: 0, you: 0, atlas: 0, atlasPlayed: 0 });
  });
});

describe("cornerSpread", () => {
  const right = (id: string, lat: number, lng: number) =>
    judgeFourCorners(id, cornerOf({ lat, lng }), { lat, lng, atlas: null });

  it("is the fewest right calls any one quarter got", () => {
    const quarters = [
      right("a", 10, -10),
      right("b", 10, 10),
      right("c", -10, -10),
      right("d", -10, 10),
    ];
    expect(cornerSpread(quarters)).toBe(1);
    expect(cornerSpread([...quarters, right("e", 50, 50), right("f", 50, -50)])).toBe(1);
    expect(cornerSpread([...quarters, ...quarters])).toBe(2);
  });

  it("is 0 while a quarter has no right call, and a miss adds nothing", () => {
    expect(cornerSpread([])).toBe(0);
    const three = [right("a", 10, -10), right("b", 10, 10), right("c", -10, -10)];
    expect(cornerSpread(three)).toBe(0);
    // The south-east photo called north-east: filed under no quarter's right calls.
    const miss = judgeFourCorners("d", "ne", { lat: -10, lng: 10, atlas: null });
    expect(cornerSpread([...three, miss])).toBe(0);
  });
});

describe("best run", () => {
  it("keeps only a longer streak and reads junk as none", () => {
    expect(loadBestFourCorners()).toBe(0);
    expect(rememberFourCorners(4)).toBe(4);
    expect(rememberFourCorners(2)).toBe(4);
    expect(loadBestFourCorners()).toBe(4);
    localStorage.setItem(BEST_FOUR_CORNERS_KEY, '"lots"');
    expect(loadBestFourCorners()).toBe(0);
    localStorage.setItem(BEST_FOUR_CORNERS_KEY, "{");
    expect(loadBestFourCorners()).toBe(0);
  });
});

describe("near the cross", () => {
  it("keeps the photos closer than the bar to the equator or to Greenwich, not the 180th", () => {
    const at = (lat: number, lng: number): FourCornersEntry => ({ lat, lng, atlas: null });
    const map = {
      quito: at(-0.2, -78.5),
      paris: at(48.9, 2.4),
      accra: at(5.6, -0.2),
      edgeLat: at(CROSS_NEAR_DEG, 40),
      edgeLng: at(40, -CROSS_NEAR_DEG),
      tokyo: at(35.7, 139.7),
      fiji: at(-18.1, 178.4),
    };
    expect(Object.keys(crossMap(map)).sort()).toEqual(["accra", "paris", "quito"]);
  });

  it("leaves the catalog photos in all four quarters to deal", () => {
    const near = crossMap(bundledFourCorners);
    expect(new Set(Object.values(near).map(cornerOf))).toEqual(new Set(CORNERS));
    expect(Object.keys(near).length).toBeLessThan(Object.keys(bundledFourCorners).length);
    expect(dealFourCorners(near, 1).length).toBeGreaterThan(1);
  });

  it("keeps its best apart from the free runs'", () => {
    expect(rememberFourCorners(3, BEST_FC_CROSS_KEY)).toBe(3);
    expect(loadBestFourCorners(BEST_FC_CROSS_KEY)).toBe(3);
    expect(loadBestFourCorners()).toBe(0);
    expect(rememberFourCorners(1)).toBe(1);
    expect(loadBestFourCorners(BEST_FC_CROSS_KEY)).toBe(3);
  });
});

describe("dealFcPractice", () => {
  const at = { nw: [30, -30], ne: [30, 30], sw: [-30, -30], se: [-30, 30] } as const;
  const map = Object.fromEntries(
    CORNERS.flatMap((c) =>
      Array.from({ length: 20 }, (_, i) => [
        `${c}${i}`,
        { lat: at[c][0] + Math.sign(at[c][0]) * i, lng: at[c][1], atlas: null },
      ]),
    ),
  );

  it("deals up to ten different photos, pure in the seed", () => {
    const run = dealFcPractice(map, "sw", 7);
    expect(run).toHaveLength(FC_PRACTICE_PHOTOS);
    expect(new Set(run).size).toBe(run.length);
    expect(dealFcPractice(map, "sw", 7)).toEqual(run);
  });

  it("leans to the quarter practised, though every other quarter still turns up", () => {
    const seen: Record<string, number> = { nw: 0, ne: 0, sw: 0, se: 0 };
    for (let seed = 0; seed < 200; seed++) {
      for (const id of dealFcPractice(map, "sw", seed)) seen[id.slice(0, 2)] += 1;
    }
    const total = Object.values(seen).reduce((a, b) => a + b, 0);
    expect(seen.sw / total).toBeGreaterThan(0.42);
    expect(seen.sw / total).toBeLessThan(0.58);
    for (const c of ["nw", "ne", "se"]) expect(seen[c] / total).toBeGreaterThan(0.1);
  });

  it("stops when the die lands on an empty quarter, and deals nothing without all four", () => {
    const small = Object.fromEntries(
      CORNERS.map((c) => [c, { lat: at[c][0], lng: at[c][1], atlas: null }]),
    );
    for (let seed = 0; seed < 20; seed++) {
      expect(dealFcPractice(small, "ne", seed).length).toBeLessThanOrEqual(4);
    }
    const three = Object.fromEntries(Object.entries(small).filter(([id]) => id !== "se"));
    expect(dealFcPractice(three, "ne", 1)).toEqual([]);
  });
});

describe("linesMissed", () => {
  it("is empty for a right call", () => {
    expect(linesMissed({ lat: 40, lng: -3 }, "nw")).toEqual([]);
  });

  it("gives how far the photo sat from each line the call crossed, and on which side", () => {
    expect(linesMissed({ lat: -1.34, lng: 36.8 }, "ne")).toEqual([
      { line: "equator", deg: 1.3, side: "south" },
    ]);
    expect(linesMissed({ lat: 40.4, lng: -3.7 }, "se")).toEqual([
      { line: "equator", deg: 40.4, side: "north" },
      { line: "greenwich", deg: 3.7, side: "west" },
    ]);
  });

  it("measures from the 180th near it, where east of Greenwich is west of the line", () => {
    expect(linesMissed({ lat: -17.8, lng: 178.1 }, "sw")).toEqual([
      { line: "antimeridian", deg: 1.9, side: "west" },
    ]);
    expect(linesMissed({ lat: -14.3, lng: -170.7 }, "se")).toEqual([
      { line: "antimeridian", deg: 9.3, side: "east" },
    ]);
  });
});
