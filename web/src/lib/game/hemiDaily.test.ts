import { beforeEach, describe, expect, it } from "vitest";

import { bundledHemisphere } from "./bundled";
import { BEST_HEMISPHERE_KEY, dealHemisphere, type HemisphereMap } from "./hemisphere";
import {
  HEMI_DAILY_KEY,
  dailyHemiOrder,
  hemiCall,
  hemiDailyShare,
  hemiDayEnded,
  hemiDayResults,
  hemiDayRun,
  hemiDaySeed,
  hemiResume,
  loadHemiDay,
  loadHemiDays,
  parseHemiDay,
  rememberHemiDay,
  type HemiDayCall,
} from "./hemiDaily";

/** Three photos a side; Atlas pins n3 on the wrong side and never pins s3. */
const MAP: HemisphereMap = {
  n1: { lat: 48.9, atlasLat: 50.1 },
  n2: { lat: 35.7, atlasLat: 34 },
  n3: { lat: 3.2, atlasLat: -2.5 },
  s1: { lat: -33.9, atlasLat: -30 },
  s2: { lat: -22.9, atlasLat: -12 },
  s3: { lat: -41.3, atlasLat: null },
};

const call = (id: string, picked: HemiDayCall["picked"]): HemiDayCall =>
  hemiCall(id, picked, MAP[id]);

beforeEach(() => localStorage.clear());

describe("dailyHemiOrder", () => {
  it("deals the same run to everyone on a day, and another on other days", () => {
    const day = dailyHemiOrder(bundledHemisphere, "2026-12-12");
    expect(day.length).toBeGreaterThan(0);
    expect(dailyHemiOrder(bundledHemisphere, "2026-12-12")).toEqual(day);
    expect(dailyHemiOrder(bundledHemisphere, "2026-12-13")).not.toEqual(day);
    expect(day).toEqual(dealHemisphere(bundledHemisphere, hemiDaySeed("2026-12-12")));
  });

  it("keeps its seed apart from day to day", () => {
    expect(hemiDaySeed("2026-12-12")).not.toBe(hemiDaySeed("2026-12-13"));
  });

  it("deals nothing when a side has no photos", () => {
    expect(dailyHemiOrder({ n1: MAP.n1, n2: MAP.n2 }, "2026-12-12")).toEqual([]);
  });
});

describe("a kept day", () => {
  it("judges its calls again from their own latitudes, never from storage", () => {
    const results = hemiDayResults([call("n3", "north"), call("s3", "north")]);
    expect(results.map((r) => [r.correct, r.atlas])).toEqual([
      [true, "south"],
      [false, null],
    ]);
  });

  it("ends at a miss, after every photo, or not yet", () => {
    const order = ["n1", "s1", "n2"];
    expect(hemiDayEnded([], order)).toBeNull();
    expect(hemiDayEnded([call("n1", "north")], order)).toBeNull();
    expect(hemiDayEnded([call("n1", "north"), call("s1", "north")], order)).toBe("miss");
    expect(
      hemiDayEnded([call("n1", "north"), call("s1", "south"), call("n2", "north")], order),
    ).toBe("cleared");
    // An empty deal never counts as cleared.
    expect(hemiDayEnded([], [])).toBeNull();
  });
});

describe("hemiResume", () => {
  const order = ["n1", "s1", "n2", "s2"];

  it("picks up the kept calls while they are the day's photos in order", () => {
    const kept = [call("n1", "north"), call("s1", "south")];
    expect(hemiResume(order, kept, MAP)).toEqual(kept);
    expect(hemiResume(order, undefined, MAP)).toEqual([]);
  });

  it("keeps a run that ended at its last call", () => {
    const kept = [call("n1", "north"), call("s1", "north")];
    expect(hemiResume(order, kept, MAP)).toEqual(kept);
  });

  it("starts afresh when a miss is followed by more calls", () => {
    expect(hemiResume(order, [call("n1", "south"), call("s1", "south")], MAP)).toEqual([]);
  });

  it("starts afresh when the photos are out of order, not the day's, or too many", () => {
    expect(hemiResume(order, [call("s1", "south")], MAP)).toEqual([]);
    expect(hemiResume(order, [call("s3", "south")], MAP)).toEqual([]);
    expect(hemiResume(["n1"], [call("n1", "north"), call("s1", "south")], MAP)).toEqual([]);
  });

  it("starts afresh when a kept latitude is not the page's own", () => {
    const forged = { ...call("n1", "south"), lat: -10 };
    expect(hemiResume(order, [forged], MAP)).toEqual([]);
    const atlas = { ...call("n1", "north"), atlasLat: null };
    expect(hemiResume(order, [atlas], MAP)).toEqual([]);
  });
});

