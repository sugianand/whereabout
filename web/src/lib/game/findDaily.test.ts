import { beforeEach, describe, expect, it } from "vitest";

import { continentOf } from "@/lib/continents";

import { bundledSameCountries } from "./bundled";
import { FIND_CHOICES, FIND_ROUNDS, type FindRound } from "./findCountry";
import {
  FIND_DAILY_KEY,
  dailyFindRounds,
  findDailyShare,
  findDayDone,
  findDayResults,
  findResume,
  findSquare,
  loadFindDay,
  loadFindDays,
  parseFindDay,
  rememberFindDay,
  type FindDayTap,
} from "./findDaily";

beforeEach(() => localStorage.clear());

const COUNTRIES: Record<string, string> = {
  a1: "FR",
  a2: "ES",
  a3: "PT",
  a4: "IT",
  b1: "DE",
  b2: "NL",
  b3: "BE",
  b4: "AT",
  c1: "JP",
  c2: "KR",
  c3: "CN",
  c4: "TH",
};

// Found France (Atlas found it too), missed Austria (Atlas tapped the Dutch photo), found Japan
// with Atlas sitting out: it gave Japan no weight on any of the four.
const TAPS: FindDayTap[] = [
  {
    country: "FR",
    ids: ["a1", "a2", "a3", "a4"],
    countries: ["FR", "ES", "PT", "IT"],
    pick: 0,
    atlas: [0.6, 0.1, 0, 0],
  },
  {
    country: "AT",
    ids: ["b1", "b2", "b3", "b4"],
    countries: ["DE", "NL", "BE", "AT"],
    pick: 0,
    atlas: [0, 0.3, 0, 0.2],
  },
  {
    country: "JP",
    ids: ["c1", "c2", "c3", "c4"],
    countries: ["JP", "KR", "CN", "TH"],
    pick: 0,
    atlas: [0, 0, 0, 0],
  },
];

const ROUNDS: FindRound[] = TAPS.map((t) => ({ country: t.country, ids: t.ids }));

describe("dailyFindRounds", () => {
  it("deals the same eight rounds to everyone on a day, and others the next", () => {
    const a = dailyFindRounds(bundledSameCountries, "2026-12-06");
    expect(a).toHaveLength(FIND_ROUNDS);
    const ids = a.flatMap((r) => r.ids);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of a) {
      expect(r.ids).toHaveLength(FIND_CHOICES);
      const where = r.ids.map((id) => bundledSameCountries[id].toUpperCase());
      expect(where.filter((c) => c === r.country)).toHaveLength(1);
      expect(new Set(where.map(continentOf))).toEqual(new Set([continentOf(r.country)]));
    }
    expect(dailyFindRounds(bundledSameCountries, "2026-12-06")).toEqual(a);
    expect(dailyFindRounds(bundledSameCountries, "2026-12-07")).not.toEqual(a);
  });
});

