import { beforeEach, describe, expect, it } from "vitest";

import { scoreDistance } from "@/lib/geo";

import { bundledLuckIds } from "./bundled";
import {
  LUCK_DAILY_KEY,
  dailyLuckOrder,
  loadLuckDay,
  loadLuckDays,
  luckDailyShare,
  luckDayDone,
  luckResume,
  luckSquare,
  parseLuckDay,
  rememberLuckDay,
} from "./luckDaily";
import type { AtlasLuck, LuckResult } from "./pushLuck";

beforeEach(() => localStorage.clear());

const PIN = { lng: 2.35, lat: 48.86 };
const ATLAS: AtlasLuck = {
  continent: "Europe",
  country: "FR",
  at: PIN,
  went: 3,
  right: true,
  km: 100,
};

const GAME: LuckResult[] = [
  {
    id: "a",
    play: { went: 3, right: true, km: 50 },
    points: 3000 + scoreDistance(50),
    at: PIN,
    atlas: ATLAS,
  },
  { id: "b", play: { went: 2, right: true, km: null }, points: 3000, at: null, atlas: null },
  { id: "c", play: { went: 1, right: true, km: null }, points: 1000, at: null, atlas: null },
  { id: "d", play: { went: 2, right: false, km: null }, points: 0, at: null, atlas: null },
  { id: "e", play: { went: 3, right: false, km: 1500 }, points: 0, at: PIN, atlas: null },
];

describe("dailyLuckOrder", () => {
  it("deals the same five photos to everyone on a day, and others the next", () => {
    const a = dailyLuckOrder(bundledLuckIds, "2026-12-03");
    expect(a).toHaveLength(5);
    expect(new Set(a).size).toBe(5);
    expect(dailyLuckOrder(bundledLuckIds, "2026-12-03")).toEqual(a);
    expect(dailyLuckOrder(bundledLuckIds, "2026-12-04")).not.toEqual(a);
  });
});

describe("a kept day", () => {
  it("is kept after every photo and read back as written", () => {
    rememberLuckDay("2026-12-03", GAME.slice(0, 2));
    expect(loadLuckDay("2026-12-03")).toEqual({ results: GAME.slice(0, 2) });
    expect(luckDayDone(loadLuckDay("2026-12-03"))).toBe(false);
    rememberLuckDay("2026-12-03", GAME);
    expect(luckDayDone(loadLuckDay("2026-12-03"))).toBe(true);
    expect(loadLuckDay("2026-12-04")).toBeNull();
  });

  it("works every point out again, and a pin's rightness from its distance", () => {
    const forged = {
      results: [
        { ...GAME[4], points: 8000, play: { went: 3, right: true, km: 1500 } },
        { ...GAME[3], points: 3000 },
      ],
    };
    localStorage.setItem(LUCK_DAILY_KEY, JSON.stringify({ "2026-12-03": forged }));
    expect(loadLuckDay("2026-12-03")?.results).toEqual([GAME[4], GAME[3]]);
  });

  it("skips anything not in the shape it writes", () => {
    const bad: unknown[] = [
      null,
      { results: "x" },
      { results: [...GAME, { ...GAME[1], id: "f" }] },
      { results: [GAME[0], GAME[0]] },
      { results: [{ ...GAME[0], id: "" }] },
      { results: [{ ...GAME[1], play: { went: 4, right: true, km: null } }] },
      { results: [{ ...GAME[1], play: { went: 2, right: true, km: 5 } }] },
      { results: [{ ...GAME[1], play: { went: 2, right: "yes", km: null } }] },
      { results: [{ ...GAME[0], play: { went: 3, right: true, km: -1 } }] },
      { results: [{ ...GAME[0], at: null }] },
      { results: [{ ...GAME[1], at: PIN }] },
      { results: [{ ...GAME[0], atlas: { ...ATLAS, continent: "Atlantis" } }] },
      { results: [{ ...GAME[0], atlas: { ...ATLAS, country: null } }] },
      { results: [{ ...GAME[0], atlas: { ...ATLAS, at: null } }] },
      { results: [{ ...GAME[0], atlas: undefined }] },
    ];
    for (const value of bad) expect(parseLuckDay(value)).toBeNull();
    localStorage.setItem(
      LUCK_DAILY_KEY,
      JSON.stringify({ "2026-12-03": bad[3], "2026-12-04": { results: GAME } }),
    );
    expect(Object.keys(loadLuckDays())).toEqual(["2026-12-04"]);
  });
});

describe("luckResume", () => {
  it("picks up the kept photos only while they are the day's, in order", () => {
    const order = ["a", "b", "c", "d", "e"];
    expect(luckResume(order, GAME.slice(0, 2))).toEqual(GAME.slice(0, 2));
    expect(luckResume(order, undefined)).toEqual([]);
    expect(luckResume(order, [GAME[1]!])).toEqual([]);
    expect(luckResume(order.slice(0, 1), GAME.slice(0, 2))).toEqual([]);
  });
});

describe("the share", () => {
  it("colours a photo by how far it went, and names no place", () => {
    expect(GAME.map(luckSquare).join("")).toBe("🟩🟨🟧🟥🟥");
    const text = luckDailyShare("2026-12-03", GAME, "https://x.test/push-your-luck/daily?x=1");
    const you = (3000 + scoreDistance(50) + 4000).toLocaleString("en-US");
    const atlas = (3000 + scoreDistance(100)).toLocaleString("en-US");
    expect(text).toBe(
      [
        "Whereabout · Push your luck · 2026-12-03",
        `🎰 ${you} of 40,000 · Atlas ${atlas}`,
        "All the way on 1 of 5",
        "🟩🟨🟧🟥🟥",
        "https://x.test/push-your-luck/daily",
      ].join("\n"),
    );
  });
});
