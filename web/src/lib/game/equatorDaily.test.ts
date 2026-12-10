import { beforeEach, describe, expect, it } from "vitest";

import { bundledEquator } from "./bundled";
import { BEST_EQUATOR_KEY, dealEquator, type EquatorMap } from "./equator";
import {
  EQUATOR_DAILY_KEY,
  dailyEquatorOrder,
  equatorCall,
  equatorDailyShare,
  equatorDayDone,
  equatorDayResults,
  equatorDaySeed,
  equatorResume,
  latSquare,
  loadEquatorDay,
  loadEquatorDays,
  parseEquatorDay,
  rememberEquatorDay,
  type EquatorDayCall,
} from "./equatorDaily";

/** Two photos a band, Atlas's pin in the tropics for each but the high ones and none for h2. */
const MAP: EquatorMap = {
  t1: { lat: 5, atlasLat: 3 },
  t2: { lat: -10, atlasLat: 1 },
  s1: { lat: 28, atlasLat: 4 },
  s2: { lat: -30, atlasLat: -6 },
  m1: { lat: 45, atlasLat: 5 },
  m2: { lat: -40, atlasLat: 2 },
  h1: { lat: 62, atlasLat: 70 },
  h2: { lat: 68, atlasLat: null },
};

const call = (id: string, picked: EquatorDayCall["picked"]): EquatorDayCall =>
  equatorCall(id, picked, MAP[id]);

beforeEach(() => localStorage.clear());

describe("dailyEquatorOrder", () => {
  it("deals the same six photos to everyone on a day, and others on other days", () => {
    const day = dailyEquatorOrder(bundledEquator, "2026-12-11");
    expect(day).toHaveLength(6);
    expect(dailyEquatorOrder(bundledEquator, "2026-12-11")).toEqual(day);
    expect(dailyEquatorOrder(bundledEquator, "2026-12-12")).not.toEqual(day);
    expect(day).toEqual(dealEquator(bundledEquator, equatorDaySeed("2026-12-11")));
  });

  it("keeps its seed apart from the other daily games'", () => {
    expect(equatorDaySeed("2026-12-11")).not.toBe(equatorDaySeed("2026-12-12"));
  });
});

describe("a kept day", () => {
  it("judges its calls again from their own latitudes, never from storage", () => {
    const results = equatorDayResults([call("t1", "tropics"), call("h1", "mid")]);
    expect(results.map((r) => [r.correct, r.atlas])).toEqual([
      [true, "tropics"],
      [false, "high"],
    ]);
  });

  it("round-trips through storage and is done after six calls", () => {
    const calls = ["t1", "t2", "s1", "s2", "m1", "h2"].map((id) => call(id, "tropics"));
    rememberEquatorDay("2026-12-11", calls.slice(0, 2));
    expect(equatorDayDone(loadEquatorDay("2026-12-11"))).toBe(false);
    rememberEquatorDay("2026-12-11", calls);
    expect(loadEquatorDay("2026-12-11")).toEqual({ calls });
    expect(equatorDayDone(loadEquatorDay("2026-12-11"))).toBe(true);
    expect(loadEquatorDay("2026-12-12")).toBeNull();
    // The free game's best is never touched.
    expect(localStorage.getItem(BEST_EQUATOR_KEY)).toBeNull();
  });

  it("reads back only the shape it writes", () => {
    const good = { calls: [call("t1", "tropics")] };
    expect(parseEquatorDay(good)).toEqual(good);
    for (const bad of [
      null,
      { calls: "x" },
      { calls: [{ ...call("t1", "tropics"), picked: "arctic" }] },
      { calls: [{ ...call("t1", "tropics"), lat: 91 }] },
      { calls: [{ ...call("t1", "tropics"), atlasLat: "3" }] },
      { calls: [{ ...call("t1", "tropics"), id: "" }] },
      { calls: [call("t1", "tropics"), call("t1", "high")] },
      { calls: Array.from({ length: 7 }, (_, i) => ({ ...call("t1", "tropics"), id: `p${i}` })) },
    ]) {
      expect(parseEquatorDay(bad)).toBeNull();
    }
    localStorage.setItem(
      EQUATOR_DAILY_KEY,
      JSON.stringify({ "2026-12-11": good, "2026-12-12": { calls: 3 } }),
    );
    expect(loadEquatorDays()).toEqual({ "2026-12-11": good });
  });

  it("resumes only the day's photos, in order, with the page's own latitudes", () => {
    const order = ["t1", "s1", "m1", "h1", "t2", "s2"];
    const kept = [call("t1", "tropics"), call("s1", "mid")];
    expect(equatorResume(order, kept, MAP)).toEqual(kept);
    expect(equatorResume(order, undefined, MAP)).toEqual([]);
    expect(equatorResume(order, [call("s1", "mid")], MAP)).toEqual([]);
    expect(equatorResume(order, [{ ...call("t1", "tropics"), lat: 6 }], MAP)).toEqual([]);
    expect(equatorResume(order, [{ ...call("t1", "tropics"), atlasLat: null }], MAP)).toEqual([]);
    expect(equatorResume(["t1"], kept, MAP)).toEqual([]);
  });
});

describe("the share", () => {
  it("squares each call by how many bands off it was", () => {
    expect(latSquare("mid", "mid")).toBe("🟩");
    expect(latSquare("subtropics", "mid")).toBe("🟨");
    expect(latSquare("tropics", "high")).toBe("🟥");
    expect(latSquare(null, "high")).toBe("⬜");
  });

  it("is counts and squares only, with Atlas's row under yours", () => {
    const results = equatorDayResults([
      call("t1", "tropics"),
      call("s1", "subtropics"),
      call("m1", "subtropics"),
      call("h1", "tropics"),
      call("t2", "tropics"),
      call("h2", "high"),
    ]);
    const text = equatorDailyShare("2026-12-11", results, "https://x.test/equator/daily?y=1");
    expect(text).toBe(
      [
        "Whereabout · How far from the equator? · 2026-12-11",
        "☀️ 4 of 6",
        "🟩🟩🟨🟥🟩🟩",
        "🟩🟨🟥🟩🟩⬜",
        "Atlas: 3 of 5 (no pin on 1)",
        "https://x.test/equator/daily",
      ].join("\n"),
    );
    for (const id of Object.keys(MAP)) expect(text).not.toContain(id);
    expect(text).not.toMatch(/°|Tropics|latitude/i);
  });
});
