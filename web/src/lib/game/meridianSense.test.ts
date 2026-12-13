import { beforeEach, describe, expect, it } from "vitest";

import { judgeEastWest } from "./eastWest";
import { latSenseTotals } from "./latSense";
import {
  MAX_MERIDIAN_LOG,
  MERIDIAN_CALLS_KEY,
  keepMeridianCall,
  loadMeridianCalls,
  meridianCallLog,
  meridianLean,
  meridianLeanLine,
  meridianPracticeSide,
  meridianSenseSides,
  meridianSenseVerdict,
  noteMeridianCall,
  parseMeridianCalls,
  type MeridianCallLog,
} from "./meridianSense";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null): MeridianCallLog => ({
  truth,
  pick,
  atlas,
});

describe("keeping calls", () => {
  it("keeps a judged call as three side numbers, Atlas as null where it never pinned", () => {
    expect(meridianCallLog(judgeEastWest("a", "west", { lng: 2.3, atlasLng: -1.5 }))).toEqual({
      truth: 1,
      pick: 0,
      atlas: 0,
    });
    expect(meridianCallLog(judgeEastWest("a", "west", { lng: -70, atlasLng: null }))).toEqual({
      truth: 0,
      pick: 0,
      atlas: null,
    });
  });

  it("keeps the newest calls when the log is full", () => {
    const log = [call(0, 0, null), call(1, 1, null), call(0, 1, 0)];
    expect(noteMeridianCall(log, call(1, 0, 1), 3)).toEqual([...log.slice(1), call(1, 0, 1)]);
    expect(log).toHaveLength(3);
  });

  it("reads back only well-formed calls, up to the cap", () => {
    expect(parseMeridianCalls("junk")).toEqual([]);
    expect(
      parseMeridianCalls([
        call(0, 1, null),
        { truth: 2, pick: 0, atlas: null },
        { truth: 0, pick: "west", atlas: 0 },
        { truth: 1, pick: 1 },
        [0, 1, 0],
        null,
        call(1, 1, 0),
      ]),
    ).toEqual([call(0, 1, null), call(1, 1, 0)]);
    const many = Array.from({ length: MAX_MERIDIAN_LOG + 5 }, (_, i) => call(i % 2, 0, null));
    expect(parseMeridianCalls(many)).toEqual(many.slice(5));
  });

  it("keeps each call in storage, apart from North or south?'s, and reads none from junk", () => {
    keepMeridianCall(judgeEastWest("a", "east", { lng: 30, atlasLng: 28 }));
    keepMeridianCall(judgeEastWest("b", "east", { lng: -3.7, atlasLng: null }));
    expect(loadMeridianCalls()).toEqual([call(1, 1, 1), call(0, 1, null)]);
    expect(localStorage.getItem("whereabout:hemisphere-calls")).toBeNull();
    localStorage.setItem(MERIDIAN_CALLS_KEY, "{not json");
    expect(loadMeridianCalls()).toEqual([]);
  });
});

describe("reading the calls", () => {
  const log = [call(0, 0, 0), call(0, 1, 0), call(0, 1, null), call(1, 0, 1), call(1, 1, 0)];

  it("tallies each side, west first, leaving out a side with no photos yet", () => {
    expect(meridianSenseSides(log)).toEqual([
      {
        side: "west",
        tally: { calls: 3, right: 1, atlasPlayed: 2, atlasRight: 2, rightWhereAtlas: 1 },
      },
      {
        side: "east",
        tally: { calls: 2, right: 1, atlasPlayed: 2, atlasRight: 1, rightWhereAtlas: 1 },
      },
    ]);
    expect(meridianSenseSides([call(1, 1, null)]).map((s) => s.side)).toEqual(["east"]);
  });

  it("says which way the misses lean, and nothing without one", () => {
    expect(meridianLean(log)).toEqual({ west: 1, east: 2 });
    expect(meridianLeanLine(meridianLean(log))).toBe(
      "Of your 3 misses, 1 called an eastern photo west and 2 a western photo east: you lean east.",
    );
    expect(meridianLeanLine({ west: 1, east: 0 })).toBe(
      "Of your 1 miss, 1 called an eastern photo west and 0 a western photo east: you lean west.",
    );
    expect(meridianLeanLine({ west: 2, east: 2 })).toMatch(/: no lean either way\.$/);
    expect(meridianLeanLine({ west: 0, east: 0 })).toBeNull();
  });

  it("says who tells east from west better over the photos Atlas pinned", () => {
    expect(meridianSenseVerdict(latSenseTotals(log))).toBe(
      "On the 4 photos Atlas pinned you put 2 right to Atlas's 3: Atlas still tells them apart better.",
    );
    expect(meridianSenseVerdict(latSenseTotals([call(0, 0, 1), call(1, 1, 1)]))).toBe(
      "On the same photos you put 2 right to Atlas's 1: you tell east from west better.",
    );
    expect(meridianSenseVerdict(latSenseTotals([call(0, 0, 0)]))).toBe(
      "On the same photos you put 1 right to Atlas's 1: level with Atlas.",
    );
    expect(meridianSenseVerdict(latSenseTotals([call(0, 0, null)]))).toBeNull();
  });
});

describe("the side to practise", () => {
  it("is the side whose photos you miss most, and none before a miss", () => {
    expect(meridianPracticeSide([])).toBeNull();
    expect(meridianPracticeSide([call(0, 0, null), call(1, 1, null)])).toBeNull();
    expect(meridianPracticeSide([call(1, 0, null), call(1, 0, null), call(0, 1, null)])).toBe(
      "east",
    );
  });

  it("ties to the side you get right least often, then west", () => {
    // One miss each; east's one is its only call, west's is one of two.
    expect(meridianPracticeSide([call(0, 1, null), call(0, 0, null), call(1, 0, null)])).toBe(
      "east",
    );
    expect(meridianPracticeSide([call(0, 1, null), call(1, 0, null)])).toBe("west");
  });
});
