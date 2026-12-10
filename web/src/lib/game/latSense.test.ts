import { beforeEach, describe, expect, it } from "vitest";

import { judgeEquator, latBand, type EquatorMap } from "./equator";
import {
  LAT_PRACTICE_PER_BAND,
  canPractiseLat,
  dealLatPractice,
  latBandCounts,
  latPractice,
  latPracticeLine,
  LAT_CALLS_KEY,
  MAX_LAT_LOG,
  keepLatCall,
  latBandLine,
  latCallLog,
  latLean,
  latLeanLine,
  latSenseBands,
  latSenseLine,
  latSenseTotals,
  latSenseVerdict,
  loadLatCalls,
  noteLatCall,
  parseLatCalls,
  type LatCallLog,
} from "./latSense";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null): LatCallLog => ({
  truth,
  pick,
  atlas,
});

describe("keeping calls", () => {
  it("keeps a judged call as three band numbers, north or south alike, and Atlas as null where it never pinned", () => {
    expect(latCallLog(judgeEquator("a", "tropics", { lat: -45, atlasLat: 10 }))).toEqual({
      truth: 2,
      pick: 0,
      atlas: 0,
    });
    expect(latCallLog(judgeEquator("a", "high", { lat: 64, atlasLat: null }))).toEqual({
      truth: 3,
      pick: 3,
      atlas: null,
    });
  });

  it("keeps the newest calls when the log is full", () => {
    const log = Array.from({ length: 3 }, (_, i) => call(i, 0, null));
    expect(noteLatCall(log, call(3, 3, 3), 3)).toEqual([...log.slice(1), call(3, 3, 3)]);
    expect(log).toHaveLength(3);
  });

  it("reads back only well-formed calls, up to the cap", () => {
    expect(parseLatCalls("junk")).toEqual([]);
    expect(
      parseLatCalls([
        call(0, 1, null),
        { truth: 4, pick: 0, atlas: null },
        { truth: 1, pick: -1, atlas: null },
        { truth: 1, pick: 1, atlas: 1.5 },
        { truth: 1, pick: 1 },
        [1, 1, 1],
        null,
        call(3, 2, 1),
      ]),
    ).toEqual([call(0, 1, null), call(3, 2, 1)]);
    const many = Array.from({ length: MAX_LAT_LOG + 5 }, (_, i) => call(i % 4, 0, null));
    expect(parseLatCalls(many)).toEqual(many.slice(5));
  });

  it("keeps each call in storage, and shrugs off storage it can't read", () => {
    localStorage.setItem(LAT_CALLS_KEY, "{not json");
    expect(loadLatCalls()).toEqual([]);
    keepLatCall(judgeEquator("a", "subtropics", { lat: 30, atlasLat: 60 }));
    keepLatCall(judgeEquator("b", "mid", { lat: -3, atlasLat: null }));
    expect(loadLatCalls()).toEqual([call(1, 1, 3), call(0, 2, null)]);
  });
});

describe("reading the calls", () => {
  const log = [call(0, 0, 0), call(0, 1, 0), call(2, 2, 3), call(2, 1, null), call(3, 1, 3)];

  it("adds up every call and each band, leaving out bands with none", () => {
    expect(latSenseTotals(log)).toEqual({
      calls: 5,
      right: 2,
      atlasPlayed: 4,
      atlasRight: 3,
      rightWhereAtlas: 2,
    });
    expect(latSenseBands(log).map(({ band, tally }) => [band, tally.calls, tally.right])).toEqual([
      ["tropics", 2, 1],
      ["mid", 2, 1],
      ["high", 1, 0],
    ]);
  });

  it("splits the misses by side", () => {
    expect(latLean(log)).toEqual({ equatorward: 2, poleward: 1 });
    expect(latLeanLine(latLean(log))).toBe(
      "Of your 3 misses, 2 called it nearer the equator than it was and 1 nearer the poles: you lean toward the equator.",
    );
    expect(latLeanLine({ equatorward: 0, poleward: 1 })).toBe(
      "Of your 1 miss, 0 called it nearer the equator than it was and 1 nearer the poles: you lean toward the poles.",
    );
    expect(latLeanLine({ equatorward: 2, poleward: 2 })).toMatch(/: no lean either way\.$/);
    expect(latLeanLine({ equatorward: 0, poleward: 0 })).toBeNull();
  });

  it("words the whole read, and whether Atlas sat calls out", () => {
    const t = latSenseTotals(log);
    expect(latSenseLine(t)).toBe(
      "Over 5 calls you put 2 right (40%); Atlas put 3 of the 4 it pinned right (75%).",
    );
    expect(latSenseVerdict(t)).toBe(
      "On the 4 photos Atlas pinned you put 2 right to Atlas's 3: Atlas still reads it better.",
    );
    const all = latSenseTotals([call(1, 1, 0), call(2, 2, 2)]);
    expect(latSenseLine(all)).toBe("Over 2 calls you put 2 right (100%); Atlas put 1 right (50%).");
    expect(latSenseVerdict(all)).toBe(
      "On the same photos you put 2 right to Atlas's 1: you read latitude better.",
    );
    const none = latSenseTotals([call(1, 1, null)]);
    expect(latSenseLine(none)).toBe("Over 1 call you put 1 right (100%); Atlas sat it out.");
    expect(latSenseVerdict(none)).toBeNull();
    expect(latBandLine(none)).toBe("You 1 of 1 (100%); Atlas sat it out.");
    expect(latBandLine(t)).toBe("You 2 of 5 (40%), Atlas 3 of 4 (75%).");
  });
});

