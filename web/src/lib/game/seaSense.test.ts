import { beforeEach, describe, expect, it } from "vitest";

import {
  MAX_SEA_LOG,
  SEA_CALLS_KEY,
  keepSeaCall,
  loadSeaCalls,
  noteSeaCall,
  parseSeaCalls,
  seaBandLine,
  seaCallLog,
  seaLean,
  seaLeanLine,
  seaSenseBands,
  seaSenseLine,
  seaSenseTotals,
  seaSenseVerdict,
  type SeaCallLog,
} from "./seaSense";
import { judgeSea } from "./toTheSea";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null): SeaCallLog => ({
  truth,
  pick,
  atlas,
});

describe("keeping calls", () => {
  it("keeps a judged call as three band numbers, and Atlas as null where it never pinned", () => {
    expect(seaCallLog(judgeSea("a", "coast", { km: 142, atlasKm: 3 }))).toEqual({
      truth: 2,
      pick: 0,
      atlas: 0,
    });
    expect(seaCallLog(judgeSea("a", "far", { km: 900, atlasKm: null }))).toEqual({
      truth: 3,
      pick: 3,
      atlas: null,
    });
  });

  it("keeps the newest calls when the log is full", () => {
    const log = Array.from({ length: 3 }, (_, i) => call(i, 0, null));
    expect(noteSeaCall(log, call(3, 3, 3), 3)).toEqual([...log.slice(1), call(3, 3, 3)]);
    expect(log).toHaveLength(3);
  });

  it("reads back only well-formed calls, up to the cap", () => {
    expect(parseSeaCalls("junk")).toEqual([]);
    expect(
      parseSeaCalls([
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
    const many = Array.from({ length: MAX_SEA_LOG + 5 }, (_, i) => call(i % 4, 0, null));
    expect(parseSeaCalls(many)).toEqual(many.slice(5));
  });

  it("keeps each call in storage, and shrugs off storage it can't read", () => {
    localStorage.setItem(SEA_CALLS_KEY, "{not json");
    expect(loadSeaCalls()).toEqual([]);
    keepSeaCall(judgeSea("a", "near", { km: 40, atlasKm: 600 }));
    keepSeaCall(judgeSea("b", "inland", { km: 3, atlasKm: null }));
    expect(loadSeaCalls()).toEqual([call(1, 1, 3), call(0, 2, null)]);
  });
});

describe("reading the calls", () => {
  const log = [call(0, 0, 0), call(0, 1, 0), call(2, 2, 3), call(2, 1, null), call(3, 1, 3)];

  it("adds up every call and each band, leaving out bands with none", () => {
    expect(seaSenseTotals(log)).toEqual({
      calls: 5,
      right: 2,
      atlasPlayed: 4,
      atlasRight: 3,
      rightWhereAtlas: 2,
    });
    expect(seaSenseBands(log).map(({ band, tally }) => [band, tally.calls, tally.right])).toEqual([
      ["coast", 2, 1],
      ["inland", 2, 1],
      ["far", 1, 0],
    ]);
  });

  it("splits the misses by side", () => {
    expect(seaLean(log)).toEqual({ coastward: 2, inland: 1 });
    expect(seaLeanLine(seaLean(log))).toBe(
      "Of your 3 misses, 2 called it nearer the coast than it was and 1 further inland: you lean coastward.",
    );
    expect(seaLeanLine({ coastward: 0, inland: 1 })).toBe(
      "Of your 1 miss, 0 called it nearer the coast than it was and 1 further inland: you lean inland.",
    );
    expect(seaLeanLine({ coastward: 2, inland: 2 })).toMatch(/: no lean either way\.$/);
    expect(seaLeanLine({ coastward: 0, inland: 0 })).toBeNull();
  });

  it("words the whole read, and whether Atlas sat calls out", () => {
    const t = seaSenseTotals(log);
    expect(seaSenseLine(t)).toBe(
      "Over 5 calls you put 2 right (40%); Atlas put 3 of the 4 it pinned right (75%).",
    );
    expect(seaSenseVerdict(t)).toBe(
      "On the 4 photos Atlas pinned you put 2 right to Atlas's 3: Atlas still reads it better.",
    );
    const all = seaSenseTotals([call(1, 1, 0), call(2, 2, 2)]);
    expect(seaSenseLine(all)).toBe("Over 2 calls you put 2 right (100%); Atlas put 1 right (50%).");
    expect(seaSenseVerdict(all)).toBe(
      "On the same photos you put 2 right to Atlas's 1: you read the sea better.",
    );
    const none = seaSenseTotals([call(1, 1, null)]);
    expect(seaSenseLine(none)).toBe("Over 1 call you put 1 right (100%); Atlas sat it out.");
    expect(seaSenseVerdict(none)).toBeNull();
    expect(seaBandLine(none)).toBe("You 1 of 1 (100%); Atlas sat it out.");
    expect(seaBandLine(t)).toBe("You 2 of 5 (40%), Atlas 3 of 4 (75%).");
  });
});
