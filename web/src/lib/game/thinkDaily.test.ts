import { beforeEach, describe, expect, it } from "vitest";

import { scoreDistance } from "@/lib/geo";

import { bundledThinkIds } from "./bundled";
import { thinkRound } from "./thinkAtlas";
import {
  THINK_DAILY_KEY,
  dailyThinkOrder,
  loadThinkDay,
  loadThinkDays,
  parseThinkDay,
  rememberThinkDay,
  thinkDailyShare,
  thinkDayDone,
  thinkSquare,
} from "./thinkDaily";

const ATLAS = { lng: 0, lat: 0 };
const TRUTH = { lng: 0, lat: 8.993 };
/** A round whose pin lands `lat` degrees north of Atlas's pin on the meridian. */
const round = (id: string, lat: number) => thinkRound(id, { lng: 0, lat }, ATLAS, TRUTH);

beforeEach(() => localStorage.clear());

describe("dailyThinkOrder", () => {
  it("deals the same five photos to everyone on a day, and others the next", () => {
    const a = dailyThinkOrder(bundledThinkIds, "2026-12-01");
    expect(a).toHaveLength(5);
    expect(new Set(a).size).toBe(5);
    for (const id of a) expect(bundledThinkIds).toContain(id);
    expect(dailyThinkOrder([...bundledThinkIds], "2026-12-01")).toEqual(a);
    expect(dailyThinkOrder(bundledThinkIds, "2026-12-02")).not.toEqual(a);
  });
});

describe("the kept day", () => {
  it("keeps every pin and reads it back with its points worked out again", () => {
    const results = [round("a", 0), round("b", 3)];
    rememberThinkDay("2026-12-01", results);
    const kept = loadThinkDay("2026-12-01")!;
    expect(kept.results.map((r) => r.id)).toEqual(["a", "b"]);
    expect(kept.results[0]!.score).toBe(5000);
    expect(kept.results[1]!.score).toBe(results[1]!.score);
    expect(kept.results[1]!.answerScore).toBe(results[1]!.answerScore);
    expect(thinkDayDone(kept)).toBe(false);
    expect(loadThinkDay("2026-12-02")).toBeNull();
  });

  it("never takes points from storage: they follow from the distances", () => {
    const forged = { ...round("a", 3), score: 5000, answerScore: 0 };
    localStorage.setItem(THINK_DAILY_KEY, JSON.stringify({ "2026-12-01": { results: [forged] } }));
    const [r] = loadThinkDay("2026-12-01")!.results;
    expect(r!.score).toBe(scoreDistance(forged.km));
    expect(r!.answerScore).toBe(scoreDistance(forged.missKm));
  });

  it("is done once all five are pinned", () => {
    rememberThinkDay(
      "2026-12-01",
      ["a", "b", "c", "d", "e"].map((id) => round(id, 1)),
    );
    expect(thinkDayDone(loadThinkDay("2026-12-01"))).toBe(true);
    expect(thinkDayDone(null)).toBe(false);
  });

  it("drops a day that can't be one", () => {
    const ok = { id: "a", at: { lng: 0, lat: 1 }, atlas: ATLAS, km: 100, missKm: 1000 };
    expect(parseThinkDay({ results: [ok] })).not.toBeNull();
    for (const junk of [
      null,
      "day",
      { results: "x" },
      { results: Array(6).fill(ok) },
      { results: [ok, ok] },
      { results: [{ ...ok, id: "" }] },
      { results: [{ ...ok, km: -1 }] },
      { results: [{ ...ok, missKm: 30000 }] },
      { results: [{ ...ok, at: { lng: 0, lat: 91 } }] },
      { results: [{ ...ok, atlas: null }] },
    ]) {
      expect(parseThinkDay(junk)).toBeNull();
    }
    localStorage.setItem(
      THINK_DAILY_KEY,
      JSON.stringify({ "2026-12-01": { results: [ok] }, "2026-12-02": { results: "x" } }),
    );
    expect(Object.keys(loadThinkDays())).toEqual(["2026-12-01"]);
  });
});

describe("the share", () => {
  it("squares each photo by its points", () => {
    expect(thinkSquare({ ...round("a", 0), score: 4000 })).toBe("🟩");
    expect(thinkSquare({ ...round("a", 0), score: 3999 })).toBe("🟨");
    expect(thinkSquare({ ...round("a", 0), score: 2500 })).toBe("🟨");
    expect(thinkSquare({ ...round("a", 0), score: 1000 })).toBe("🟧");
    expect(thinkSquare({ ...round("a", 0), score: 999 })).toBe("🟥");
  });

  it("is points and squares, never a place", () => {
    const results = [round("a", 0), round("b", 0), round("c", 0), round("d", 0), round("e", 30)];
    const answer = results[0]!.answerScore * 5;
    const total = 20000 + results[4]!.score;
    const text = thinkDailyShare(
      "2026-12-01",
      results,
      "https://x.test/think-like-atlas/daily?a=1",
    );
    expect(text).toBe(
      [
        "Whereabout · Think like Atlas · 2026-12-01",
        `🧠 ${total.toLocaleString("en-US")} of 25,000 · read Atlas on 4 of 5`,
        "🟩🟩🟩🟩🟥",
        `Right answer: ${answer.toLocaleString("en-US")}`,
        "https://x.test/think-like-atlas/daily",
      ].join("\n"),
    );
  });
});