describe("the practice game", () => {
  it("picks the band you miss most and the band you most often call it instead", () => {
    expect(latPractice([])).toBeNull();
    expect(latPractice([call(1, 1, null), call(2, 2, 2)])).toBeNull();
    // The high latitudes are missed twice, most often taken for the mid-latitudes.
    expect(
      latPractice([call(3, 2, null), call(3, 2, null), call(3, 0, null), call(0, 1, null)]),
    ).toEqual({ missed: "high", instead: "mid" });
  });

  it("breaks ties by the worse rate, then the nearer band, then toward the equator", () => {
    // One miss each, but the tropics are right half the time and the mid-latitudes never.
    expect(latPractice([call(0, 1, null), call(0, 0, null), call(2, 3, null)])).toEqual({
      missed: "mid",
      instead: "high",
    });
    // The subtropics called the high latitudes once and the tropics once: the nearer band wins.
    expect(latPractice([call(1, 3, null), call(1, 0, null)])).toEqual({
      missed: "subtropics",
      instead: "tropics",
    });
    // The mid-latitudes called high once and subtropical once: both a band off, so equatorward.
    expect(latPractice([call(2, 3, null), call(2, 1, null)])).toEqual({
      missed: "mid",
      instead: "subtropics",
    });
  });

  const MAP: EquatorMap = Object.fromEntries([
    ...[1, -5, 10, 20].map((lat) => [`t${lat}`, { lat, atlasLat: null }]),
    ...[27, -30, 33].map((lat) => [`s${lat}`, { lat, atlasLat: 40 }]),
    ...[45, -50].map((lat) => [`m${lat}`, { lat, atlasLat: null }]),
  ]);

  it("counts each band's photos, north and south alike, and can deal only with three in both", () => {
    const counts = latBandCounts(MAP);
    expect(counts).toEqual({ tropics: 4, subtropics: 3, mid: 2, high: 0 });
    expect(canPractiseLat(counts, { missed: "tropics", instead: "subtropics" })).toBe(true);
    expect(canPractiseLat(counts, { missed: "subtropics", instead: "mid" })).toBe(false);
  });

  it("deals three from each band, shuffled together, the same for the same seed", () => {
    const p = { missed: "subtropics", instead: "tropics" } as const;
    for (const seed of [0, 1, 77, 2 ** 31]) {
      const order = dealLatPractice(MAP, p, seed);
      expect(order).toHaveLength(2 * LAT_PRACTICE_PER_BAND);
      expect(new Set(order).size).toBe(order.length);
      const bands = order.map((id) => latBand(MAP[id].lat));
      expect(bands.filter((b) => b === "subtropics")).toHaveLength(LAT_PRACTICE_PER_BAND);
      expect(bands.filter((b) => b === "tropics")).toHaveLength(LAT_PRACTICE_PER_BAND);
      expect(dealLatPractice(MAP, p, seed)).toEqual(order);
    }
    // Not always the missed band first.
    const firsts = new Set(
      Array.from({ length: 20 }, (_, seed) => latBand(MAP[dealLatPractice(MAP, p, seed)[0]].lat)),
    );
    expect(firsts).toEqual(new Set(["subtropics", "tropics"]));
    expect(dealLatPractice(MAP, { missed: "mid", instead: "subtropics" }, 0)).toEqual([]);
  });

  it("words the practice link", () => {
    expect(latPracticeLine({ missed: "high", instead: "mid" })).toBe(
      "Six photos, three from the high latitudes and three from the mid-latitudes: the band you miss most and the one you call it instead.",
    );
  });
});
