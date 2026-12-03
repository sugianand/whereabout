import { beforeEach, describe, expect, it } from "vitest";

import { bundledSameCountries } from "./bundled";
import { SAME_PAIRS } from "./sameCountry";
import {
  SAME_DAILY_KEY,
  dailySamePairs,
  loadSameDay,
  loadSameDays,
  parseSameDay,
  rememberSameDay,
  sameDailyShare,
  sameDayDone,
  sameDayResults,
  sameResume,
  sameSquare,
  type SameDayCall,
} from "./sameDaily";

beforeEach(() => localStorage.clear());

const COUNTRIES: Record<string, string> = {
  a: "FR",
  b: "FR",
  c: "ES",
  d: "PT",
  e: "IT",
  f: "IT",
};

// Right on one country, wrong on two neighbours (Atlas right), right again with Atlas sitting out.
const CALLS: SameDayCall[] = [
  { ids: ["a", "b"], countries: ["FR", "FR"], call: true, atlas: ["FR", "FR"] },
  { ids: ["c", "d"], countries: ["ES", "PT"], call: true, atlas: ["ES", "PT"] },
  { ids: ["e", "f"], countries: ["IT", "IT"], call: true, atlas: ["IT", null] },
];

describe("dailySamePairs", () => {
  it("deals the same eight pairs to everyone on a day, and others the next", () => {
    const a = dailySamePairs(bundledSameCountries, "2026-12-05");
    expect(a).toHaveLength(SAME_PAIRS);
    const ids = a.flatMap((p) => p.ids);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of a) {
      const [x, y] = p.ids.map((id) => bundledSameCountries[id]);
      expect(x === y).toBe(p.same);
    }
    expect(a.filter((p) => p.same)).toHaveLength(SAME_PAIRS / 2);
    expect(dailySamePairs(bundledSameCountries, "2026-12-05")).toEqual(a);
    expect(dailySamePairs(bundledSameCountries, "2026-12-06")).not.toEqual(a);
  });
});

describe("a kept day", () => {
  it("is kept after every call and read back as written", () => {
    rememberSameDay("2026-12-05", CALLS.slice(0, 1));
    expect(loadSameDay("2026-12-05")).toEqual({ calls: CALLS.slice(0, 1) });
    rememberSameDay("2026-12-05", CALLS);
    expect(loadSameDay("2026-12-05")).toEqual({ calls: CALLS });
    expect(loadSameDay("2026-12-06")).toBeNull();
    expect(Object.keys(loadSameDays())).toEqual(["2026-12-05"]);
  });

  it("judges every call again, never trusting a stored verdict", () => {
    const results = sameDayResults(CALLS);
    expect(results.map((r) => r.correct)).toEqual([true, false, true]);
    expect(results.map((r) => r.atlasCorrect)).toEqual([true, true, null]);
    // A forged "correct" rides along but is dropped on reading.
    const forged = { calls: CALLS.map((c) => ({ ...c, correct: true })) };
    expect(sameDayResults(parseSameDay(forged)!.calls).map((r) => r.correct)).toEqual([
      true,
      false,
      true,
    ]);
  });

  it("refuses anything not in the shape it writes", () => {
    const bad = (patch: Partial<Record<keyof SameDayCall, unknown>>) => ({
      calls: [{ ...CALLS[0], ...patch }],
    });
    for (const value of [
      null,
      "x",
      { calls: "x" },
      { calls: Array(SAME_PAIRS + 1).fill(CALLS[0]) },
      bad({ ids: ["a"] }),
      bad({ ids: ["a", "a"] }),
      bad({ ids: ["a", ""] }),
      bad({ countries: ["FR", "France"] }),
      bad({ countries: ["fr", "FR"] }),
      bad({ call: "same" }),
      bad({ atlas: ["FR"] }),
      bad({ atlas: ["FR", 3] }),
      // A photo twice in one day.
      { calls: [CALLS[0], { ...CALLS[1], ids: ["b", "c"] }] },
    ]) {
      expect(parseSameDay(value)).toBeNull();
    }
    localStorage.setItem(SAME_DAILY_KEY, JSON.stringify({ "2026-12-05": bad({ call: 1 }) }));
    expect(loadSameDay("2026-12-05")).toBeNull();
    localStorage.setItem(SAME_DAILY_KEY, "{not json");
    expect(loadSameDays()).toEqual({});
  });

  it("counts as done only with every pair called", () => {
    expect(sameDayDone(null)).toBe(false);
    expect(sameDayDone({ calls: CALLS })).toBe(false);
    const eight = Array.from({ length: SAME_PAIRS }, (_, i) => ({
      ...CALLS[0],
      ids: [`x${i}`, `y${i}`] as const,
    }));
    expect(sameDayDone({ calls: eight })).toBe(true);
  });
});

describe("sameResume", () => {
  const PAIRS = [
    { ids: ["a", "b"] as const, same: true },
    { ids: ["c", "d"] as const, same: false },
    { ids: ["e", "f"] as const, same: true },
  ];

  it("picks a day up while its calls are the day's pairs, in order, taken where the catalog says", () => {
    expect(sameResume(PAIRS, undefined, COUNTRIES)).toEqual([]);
    expect(sameResume(PAIRS, CALLS.slice(0, 2), COUNTRIES)).toEqual(CALLS.slice(0, 2));
    expect(sameResume(PAIRS, CALLS, COUNTRIES)).toEqual(CALLS);
  });

  it("starts afresh on another day's pairs, a longer game or a country the catalog disagrees with", () => {
    expect(sameResume(PAIRS, [CALLS[1]], COUNTRIES)).toEqual([]);
    expect(sameResume(PAIRS.slice(0, 2), CALLS, COUNTRIES)).toEqual([]);
    // Claims photo d was taken in Spain, to turn a wrong call right.
    const forged = { ...CALLS[1], countries: ["ES", "ES"] as const };
    expect(sameResume(PAIRS, [CALLS[0], forged], COUNTRIES)).toEqual([]);
  });
});

describe("the share", () => {
  it("is counts and squares for you and for Atlas, naming no place", () => {
    expect([true, false, null].map(sameSquare)).toEqual(["🟩", "🟥", "⬜"]);
    const text = sameDailyShare(
      "2026-12-05",
      sameDayResults(CALLS),
      "https://example.org/whereabout/same-country/daily?x=1",
    );
    expect(text).toBe(
      [
        "Whereabout · Same country? · 2026-12-05",
        "🛂 2 of 3",
        "🟩🟥🟩",
        "🟩🟩⬜",
        "Atlas: 2 of 2 (sat out 1)",
        "https://example.org/whereabout/same-country/daily",
      ].join("\n"),
    );
    for (const country of ["FR", "ES", "PT", "IT", "France", "Spain"]) {
      expect(text).not.toContain(country);
    }
  });

  it("leaves Atlas's lines out when it sat every pair out", () => {
    const silent = CALLS.map((c) => ({ ...c, atlas: [null, null] as const }));
    const text = sameDailyShare("2026-12-05", sameDayResults(silent), "https://e.org/x");
    expect(text).not.toContain("Atlas");
    expect(text.split("\n")).toHaveLength(4);
  });
});
