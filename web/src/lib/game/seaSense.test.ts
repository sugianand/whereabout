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
  PRACTICE_PER_BAND,
  canPractiseSea,
  dealSeaPractice,
  seaBandCounts,
  seaPractice,
  seaPracticeLine,
  type SeaCallLog,
} from "./seaSense";
import { judgeSea, seaBand, type SeaMap } from "./toTheSea";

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

describe("the practice game", () => {
  it("picks the band you miss most and the band you most often call it instead", () => {
    expect(seaPractice([])).toBeNull();
    expect(seaPractice([call(1, 1, null), call(2, 2, 2)])).toBeNull();
    // Far inland is missed twice, most often taken for inland.
    expect(
      seaPractice([call(3, 2, null), call(3, 2, null), call(3, 0, null), call(0, 1, null)]),
    ).toEqual({ missed: "far", instead: "inland" });
  });

  it("breaks ties by the worse rate, then the nearer band, then toward the coast", () => {
    // One miss each, but the coast is right half the time and inland never.
    expect(seaPractice([call(0, 1, null), call(0, 0, null), call(2, 3, null)])).toEqual({
      missed: "inland",
      instead: "far",
    });
    // Near the sea called the coast once and far inland once: the nearer band wins.
    expect(seaPractice([call(1, 3, null), call(1, 0, null)])).toEqual({
      missed: "near",
      instead: "coast",
    });
    // Inland called near the sea once and far inland once: both a band off, so coastward.
    expect(seaPractice([call(2, 3, null), call(2, 1, null)])).toEqual({
      missed: "inland",
      instead: "near",
    });
  });

  const SEA: SeaMap = Object.fromEntries([
    ...[1, 2, 3, 4].map((n) => [`c${n}`, { km: n, atlasKm: null }]),
    ...[20, 30, 40].map((km) => [`n${km}`, { km, atlasKm: 5 }]),
    ...[200, 300].map((km) => [`i${km}`, { km, atlasKm: null }]),
  ]);

  it("counts each band's photos, and can deal only with three in both bands", () => {
    const counts = seaBandCounts(SEA);
    expect(counts).toEqual({ coast: 4, near: 3, inland: 2, far: 0 });
    expect(canPractiseSea(counts, { missed: "coast", instead: "near" })).toBe(true);
    expect(canPractiseSea(counts, { missed: "near", instead: "inland" })).toBe(false);
  });

  it("deals three from each band, shuffled together, the same for the same seed", () => {
    const p = { missed: "near", instead: "coast" } as const;
    for (const seed of [0, 1, 77, 2 ** 31]) {
      const order = dealSeaPractice(SEA, p, seed);
      expect(order).toHaveLength(2 * PRACTICE_PER_BAND);
      expect(new Set(order).size).toBe(order.length);
      const bands = order.map((id) => seaBand(SEA[id].km));
      expect(bands.filter((b) => b === "near")).toHaveLength(PRACTICE_PER_BAND);
      expect(bands.filter((b) => b === "coast")).toHaveLength(PRACTICE_PER_BAND);
      expect(dealSeaPractice(SEA, p, seed)).toEqual(order);
    }
    // Not always the missed band first.
    const firsts = new Set(
      Array.from({ length: 20 }, (_, seed) => seaBand(SEA[dealSeaPractice(SEA, p, seed)[0]].km)),
    );
    expect(firsts).toEqual(new Set(["near", "coast"]));
    expect(dealSeaPractice(SEA, { missed: "inland", instead: "near" }, 0)).toEqual([]);
  });

  it("words the practice link", () => {
    expect(seaPracticeLine({ missed: "far", instead: "inland" })).toBe(
      "Six photos, three far inland and three inland: the band you miss most and the one you call it instead.",
    );
  });
});