describe("a kept day", () => {
  it("is kept after every tap and read back as written", () => {
    rememberFindDay("2026-12-06", TAPS.slice(0, 1));
    expect(loadFindDay("2026-12-06")).toEqual({ taps: TAPS.slice(0, 1) });
    rememberFindDay("2026-12-06", TAPS);
    expect(loadFindDay("2026-12-06")).toEqual({ taps: TAPS });
    expect(loadFindDay("2026-12-07")).toBeNull();
    expect(Object.keys(loadFindDays())).toEqual(["2026-12-06"]);
  });

  it("judges every tap again, never trusting a stored verdict", () => {
    const results = findDayResults(TAPS);
    expect(results.map((r) => r.correct)).toEqual([true, false, true]);
    expect(results.map((r) => r.atlasCorrect)).toEqual([true, false, null]);
    expect(results[1]).toMatchObject({ answer: 3, pick: 0, atlas: { index: 1, p: 0.3 } });
    // A forged "correct" rides along but is dropped on reading.
    const forged = { taps: TAPS.map((t) => ({ ...t, correct: true })) };
    expect(findDayResults(parseFindDay(forged)!.taps).map((r) => r.correct)).toEqual([
      true,
      false,
      true,
    ]);
  });

  it("refuses anything not in the shape it writes", () => {
    const bad = (patch: Partial<Record<keyof FindDayTap, unknown>>) => ({
      taps: [{ ...TAPS[0], ...patch }],
    });
    for (const value of [
      null,
      "x",
      { taps: "x" },
      { taps: Array(FIND_ROUNDS + 1).fill(TAPS[0]) },
      bad({ country: "France" }),
      bad({ ids: ["a1", "a2", "a3"] }),
      bad({ ids: ["a1", "a1", "a3", "a4"] }),
      bad({ ids: ["a1", "", "a3", "a4"] }),
      bad({ countries: ["FR", "ES", "PT", "it"] }),
      // No photo of the country to find, or two of them.
      bad({ countries: ["DE", "ES", "PT", "IT"] }),
      bad({ countries: ["FR", "FR", "PT", "IT"] }),
      bad({ pick: 4 }),
      bad({ pick: 1.5 }),
      bad({ pick: "1" }),
      bad({ atlas: [0.6, 0.1, 0] }),
      bad({ atlas: [0.6, 0.1, 0, -1] }),
      bad({ atlas: [0.6, 0.1, 0, 2] }),
      bad({ atlas: [0.6, 0.1, 0, "x"] }),
      // A photo twice in one day.
      { taps: [TAPS[0], { ...TAPS[1], ids: ["a1", "b2", "b3", "b4"] }] },
    ]) {
      expect(parseFindDay(value)).toBeNull();
    }
    localStorage.setItem(FIND_DAILY_KEY, JSON.stringify({ "2026-12-06": bad({ pick: -1 }) }));
    expect(loadFindDay("2026-12-06")).toBeNull();
    localStorage.setItem(FIND_DAILY_KEY, "{not json");
    expect(loadFindDays()).toEqual({});
  });

  it("counts as done only with every round tapped", () => {
    expect(findDayDone(null)).toBe(false);
    expect(findDayDone({ taps: TAPS })).toBe(false);
    const eight = Array.from({ length: FIND_ROUNDS }, (_, i) => ({
      ...TAPS[0],
      ids: TAPS[0].ids.map((id) => `${id}-${i}`),
    }));
    expect(findDayDone({ taps: eight })).toBe(true);
  });
});

describe("findResume", () => {
  it("picks a day up while its taps are the day's rounds, in order, taken where the catalog says", () => {
    expect(findResume(ROUNDS, undefined, COUNTRIES)).toEqual([]);
    expect(findResume(ROUNDS, TAPS.slice(0, 2), COUNTRIES)).toEqual(TAPS.slice(0, 2));
    expect(findResume(ROUNDS, TAPS, COUNTRIES)).toEqual(TAPS);
  });

  it("starts afresh on another day's rounds, a longer game or a country the catalog disagrees with", () => {
    expect(findResume(ROUNDS, [TAPS[1]], COUNTRIES)).toEqual([]);
    expect(findResume(ROUNDS.slice(0, 2), TAPS, COUNTRIES)).toEqual([]);
    // The same photos shown in another order.
    const shuffled = { ...TAPS[0], ids: ["a2", "a1", "a3", "a4"] };
    expect(findResume(ROUNDS, [shuffled], COUNTRIES)).toEqual([]);
    // Claims the Austrian photo was taken in Germany, to turn a missed tap into a found one.
    const forged = { ...TAPS[1], countries: ["AT", "NL", "BE", "DE"] };
    expect(findResume(ROUNDS, [TAPS[0], forged], COUNTRIES)).toEqual([]);
  });
});

describe("the share", () => {
  it("is counts and squares for you and for Atlas, naming no place", () => {
    expect([true, false, null].map(findSquare)).toEqual(["🟩", "🟥", "⬜"]);
    const text = findDailyShare(
      "2026-12-06",
      findDayResults(TAPS),
      "https://example.org/whereabout/find-country/daily?x=1",
    );
    expect(text).toBe(
      [
        "Whereabout · Find the country · 2026-12-06",
        "🔎 2 of 3",
        "🟩🟥🟩",
        "🟩🟥⬜",
        "Atlas: 1 of 2 (sat out 1)",
        "https://example.org/whereabout/find-country/daily",
      ].join("\n"),
    );
    for (const country of ["FR", "AT", "JP", "France", "Austria", "Japan"]) {
      expect(text).not.toContain(country);
    }
  });

  it("leaves Atlas's lines out when it sat every round out", () => {
    const silent = TAPS.map((t) => ({ ...t, atlas: [0, 0, 0, 0] }));
    const text = findDailyShare("2026-12-06", findDayResults(silent), "https://e.org/x");
    expect(text).not.toContain("Atlas");
    expect(text.split("\n")).toHaveLength(4);
  });
});
