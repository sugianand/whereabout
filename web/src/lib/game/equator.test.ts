import { afterEach, describe, expect, it } from "vitest";

import { bundledById, bundledEquator } from "./bundled";
import {
  BEST_EQUATOR_KEY,
  EDGE_MARGIN_DEG,
  EQUATOR_PHOTOS,
  LAT_BANDS,
  LAT_EDGES_DEG,
  clearOfLatEdges,
  dealEquator,
  equatorAtlasLine,
  equatorMap,
  equatorReducer,
  equatorTotals,
  equatorTruthLine,
  equatorVerdict,
  formatLat,
  initialEquator,
  judgeEquator,
  latBand,
  latSpan,
  latStripPos,
  latStripSegments,
  loadBestEquator,
  rememberEquator,
  type EquatorMap,
  type EquatorState,
} from "./equator";

/** A deck with `n` photos in each band, every one clear of the edges, half of them south. */
function deck(n: number, atlasLat: number | null = 10): EquatorMap {
  const middles = { tropics: 8, subtropics: 29, mid: 45, high: 64 };
  return Object.fromEntries(
    LAT_BANDS.flatMap((band) =>
      Array.from({ length: n }, (_, i) => [
        `${band}${i}`,
        { lat: i % 2 ? -middles[band] : middles[band], atlasLat },
      ]),
    ),
  );
}

afterEach(() => localStorage.clear());

describe("latBand", () => {
  it("bands by distance from the equator, north and south alike", () => {
    expect(latBand(0)).toBe("tropics");
    expect(latBand(-23.3)).toBe("tropics");
    expect(latBand(23.4)).toBe("subtropics");
    expect(latBand(-34.9)).toBe("subtropics");
    expect(latBand(35)).toBe("mid");
    expect(latBand(-54.9)).toBe("mid");
    expect(latBand(55)).toBe("high");
    expect(latBand(-89.9)).toBe("high");
  });

  it("leaves out latitudes within the margin of any edge", () => {
    for (const edge of LAT_EDGES_DEG) {
      expect(clearOfLatEdges(edge)).toBe(false);
      expect(clearOfLatEdges(-(edge + EDGE_MARGIN_DEG / 2))).toBe(false);
      expect(clearOfLatEdges(edge - EDGE_MARGIN_DEG - 0.1)).toBe(true);
      expect(clearOfLatEdges(-(edge + EDGE_MARGIN_DEG + 0.1))).toBe(true);
    }
  });

  it("names each band's span in degrees", () => {
    expect(LAT_BANDS.map(latSpan)).toEqual([
      "under 23.4°",
      "23.4° to 35°",
      "35° to 55°",
      "over 55°",
    ]);
  });

  it("writes a latitude with its hemisphere", () => {
    expect(formatLat(38.71)).toBe("38.7° N");
    expect(formatLat(-12)).toBe("12.0° S");
    expect(formatLat(0.02)).toBe("0.0°");
  });
});

describe("the pole-to-pole strip", () => {
  it("puts the South Pole at 0, the equator halfway and the North Pole at 1, clamping past the poles", () => {
    expect(latStripPos(-90)).toBe(0);
    expect(latStripPos(0)).toBe(0.5);
    expect(latStripPos(90)).toBe(1);
    expect(latStripPos(45)).toBe(0.75);
    expect(latStripPos(-120)).toBe(0);
    expect(latStripPos(95)).toBe(1);
  });

  it("cuts the strip at every band edge, each band once each side, mirrored about the equator", () => {
    const segments = latStripSegments();
    expect(segments.map((s) => s.band)).toEqual([...[...LAT_BANDS].reverse(), ...LAT_BANDS]);
    expect(segments[0].from).toBe(0);
    expect(segments.at(-1)!.to).toBe(1);
    for (let i = 1; i < segments.length; i++) {
      expect(segments[i].from).toBeCloseTo(segments[i - 1].to, 12);
    }
    for (let i = 0; i < 4; i++) {
      const south = segments[3 - i];
      const north = segments[4 + i];
      expect(south.band).toBe(north.band);
      expect(south.from).toBeCloseTo(1 - north.to, 12);
    }
    // Each edge falls where a photo at that latitude would sit.
    expect(segments[5].from).toBeCloseTo(latStripPos(LAT_EDGES_DEG[0]), 12);
    expect(segments[3].from).toBeCloseTo(latStripPos(-LAT_EDGES_DEG[0]), 12);
  });

  it("puts a photo's latitude inside a stretch of its own band", () => {
    for (const lat of [-70, -40, -30, -5, 5, 30, 40, 70]) {
      const x = latStripPos(lat);
      const at = latStripSegments().find((s) => x >= s.from && x < s.to)!;
      expect(at.band).toBe(latBand(lat));
    }
  });
});

describe("equatorMap", () => {
  it("keeps photos clear of the edges, to a tenth of a degree, and drops a bad Atlas latitude", () => {
    const map = equatorMap([
      { id: "a", lat: 48.8566, atlasLat: -33.87 },
      { id: "b", lat: 23.5, atlasLat: 10 },
      { id: "c", lat: Number.NaN, atlasLat: 10 },
      { id: "d", lat: -5, atlasLat: null },
      { id: "e", lat: 60, atlasLat: Number.POSITIVE_INFINITY },
    ]);
    expect(map).toEqual({
      a: { lat: 48.9, atlasLat: -33.9 },
      d: { lat: -5, atlasLat: null },
      e: { lat: 60, atlasLat: null },
    });
  });

  it("deals from the real catalog in more than one band, each photo's latitude its own", () => {
    const ids = Object.keys(bundledEquator);
    expect(ids.length).toBeGreaterThan(EQUATOR_PHOTOS * 4);
    const bands = new Set(ids.map((id) => latBand(bundledEquator[id].lat)));
    expect(bands).toEqual(new Set(LAT_BANDS));
    for (const id of ids.slice(0, 20)) {
      const photo = bundledById.get(id)!.photo;
      expect(bundledEquator[id].lat).toBeCloseTo(photo.lat, 1);
    }
  });
});

