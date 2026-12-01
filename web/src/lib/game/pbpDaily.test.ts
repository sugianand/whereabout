import { beforeEach, describe, expect, it } from "vitest";

import { bundledPbpCountries } from "./bundled";
import { dealPbp, type PbpResult } from "./photoByPhoto";
import {
  PBP_DAILY_KEY,
  dailyPbpRounds,
  dailyPbpSeed,
  loadPbpDay,
  loadPbpDays,
  parsePbpDay,
  pbpDailyShare,
  pbpDayDone,
  pbpResume,
  pbpSquare,
  rememberPbpDay,
} from "./pbpDaily";

beforeEach(() => localStorage.clear());

/** A country named `picked` after `shown` photos, with Atlas right after two. */
function named(country: string, picked: string, shown: number): PbpResult {
  const points = picked === country ? 5 - shown : 0;
  return {
    country,
    picked,
    shown,
    points,
    atlas: { picked: country, shown: 2, p: 0.75, correct: true, points: 3 },
  };
}

const GAME = [
  named("FR", "FR", 1),
  named("DE", "DE", 2),
  named("IT", "IT", 3),
  named("ES", "ES", 4),
  named("PT", "ES", 1),
];

describe("dailyPbpRounds", () => {
  it("deals the same countries and photos to everyone on a day, and others the next", () => {
    const a = dailyPbpRounds(bundledPbpCountries, "2026-12-02");
    expect(a).toHaveLength(5);
    expect(new Set(a.map((r) => r.country)).size).toBe(5);
    for (const r of a) expect(r.ids).toHaveLength(4);
    expect(dailyPbpRounds(bundledPbpCountries, "2026-12-02")).toEqual(a);
    expect(a).toEqual(dealPbp(bundledPbpCountries, dailyPbpSeed("2026-12-02")));
    expect(dailyPbpRounds(bundledPbpCountries, "2026-12-03")).not.toEqual(a);
  });
});

describe("a kept day", () => {
  it("is kept after every country and read back as written", () => {
    rememberPbpDay("2026-12-02", GAME.slice(0, 2));
    expect(loadPbpDay("2026-12-02")).toEqual({ results: GAME.slice(0, 2) });
    expect(pbpDayDone(loadPbpDay("2026-12-02"))).toBe(false);
    rememberPbpDay("2026-12-02", GAME);
    expect(pbpDayDone(loadPbpDay("2026-12-02"))).toBe(true);
    expect(loadPbpDay("2026-12-03")).toBeNull();
    expect(pbpDayDone(null)).toBe(false);
  });

  it("works every point out again, so storage can't claim points", () => {
    const forged = {
      results: [{ ...GAME[4], points: 4, atlas: { ...GAME[4]!.atlas, points: 0, correct: false } }],
    };
    localStorage.setItem(PBP_DAILY_KEY, JSON.stringify({ "2026-12-02": forged }));
    expect(loadPbpDay("2026-12-02")?.results).toEqual([GAME[4]]);
  });

  it("keeps a country Atlas sat out", () => {
    const sat = { ...GAME[0]!, atlas: null };
    expect(parsePbpDay({ results: [sat] })).toEqual({ results: [sat] });
  });

  it("skips anything not in the shape it writes", () => {
    const bad: unknown[] = [
      null,
      [],
      { results: "x" },
      { results: [...GAME, named("GB", "GB", 1)] },
      { results: [GAME[0], GAME[0]] },
      { results: [{ ...GAME[0], shown: 0 }] },
      { results: [{ ...GAME[0], shown: 5 }] },
      { results: [{ ...GAME[0], shown: 1.5 }] },
      { results: [{ ...GAME[0], country: "France" }] },
      { results: [{ ...GAME[0], picked: "" }] },
      { results: [{ ...GAME[0], atlas: undefined }] },
      { results: [{ ...GAME[0], atlas: { ...GAME[0]!.atlas, p: 0 } }] },
      { results: [{ ...GAME[0], atlas: { ...GAME[0]!.atlas, p: 1.2 } }] },
      { results: [{ ...GAME[0], atlas: { ...GAME[0]!.atlas, shown: 9 } }] },
    ];
    for (const value of bad) expect(parsePbpDay(value)).toBeNull();
    localStorage.setItem(
      PBP_DAILY_KEY,
      JSON.stringify({ "2026-12-02": bad[4], "2026-12-03": { results: GAME } }),
    );
    expect(Object.keys(loadPbpDays())).toEqual(["2026-12-03"]);
  });
});

describe("pbpResume", () => {
  const rounds = GAME.map((r) => ({ country: r.country, ids: ["a", "b", "c", "d"] }));

  it("picks up the kept countries only while they are the day's, in order", () => {
    expect(pbpResume(rounds, GAME.slice(0, 3))).toEqual(GAME.slice(0, 3));
    expect(pbpResume(rounds, undefined)).toEqual([]);
    expect(pbpResume(rounds, [GAME[1]!])).toEqual([]);
    expect(pbpResume(rounds.slice(0, 2), GAME.slice(0, 3))).toEqual([]);
  });
});

describe("the share", () => {
  it("colours a country by its points", () => {
    expect(GAME.map(pbpSquare).join("")).toBe("🟩🟨🟧🟧🟥");
  });

  it("is the points beside Atlas's, the countries named and the photos it took, and squares", () => {
    const text = pbpDailyShare("2026-12-02", GAME, "https://x.test/photo-by-photo/daily?x=1#y");
    expect(text).toBe(
      [
        "Whereabout · Photo by photo · 2026-12-02",
        "📷 10 of 20 · Atlas 15",
        "4 of 5 named from 11 photos",
        "🟩🟨🟧🟧🟥",
        "https://x.test/photo-by-photo/daily",
      ].join("\n"),
    );
    for (const c of ["FR", "DE", "IT", "ES", "PT", "France", "Spain"]) {
      expect(text).not.toContain(c);
    }
    expect(pbpDailyShare("2026-12-02", [GAME[0]!], "https://x.test/")).toContain(
      "1 of 1 named from 1 photo\n",
    );
  });
});