describe("parseHemiDay", () => {
  it("reads back what it writes", () => {
    const day = { calls: [call("n1", "north"), call("s3", "south")] };
    expect(parseHemiDay(JSON.parse(JSON.stringify(day)))).toEqual(day);
    const dealt = { ...day, dealt: 40 };
    expect(parseHemiDay(JSON.parse(JSON.stringify(dealt)))).toEqual(dealt);
  });

  it("refuses anything else", () => {
    expect(parseHemiDay(null)).toBeNull();
    expect(parseHemiDay({ calls: "n1" })).toBeNull();
    expect(parseHemiDay({ calls: [{ ...call("n1", "north"), picked: "east" }] })).toBeNull();
    expect(parseHemiDay({ calls: [{ ...call("n1", "north"), lat: 91 }] })).toBeNull();
    expect(parseHemiDay({ calls: [{ ...call("n1", "north"), atlasLat: "50" }] })).toBeNull();
    expect(parseHemiDay({ calls: [{ ...call("n1", "north"), id: "" }] })).toBeNull();
    expect(parseHemiDay({ calls: [call("n1", "north"), call("n1", "north")] })).toBeNull();
    // A deal shorter than the calls kept, or not a whole count.
    expect(
      parseHemiDay({ calls: [call("n1", "north"), call("s1", "south")], dealt: 1 }),
    ).toBeNull();
    expect(parseHemiDay({ calls: [call("n1", "north")], dealt: 2.5 })).toBeNull();
  });
});

describe("hemiDayRun", () => {
  it("reads a run still going, one ended at a miss and one that called every photo", () => {
    const calls = [call("n1", "north"), call("n3", "north")];
    expect(hemiDayRun({ calls, dealt: 6 })).toEqual({
      streak: 2,
      atlasRight: 1,
      atlasPlayed: 2,
      ended: null,
    });
    expect(hemiDayRun({ calls: [...calls, call("s3", "north")], dealt: 6 })).toEqual({
      streak: 2,
      atlasRight: 1,
      atlasPlayed: 2,
      ended: "miss",
    });
    expect(hemiDayRun({ calls, dealt: 2 }).ended).toBe("cleared");
    // A day kept without its deal's length can only end at a miss.
    expect(hemiDayRun({ calls }).ended).toBeNull();
  });

  it("counts nothing kept after the miss that ended the run", () => {
    const calls = [call("n1", "north"), call("s1", "north"), call("n2", "north")];
    expect(hemiDayRun({ calls })).toEqual({
      streak: 1,
      atlasRight: 2,
      atlasPlayed: 2,
      ended: "miss",
    });
  });
});

describe("kept in the browser", () => {
  it("keeps each day under its own key and never the free runs' best", () => {
    rememberHemiDay("2026-12-12", [call("n1", "north")]);
    rememberHemiDay("2026-12-13", [call("s1", "south"), call("n2", "south")]);
    expect(loadHemiDay("2026-12-12")?.calls).toEqual([call("n1", "north")]);
    rememberHemiDay("2026-12-12", [call("n1", "north")], 6);
    expect(loadHemiDay("2026-12-12")?.dealt).toBe(6);
    expect(Object.keys(loadHemiDays())).toEqual(["2026-12-12", "2026-12-13"]);
    expect(loadHemiDay("2026-12-14")).toBeNull();
    expect(localStorage.getItem(BEST_HEMISPHERE_KEY)).toBeNull();
  });

  it("skips a malformed day and stored junk", () => {
    localStorage.setItem(
      HEMI_DAILY_KEY,
      JSON.stringify({ "2026-12-12": { calls: [{ id: "n1" }] }, "not-a-day": { calls: [] } }),
    );
    expect(loadHemiDays()).toEqual({});
    localStorage.setItem(HEMI_DAILY_KEY, "{");
    expect(loadHemiDay("2026-12-12")).toBeNull();
  });
});

describe("hemiDailyShare", () => {
  const href = "https://example.org/whereabout/north-or-south/daily/?x=1#y";

  it("shares the streak, the squares and Atlas's tally, naming no place or side", () => {
    const calls = [call("n3", "north"), call("s3", "south"), call("n1", "south")];
    const text = hemiDailyShare("2026-12-12", hemiDayResults(calls), "miss", href);
    expect(text).toBe(
      [
        "Whereabout · North or south? · 2026-12-12",
        "🌐 2 photos in a row",
        "🟩🟩🟥",
        "Atlas: 1 of 2",
        "https://example.org/whereabout/north-or-south/daily/",
      ].join("\n"),
    );
    // Past the title and before the address.
    const body = text.split("\n").slice(1, -1).join("\n");
    expect(body).not.toMatch(/north|south|°/i);
  });

  it("flags a run that called every photo, and leaves Atlas out when it pinned none", () => {
    const text = hemiDailyShare(
      "2026-12-12",
      hemiDayResults([call("s3", "south")]),
      "cleared",
      href,
    );
    expect(text.split("\n").slice(1, 3)).toEqual(["🌐 1 photo in a row, every photo", "🟩🏁"]);
    expect(text).not.toContain("Atlas");
  });
});
