import { afterEach, describe, expect, it } from "vitest";

import { bundledById, bundledSea } from "./bundled";
import {
  BEST_SEA_KEY,
  EDGE_MARGIN,
  SEA_BANDS,
  SEA_EDGES_KM,
  SEA_PHOTOS,
  bandsOff,
  clearOfEdges,
  dealSea,
  initialSea,
  judgeSea,
  loadBestSea,
  rememberSea,
  seaAtlasLine,
  seaBand,
  seaMap,
  seaReducer,
  seaSpan,
  seaTotals,
  seaTruthLine,
  seaVerdict,
  type SeaMap,
  type SeaState,
} from "./toTheSea";

const km = (n: number) => `${n} km`;

/** A deck with `n` photos in each band, every one clear of the edges. */
function deck(n: number, atlasKm: number | null = 1): SeaMap {
  const middles = { coast: 2, near: 40, inland: 250, far: 1200 };
  return Object.fromEntries(
    SEA_BANDS.flatMap((band) =>
      Array.from({ length: n }, (_, i) => [`${band}${i}`, { km: middles[band], atlasKm }]),
    ),
  );
}

describe("seaBand and its edges", () => {
  it("bands a distance from the coast out to far inland", () => {
    expect(seaBand(0)).toBe("coast");
    expect(seaBand(9.9)).toBe("coast");
    expect(seaBand(10)).toBe("near");
    expect(seaBand(99)).toBe("near");
    expect(seaBand(100)).toBe("inland");
    expect(seaBand(500)).toBe("far");
    expect(seaBand(3000)).toBe("far");
  });

  it("calls a distance near an edge too close to call", () => {
    for (const edge of SEA_EDGES_KM) {
      expect(clearOfEdges(edge)).toBe(false);
      expect(clearOfEdges(edge / EDGE_MARGIN + 0.01)).toBe(false);
      expect(clearOfEdges(edge * EDGE_MARGIN - 0.01)).toBe(false);
      expect(clearOfEdges(edge / EDGE_MARGIN - 0.01)).toBe(true);
      expect(clearOfEdges(edge * EDGE_MARGIN)).toBe(true);
    }
  });

  it("names each band's span in the player's units", () => {
    expect(SEA_BANDS.map((b) => seaSpan(b, "km"))).toEqual([
      "under 10 km",
      "10 to 100 km",
      "100 to 500 km",
      "over 500 km",
    ]);
    expect(SEA_BANDS.map((b) => seaSpan(b, "mi"))).toEqual([
      "under 6 mi",
      "6 to 62 mi",
      "62 to 311 mi",
      "over 311 mi",
    ]);
  });
});

describe("seaMap", () => {
  it("keeps measured photos clear of the edges, to a tenth of a km", () => {
    expect(
      seaMap([
        { id: "a", km: 3.14159, atlasKm: 812.06 },
        { id: "b", km: 10.5, atlasKm: 1 },
        { id: "c", km: null, atlasKm: 1 },
        { id: "d", km: 700, atlasKm: null },
        { id: "e", km: Number.NaN, atlasKm: 1 },
        { id: "f", km: 60, atlasKm: Number.POSITIVE_INFINITY },
      ]),
    ).toEqual({
      a: { km: 3.1, atlasKm: 812.1 },
      d: { km: 700, atlasKm: null },
      f: { km: 60, atlasKm: null },
    });
  });

  it("deals from photos in every band of the bundled catalog", () => {
    const ids = Object.keys(bundledSea);
    expect(ids.length).toBeGreaterThan(100);
    for (const id of ids) {
      expect(bundledById.has(id)).toBe(true);
      expect(clearOfEdges(bundledSea[id].km)).toBe(true);
    }
    for (const band of SEA_BANDS) {
      expect(ids.filter((id) => seaBand(bundledSea[id].km) === band).length).toBeGreaterThan(
        SEA_PHOTOS,
      );
    }
    // Atlas's pin is measured wherever it pinned the photo.
    for (const id of ids) {
      expect(bundledSea[id].atlasKm === null).toBe(bundledById.get(id)!.atlas === null);
    }
  });
});

describe("dealSea", () => {
  it("deals six different photos, the same for the same seed", () => {
    const sea = deck(10);
    const game = dealSea(sea, 42);
    expect(game).toHaveLength(SEA_PHOTOS);
    expect(new Set(game).size).toBe(SEA_PHOTOS);
    expect(dealSea(sea, 42)).toEqual(game);
    expect(dealSea(sea, 43)).not.toEqual(game);
  });

  it("draws each band about as often, however lopsided the deck", () => {
    const lopsided: Record<string, { km: number; atlasKm: null }> = {};
    for (let i = 0; i < 200; i++) lopsided[`c${i}`] = { km: 1, atlasKm: null };
    for (const [band, at] of [
      ["n", 40],
      ["i", 250],
      ["f", 1200],
    ] as const) {
      for (let i = 0; i < 20; i++) lopsided[`${band}${i}`] = { km: at, atlasKm: null };
    }
    const counts = { coast: 0, near: 0, inland: 0, far: 0 };
    for (let seed = 0; seed < 400; seed++) {
      for (const id of dealSea(lopsided, seed)) counts[seaBand(lopsided[id].km)] += 1;
    }
    const total = 400 * SEA_PHOTOS;
    for (const band of SEA_BANDS) {
      expect(counts[band] / total).toBeGreaterThan(0.2);
      expect(counts[band] / total).toBeLessThan(0.3);
    }
  });

  it("deals nothing when the photos can't fill a fair game", () => {
    expect(dealSea({}, 1)).toEqual([]);
    const oneBand = Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [`c${i}`, { km: 1, atlasKm: null }]),
    );
    expect(dealSea(oneBand, 1)).toEqual([]);
    expect(dealSea({ a: { km: 1, atlasKm: null }, b: { km: 900, atlasKm: null } }, 1)).toEqual([]);
  });

  it("deals a full game from the bundled catalog", () => {
    const game = dealSea(bundledSea, 7);
    expect(game).toHaveLength(SEA_PHOTOS);
    expect(game.every((id) => id in bundledSea)).toBe(true);
  });
});

