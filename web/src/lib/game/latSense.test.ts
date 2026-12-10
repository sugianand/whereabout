import { beforeEach, describe, expect, it } from "vitest";

import { judgeEquator } from "./equator";
import {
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
