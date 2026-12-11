import { beforeEach, describe, expect, it } from "vitest";

import { judgeHemisphere } from "./hemisphere";
import {
  HEMI_CALLS_KEY,
  MAX_HEMI_LOG,
  hemiCallLog,
  hemiLean,
  hemiLeanLine,
  hemiSenseSides,
  hemiPracticeSide,
  hemiSenseVerdict,
  keepHemiCall,
  loadHemiCalls,
  noteHemiCall,
  parseHemiCalls,
  type HemiCallLog,
} from "./hemiSense";
import { latSenseTotals } from "./latSense";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null): HemiCallLog => ({
  truth,
  pick,
  atlas,
});

describe("keeping calls", () => {
  it("keeps a judged call as three side numbers, Atlas as null where it never pinned", () => {
    expect(hemiCallLog(judgeHemisphere("a", "north", { lat: -33.9, atlasLat: 12 }))).toEqual({
      truth: 1,
      pick: 0,
      atlas: 0,
    });
    expect(hemiCallLog(judgeHemisphere("a", "north", { lat: 60, atlasLat: null }))).toEqual({
      truth: 0,
      pick: 0,
      atlas: null,
    });
  });

  it("keeps the newest calls when the log is full", () => {
    const log = [call(0, 0, null), call(1, 1, null), call(0, 1, 0)];
    expect(noteHemiCall(log, call(1, 0, 1), 3)).toEqual([...log.slice(1), call(1, 0, 1)]);
    expect(log).toHaveLength(3);
  });

  it("reads back only well-formed calls, up to the cap", () => {
    expect(parseHemiCalls("junk")).toEqual([]);
    expect(
      parseHemiCalls([
        call(0, 1, null),
        { truth: 2, pick: 0, atlas: null },
        { truth: 0, pick: "north", atlas: 0 },
        { truth: 1, pick: 1 },
        [0, 1, 0],
        null,
        call(1, 1, 0),
      ]),
    ).toEqual([call(0, 1, null), call(1, 1, 0)]);
    const many = Array.from({ length: MAX_HEMI_LOG + 5 }, (_, i) => call(i % 2, 0, null));
    expect(parseHemiCalls(many)).toEqual(many.slice(5));
  });

  it("keeps each call in storage, and reads none from junk", () => {
    keepHemiCall(judgeHemisphere("a", "south", { lat: -20, atlasLat: -18 }));
    keepHemiCall(judgeHemisphere("b", "south", { lat: 48, atlasLat: null }));
    expect(loadHemiCalls()).toEqual([call(1, 1, 1), call(0, 1, null)]);
    localStorage.setItem(HEMI_CALLS_KEY, "{not json");
    expect(loadHemiCalls()).toEqual([]);
  });
});

describe("reading the calls", () => {
  const log = [call(0, 0, 0), call(0, 1, 0), call(0, 1, null), call(1, 0, 1), call(1, 1, 0)];

  it("tallies each side, north first, leaving out a side with no photos yet", () => {
    expect(hemiSenseSides(log)).toEqual([
      {
        side: "north",
        tally: { calls: 3, right: 1, atlasPlayed: 2, atlasRight: 2, rightWhereAtlas: 1 },
      },
      {
        side: "south",
        tally: { calls: 2, right: 1, atlasPlayed: 2, atlasRight: 1, rightWhereAtlas: 1 },
      },
    ]);
    expect(hemiSenseSides([call(1, 1, null)]).map((s) => s.side)).toEqual(["south"]);
  });

  it("says which way the misses lean, and nothing without one", () => {
    expect(hemiLean(log)).toEqual({ north: 1, south: 2 });
    expect(hemiLeanLine(hemiLean(log))).toBe(
      "Of your 3 misses, 1 called a southern photo north and 2 a northern photo south: you lean south.",
    );
    expect(hemiLeanLine({ north: 1, south: 0 })).toBe(
      "Of your 1 miss, 1 called a southern photo north and 0 a northern photo south: you lean north.",
    );
    expect(hemiLeanLine({ north: 2, south: 2 })).toMatch(/: no lean either way\.$/);
    expect(hemiLeanLine({ north: 0, south: 0 })).toBeNull();
  });

  it("says who tells the hemispheres apart better over the photos Atlas pinned", () => {
    expect(hemiSenseVerdict(latSenseTotals(log))).toBe(
      "On the 4 photos Atlas pinned you put 2 right to Atlas's 3: Atlas still tells them apart better.",
    );
    expect(hemiSenseVerdict(latSenseTotals([call(0, 0, 1), call(1, 1, 1)]))).toBe(
      "On the same photos you put 2 right to Atlas's 1: you tell the hemispheres apart better.",
    );
    expect(hemiSenseVerdict(latSenseTotals([call(0, 0, 0)]))).toBe(
      "On the same photos you put 1 right to Atlas's 1: level with Atlas.",
    );
    expect(hemiSenseVerdict(latSenseTotals([call(0, 0, null)]))).toBeNull();
  });
});

describe("the side to practise", () => {
  it("is the side whose photos you miss most, and none before a miss", () => {
    expect(hemiPracticeSide([])).toBeNull();
    expect(hemiPracticeSide([call(0, 0, null), call(1, 1, null)])).toBeNull();
    expect(hemiPracticeSide([call(1, 0, null), call(1, 0, null), call(0, 1, null)])).toBe("south");
  });

  it("ties to the side you get right least often, then north", () => {
    // One miss each; south's one is its only call, north's is one of two.
    expect(hemiPracticeSide([call(0, 1, null), call(0, 0, null), call(1, 0, null)])).toBe("south");
    expect(hemiPracticeSide([call(0, 1, null), call(1, 0, null)])).toBe("north");
  });
});