describe("judging and the reducer", () => {
  it("judges your band and Atlas's from the photo's distances", () => {
    expect(judgeSea("a", "near", { km: 42, atlasKm: 640 })).toEqual({
      id: "a",
      picked: "near",
      truth: "near",
      correct: true,
      km: 42,
      atlas: "far",
      atlasKm: 640,
    });
    const sat = judgeSea("b", "far", { km: 2, atlasKm: null });
    expect(sat.correct).toBe(false);
    expect(sat.atlas).toBeNull();
  });

  it("plays each photo to an answer and ends after the last", () => {
    const sea = deck(3);
    const order = ["coast0", "far0"];
    let state: SeaState = seaReducer(initialSea, { type: "start", order });
    expect(state.phase).toBe("picking");
    // Moving on before a call does nothing.
    expect(seaReducer(state, { type: "next" })).toBe(state);
    state = seaReducer(state, { type: "picked", band: "coast", entry: sea.coast0 });
    expect(state.phase).toBe("answered");
    // A second call on the same photo is ignored.
    expect(seaReducer(state, { type: "picked", band: "far", entry: sea.coast0 })).toBe(state);
    state = seaReducer(state, { type: "next" });
    state = seaReducer(state, { type: "picked", band: "inland", entry: sea.far0 });
    state = seaReducer(state, { type: "next" });
    expect(state.phase).toBe("done");
    if (state.phase !== "done") return;
    expect(state.results.map((r) => [r.id, r.correct])).toEqual([
      ["coast0", true],
      ["far0", false],
    ]);
  });

  it("picks up after the calls already made", () => {
    const first = judgeSea("coast0", "coast", { km: 2, atlasKm: 1 });
    const state = seaReducer(initialSea, {
      type: "start",
      order: ["coast0", "near0"],
      from: [first],
    });
    expect(state.phase).toBe("picking");
    const done = seaReducer(initialSea, { type: "start", order: ["coast0"], from: [first] });
    expect(done.phase).toBe("done");
  });
});

describe("words and totals", () => {
  const results = [
    judgeSea("a", "coast", { km: 2, atlasKm: 3 }),
    judgeSea("b", "near", { km: 250, atlasKm: 30 }),
    judgeSea("c", "far", { km: 1200, atlasKm: null }),
  ];

  it("counts your points and Atlas's over the photos it pinned", () => {
    expect(seaTotals(results)).toEqual({ right: 2, atlasRight: 1, atlasPlayed: 2 });
    expect(bandsOff("coast", "far")).toBe(3);
    expect(bandsOff("near", "inland")).toBe(1);
    expect(bandsOff("inland", "inland")).toBe(0);
  });

  it("says the answer, Atlas's call and who won", () => {
    expect(seaTruthLine(results[1], km)).toBe("250 km from the sea: inland.");
    expect(seaAtlasLine(results[0], km)).toBe(
      "Atlas's pin is 3 km from the sea, on the coast, and got it.",
    );
    expect(seaAtlasLine(results[1], km)).toBe(
      "Atlas's pin is 30 km from the sea, near the sea: wrong.",
    );
    expect(seaAtlasLine(results[2], km)).toBe("Atlas never pinned this photo: no point for it.");
    expect(seaVerdict(4, 2)).toBe("You beat Atlas 4 to 2.");
    expect(seaVerdict(1, 3)).toBe("Atlas wins 3 to 1.");
    expect(seaVerdict(2, 2)).toBe("You and Atlas tie on 2.");
  });
});

describe("the best game", () => {
  afterEach(() => localStorage.clear());

  it("keeps a whole game's points, and only a better game replaces it", () => {
    expect(loadBestSea()).toBe(0);
    expect(rememberSea(3, SEA_PHOTOS)).toBe(3);
    expect(rememberSea(2, SEA_PHOTOS)).toBe(3);
    // A game cut short never counts.
    expect(rememberSea(5, SEA_PHOTOS - 1)).toBe(3);
    expect(rememberSea(5, SEA_PHOTOS)).toBe(5);
    expect(loadBestSea()).toBe(5);
  });

  it("refuses junk kept under its key", () => {
    for (const junk of ["7", "-1", "2.5", '"4"', "{", "0"]) {
      localStorage.setItem(BEST_SEA_KEY, junk);
      expect(loadBestSea()).toBe(0);
    }
  });
});
