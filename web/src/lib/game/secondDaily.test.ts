import { beforeEach, describe, expect, it } from "vitest";

import { scoreDistance } from "@/lib/geo";

import { bundledSecondIds } from "./bundled";
import {
  SECOND_DAILY_KEY,
  dailySecondOrder,
  loadSecondDay,
  loadSecondDays,
  parseSecondDay,
  rememberSecondDay,
  secondDailyShare,
  secondDayDone,
  secondResume,
  secondSquare,
} from "./secondDaily";
import type { SecondRound } from "./secondOpinion";

beforeEach(() => localStorage.clear());

const ATLAS = { lng: 2.35, lat: 48.86 };
const MINE = { lng: 4.84, lat: 45.76 };

function round(id: string, kept: boolean, km: number, atlasKm: number): SecondRound {
  return {
    id,
    at: kept ? ATLAS : MINE,
    atlas: ATLAS,
    kept,
    km,
    score: scoreDistance(km),
    atlasKm,
    atlasScore: scoreDistance(atlasKm),
  };
}

// Kept, moved nearer, moved further, moved but level, kept.
const GAME: SecondRound[] = [
  round("a", true, 300, 300),
  round("b", false, 50, 900),
  round("c", false, 2000, 400),
  round("d", false, 700.4, 700),
  round("e", true, 0, 0),
];

describe("dailySecondOrder", () => {
  it("deals the same five photos Atlas pinned to everyone on a day, and others the next", () => {
    const a = dailySecondOrder(bundledSecondIds, "2026-12-04");
    expect(a).toHaveLength(5);
    expect(new Set(a).size).toBe(5);
    for (const id of a) expect(bundledSecondIds).toContain(id);
    expect(dailySecondOrder(bundledSecondIds, "2026-12-04")).toEqual(a);
    expect(dailySecondOrder(bundledSecondIds, "2026-12-05")).not.toEqual(a);
  });
});

describe("a kept day", () => {
  it("is kept after every photo and read back as written", () => {
    rememberSecondDay("2026-12-04", GAME.slice(0, 2));
    expect(loadSecondDay("2026-12-04")).toEqual({ results: GAME.slice(0, 2) });
    expect(secondDayDone(loadSecondDay("2026-12-04"))).toBe(false);
    rememberSecondDay("2026-12-04", GAME);
    expect(secondDayDone(loadSecondDay("2026-12-04"))).toBe(true);
    expect(loadSecondDay("2026-12-05")).toBeNull();
  });

  it("works every score out again from the distances", () => {
    const forged = { results: [{ ...GAME[2], score: 5000, atlasScore: 0 }] };
    localStorage.setItem(SECOND_DAILY_KEY, JSON.stringify({ "2026-12-04": forged }));
    expect(loadSecondDay("2026-12-04")?.results).toEqual([GAME[2]]);
  });

  it("skips anything not in the shape it writes", () => {
    const bad: unknown[] = [
      null,
      { results: "x" },
      { results: [...GAME, round("f", true, 1, 1)] },
      { results: [GAME[0], GAME[0]] },
      { results: [{ ...GAME[0], id: "" }] },
      { results: [{ ...GAME[1], kept: "no" }] },
      { results: [{ ...GAME[1], km: -1 }] },
      { results: [{ ...GAME[1], atlasKm: 30_000 }] },
      { results: [{ ...GAME[1], at: null }] },
      { results: [{ ...GAME[1], atlas: { lng: 0, lat: 95 } }] },
      // A kept pin must be Atlas's own, at Atlas's distance.
      { results: [{ ...GAME[0], at: MINE }] },
      { results: [{ ...GAME[0], km: 10 }] },
    ];
    for (const value of bad) expect(parseSecondDay(value)).toBeNull();
    localStorage.setItem(
      SECOND_DAILY_KEY,
      JSON.stringify({ "2026-12-04": bad[3], "2026-12-05": { results: GAME } }),
    );
    expect(Object.keys(loadSecondDays())).toEqual(["2026-12-05"]);
  });
});

describe("secondResume", () => {
  it("picks up the kept photos only while they are the day's, in order", () => {
    const order = ["a", "b", "c", "d", "e"];
    expect(secondResume(order, GAME.slice(0, 2))).toEqual(GAME.slice(0, 2));
    expect(secondResume(order, undefined)).toEqual([]);
    expect(secondResume(order, [GAME[1]!])).toEqual([]);
    expect(secondResume(order.slice(0, 1), GAME.slice(0, 2))).toEqual([]);
  });
});

describe("the share", () => {
  it("colours a photo by what you did with Atlas's pin, and names no place", () => {
    expect(GAME.map(secondSquare).join("")).toBe("🟦🟩🟥🟨🟦");
    const text = secondDailyShare("2026-12-04", GAME, "https://x.test/second-opinion/daily?x=1");
    const sum = (kms: number[]) =>
      kms.reduce((t, km) => t + scoreDistance(km), 0).toLocaleString("en-US");
    expect(text).toBe(
      [
        "Whereabout · Second opinion · 2026-12-04",
        `🤝 ${sum([300, 50, 2000, 700.4, 0])} of 25,000 · Atlas ${sum([300, 900, 400, 700, 0])}`,
        "Moved 3 of 5, 1 nearer",
        "🟦🟩🟥🟨🟦",
        "https://x.test/second-opinion/daily",
      ].join("\n"),
    );
  });
});