describe("dealEquator", () => {
  it("deals six different photos, the same for the same seed", () => {
    const map = deck(10);
    const a = dealEquator(map, 42);
    expect(a).toHaveLength(EQUATOR_PHOTOS);
    expect(new Set(a).size).toBe(EQUATOR_PHOTOS);
    expect(dealEquator(map, 42)).toEqual(a);
  });

  it("draws each band about as often, whatever the catalog leans to", () => {
    const map = {
      ...deck(3),
      ...Object.fromEntries(
        Array.from({ length: 300 }, (_, i) => [`m${i}`, { lat: 45, atlasLat: null }]),
      ),
    };
    const counts = Object.fromEntries(LAT_BANDS.map((b) => [b, 0]));
    for (let seed = 0; seed < 400; seed++) {
      for (const id of dealEquator(map, seed)) counts[latBand(map[id].lat)]++;
    }
    // A fair die over four bands gives each a quarter of 2,400 draws; the mid-latitudes, with
    // 303 photos to the others' 3, would take nearly all of them in catalog proportions.
    expect(counts.mid).toBeLessThan(1000);
    for (const band of ["tropics", "subtropics", "high"]) expect(counts[band]).toBeGreaterThan(400);
  });

  it("deals nothing when the deck can't fill a game from two bands", () => {
    const one = Object.fromEntries(
      Array.from({ length: 10 }, (_, i) => [`t${i}`, { lat: 5, atlasLat: null }]),
    );
    expect(dealEquator(one, 1)).toEqual([]);
    expect(dealEquator(deck(1), 1)).toEqual([]);
  });
});

describe("the game", () => {
  const map = deck(4, 64);
  const order = dealEquator(map, 7);

  function play(picks: (truth: string) => string): EquatorState {
    let state = equatorReducer(initialEquator, { type: "start", order });
    while (state.phase !== "done") {
      if (state.phase === "picking") {
        const entry = map[state.order[state.results.length]];
        const band = picks(latBand(entry.lat)) as (typeof LAT_BANDS)[number];
        state = equatorReducer(state, { type: "picked", band, entry });
      } else {
        state = equatorReducer(state, { type: "next" });
      }
    }
    return state;
  }

  it("scores a point for each right band and sets Atlas's pin against yours", () => {
    const state = play((truth) => truth);
    expect(state.phase).toBe("done");
    if (state.phase !== "done") return;
    const totals = equatorTotals(state.results);
    expect(totals.right).toBe(EQUATOR_PHOTOS);
    expect(totals.atlasPlayed).toBe(EQUATOR_PHOTOS);
    expect(totals.atlasRight).toBe(state.results.filter((r) => r.truth === "high").length);
  });

  it("ignores a call while the answer is up and a next before one", () => {
    const start = equatorReducer(initialEquator, { type: "start", order });
    expect(equatorReducer(start, { type: "next" })).toBe(start);
    const entry = map[order[0]];
    const answered = equatorReducer(start, { type: "picked", band: "tropics", entry });
    expect(equatorReducer(answered, { type: "picked", band: "high", entry })).toBe(answered);
  });

  it("ends at once when nothing could be dealt", () => {
    expect(equatorReducer(initialEquator, { type: "start", order: [] })).toEqual({
      phase: "done",
      order: [],
      results: [],
    });
  });
});

describe("the words", () => {
  it("say the latitude, Atlas's pin and who won", () => {
    const right = judgeEquator("x", "mid", { lat: -38.7, atlasLat: 61.2 });
    expect(equatorTruthLine(right)).toBe("38.7° S: mid-latitudes.");
    expect(equatorAtlasLine(right)).toBe("Atlas's pin is at 61.2° N, high latitudes: wrong.");
    const both = judgeEquator("y", "tropics", { lat: 3, atlasLat: -9 });
    expect(equatorAtlasLine(both)).toBe("Atlas's pin is at 9.0° S, tropics, and got it.");
    const none = judgeEquator("z", "high", { lat: 70, atlasLat: null });
    expect(none.atlas).toBeNull();
    expect(equatorAtlasLine(none)).toBe("Atlas never pinned this photo: no point for it.");
    expect(equatorVerdict(4, 2)).toBe("You beat Atlas 4 to 2.");
    expect(equatorVerdict(1, 3)).toBe("Atlas wins 3 to 1.");
    expect(equatorVerdict(2, 2)).toBe("You and Atlas tie on 2.");
  });
});

describe("the best", () => {
  it("keeps only a whole game's points when they beat the best", () => {
    expect(loadBestEquator()).toBe(0);
    expect(rememberEquator(3, EQUATOR_PHOTOS)).toBe(3);
    expect(rememberEquator(2, EQUATOR_PHOTOS)).toBe(3);
    expect(rememberEquator(5, EQUATOR_PHOTOS - 1)).toBe(3);
    expect(loadBestEquator()).toBe(3);
  });

  it("reads a forged or broken best as none", () => {
    for (const raw of ["7", "2.5", "-1", '"4"', "{"]) {
      localStorage.setItem(BEST_EQUATOR_KEY, raw);
      expect(loadBestEquator()).toBe(0);
    }
  });
});
