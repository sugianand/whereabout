import { beforeEach, describe, expect, it } from "vitest";

import { judgeFourCorners } from "./fourCorners";
import { latSenseTotals } from "./latSense";
import {
  MAX_QUARTER_LOG,
  QUARTER_CALLS_KEY,
  keepQuarterCall,
  loadQuarterCalls,
  noteQuarterCall,
  parseQuarterCalls,
  quarterCallLog,
  quarterMisses,
  quarterMissesLine,
  quarterPracticeCorner,
  quarterSenseQuarters,
  quarterSenseVerdict,
  quarterWords,
  type QuarterCallLog,
} from "./quarterSense";

beforeEach(() => localStorage.clear());

// Quarters by index: 0 north-west, 1 north-east, 2 south-west, 3 south-east.
const call = (truth: number, pick: number, atlas: number | null): QuarterCallLog => ({
  truth,
  pick,
  atlas,
});

describe("keeping calls", () => {
  it("keeps a judged call as three quarter numbers, Atlas as null where it never pinned", () => {
    const paris = { lat: 48.9, lng: 2.4, atlas: { lat: 40.4, lng: -3.7 } };
    expect(quarterCallLog(judgeFourCorners("a", "se", paris))).toEqual({
      truth: 1,
      pick: 3,
      atlas: 0,
    });
    const lima = { lat: -12, lng: -77, atlas: null };
    expect(quarterCallLog(judgeFourCorners("b", "sw", lima))).toEqual({
      truth: 2,
      pick: 2,
      atlas: null,
    });
  });

  it("keeps the newest calls when the log is full", () => {
    const log = [call(0, 0, null), call(1, 1, null), call(2, 3, 2)];
    expect(noteQuarterCall(log, call(3, 0, 3), 3)).toEqual([...log.slice(1), call(3, 0, 3)]);
    expect(log).toHaveLength(3);
  });

  it("reads back only well-formed calls, up to the cap", () => {
    expect(parseQuarterCalls("junk")).toEqual([]);
    expect(
      parseQuarterCalls([
        call(0, 3, null),
        { truth: 4, pick: 0, atlas: null },
        { truth: 1.5, pick: 0, atlas: null },
        { truth: 0, pick: "ne", atlas: 0 },
        { truth: 1, pick: 1, atlas: -1 },
        { truth: 1, pick: 1 },
        [0, 1, 0],
        null,
        call(3, 3, 1),
      ]),
    ).toEqual([call(0, 3, null), call(3, 3, 1)]);
    const many = Array.from({ length: MAX_QUARTER_LOG + 5 }, (_, i) => call(i % 4, 0, null));
    expect(parseQuarterCalls(many)).toEqual(many.slice(5));
  });

  it("keeps each call in storage, apart from East or west?'s, and reads none from junk", () => {
    keepQuarterCall(judgeFourCorners("a", "ne", { lat: 35.7, lng: 139.7, atlas: null }));
    keepQuarterCall(
      judgeFourCorners("b", "nw", { lat: -33.9, lng: 151.2, atlas: { lat: -37.8, lng: 145 } }),
    );
    expect(loadQuarterCalls()).toEqual([call(1, 1, null), call(3, 0, 3)]);
    expect(localStorage.getItem("whereabout:meridian-calls")).toBeNull();
    localStorage.setItem(QUARTER_CALLS_KEY, "{not json");
    expect(loadQuarterCalls()).toEqual([]);
  });
});

describe("reading the calls", () => {
  // Right in the north-west; a north-east photo called south-east (the equator); a south-west
  // photo called south-east (the meridian); a south-east photo called north-west (both).
  const log = [call(0, 0, 0), call(1, 3, 1), call(2, 3, null), call(3, 0, 1)];

  it("tallies each quarter in map order, leaving out a quarter with no photos yet", () => {
    expect(quarterSenseQuarters(log).map((q) => [q.corner, q.tally])).toEqual([
      ["nw", { calls: 1, right: 1, atlasPlayed: 1, atlasRight: 1, rightWhereAtlas: 1 }],
      ["ne", { calls: 1, right: 0, atlasPlayed: 1, atlasRight: 1, rightWhereAtlas: 0 }],
      ["sw", { calls: 1, right: 0, atlasPlayed: 0, atlasRight: 0, rightWhereAtlas: 0 }],
      ["se", { calls: 1, right: 0, atlasPlayed: 1, atlasRight: 0, rightWhereAtlas: 0 }],
    ]);
    expect(quarterSenseQuarters([call(2, 2, null)]).map((q) => q.corner)).toEqual(["sw"]);
  });

  it("counts the lines the misses crossed, a miss into the opposite quarter on both", () => {
    expect(quarterMisses(log)).toEqual({ misses: 3, equator: 2, meridian: 2, both: 1 });
    expect(quarterMisses([call(0, 0, null)])).toEqual({
      misses: 0,
      equator: 0,
      meridian: 0,
      both: 0,
    });
  });

  it("says which line the misses cross most, and nothing without one", () => {
    expect(quarterMissesLine(quarterMisses(log))).toBe(
      "Of your 3 misses, 2 crossed the equator and 2 the meridian (1 crossed both): neither line more than the other.",
    );
    expect(quarterMissesLine({ misses: 1, equator: 1, meridian: 0, both: 0 })).toBe(
      "Of your 1 miss, 1 crossed the equator and 0 the meridian: the equator trips you most.",
    );
    expect(quarterMissesLine({ misses: 3, equator: 1, meridian: 3, both: 1 })).toMatch(
      /: the meridian trips you most\.$/,
    );
    expect(quarterMissesLine({ misses: 0, equator: 0, meridian: 0, both: 0 })).toBeNull();
  });

  it("says who reads the quarters better over the photos Atlas pinned", () => {
    expect(quarterSenseVerdict(latSenseTotals(log))).toBe(
      "On the 3 photos Atlas pinned you put 1 right to Atlas's 2: Atlas still reads them better.",
    );
    expect(quarterSenseVerdict(latSenseTotals([call(0, 0, 1), call(3, 3, 3)]))).toBe(
      "On the same photos you put 2 right to Atlas's 1: you read the quarters better.",
    );
    expect(quarterSenseVerdict(latSenseTotals([call(0, 0, 0)]))).toBe(
      "On the same photos you put 1 right to Atlas's 1: level with Atlas.",
    );
    expect(quarterSenseVerdict(latSenseTotals([call(0, 0, null)]))).toBeNull();
  });
});

describe("the quarter to practise", () => {
  it("is the quarter whose photos you miss most, and none before a miss", () => {
    expect(quarterPracticeCorner([])).toBeNull();
    expect(quarterPracticeCorner([call(0, 0, null), call(3, 3, null)])).toBeNull();
    expect(
      quarterPracticeCorner([call(2, 0, null), call(2, 3, null), call(1, 0, null), call(1, 1, 1)]),
    ).toBe("sw");
  });

  it("ties to the quarter you get right least often, then the first on the map", () => {
    // One miss each; south-east's is its only call, north-east's is one of two.
    expect(quarterPracticeCorner([call(1, 0, null), call(1, 1, null), call(3, 2, null)])).toBe(
      "se",
    );
    expect(quarterPracticeCorner([call(3, 2, null), call(1, 0, null)])).toBe("ne");
  });

  it("names the quarter in a sentence", () => {
    expect(quarterWords("sw")).toBe("photos from the south-west");
  });
});
