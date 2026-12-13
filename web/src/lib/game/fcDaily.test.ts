import { beforeEach, describe, expect, it } from "vitest";

import { bundledFourCorners } from "./bundled";
import {
  FC_DAILY_KEY,
  dailyFcOrder,
  fcCall,
  fcDailyShare,
  fcDayEnded,
  fcDayResults,
  fcDayRun,
  fcDaySeed,
  fcResume,
  loadFcDay,
  loadFcDays,
  parseFcDay,
  rememberFcDay,
  type FcDayCall,
} from "./fcDaily";
import { BEST_FOUR_CORNERS_KEY, dealFourCorners, type FourCornersMap } from "./fourCorners";

/** One or two photos a quarter; Atlas pins se1 in the wrong quarter and never pins sw1. */
const MAP: FourCornersMap = {
  nw1: { lat: 40.7, lng: -74, atlas: { lat: 41, lng: -73.5 } },
  ne1: { lat: 48.9, lng: 2.4, atlas: { lat: 48, lng: 3 } },
  ne2: { lat: 35.7, lng: 139.7, atlas: { lat: 35, lng: 135 } },
  sw1: { lat: -22.9, lng: -43.2, atlas: null },
  se1: { lat: -33.9, lng: 151.2, atlas: { lat: 1.3, lng: 103.8 } },
};

const call = (id: string, picked: FcDayCall["picked"]): FcDayCall => fcCall(id, picked, MAP[id]);

beforeEach(() => localStorage.clear());

describe("dailyFcOrder", () => {
  it("deals the same run to everyone on a day, and another on other days", () => {
    const day = dailyFcOrder(bundledFourCorners, "2026-12-13");
    expect(day.length).toBeGreaterThan(0);
    expect(dailyFcOrder(bundledFourCorners, "2026-12-13")).toEqual(day);
    expect(dailyFcOrder(bundledFourCorners, "2026-12-14")).not.toEqual(day);
    expect(day).toEqual(dealFourCorners(bundledFourCorners, fcDaySeed("2026-12-13")));
  });

  it("keeps its seed apart from day to day", () => {
    expect(fcDaySeed("2026-12-13")).not.toBe(fcDaySeed("2026-12-14"));
  });

  it("deals nothing when a quarter has no photos", () => {
    const noSouthEast = Object.fromEntries(Object.entries(MAP).filter(([id]) => id !== "se1"));
    expect(dailyFcOrder(noSouthEast, "2026-12-13")).toEqual([]);
  });
});

describe("a kept day", () => {
  it("judges its calls again from their own places, never from storage", () => {
    const results = fcDayResults([call("se1", "se"), call("sw1", "se")]);
    expect(results.map((r) => [r.correct, r.atlas])).toEqual([
      [true, "ne"],
      [false, null],
    ]);
  });

  it("ends at a miss, after every photo, or not yet", () => {
    const order = ["ne1", "sw1", "nw1"];
    expect(fcDayEnded([], order)).toBeNull();
    expect(fcDayEnded([call("ne1", "ne")], order)).toBeNull();
    expect(fcDayEnded([call("ne1", "ne"), call("sw1", "nw")], order)).toBe("miss");
    expect(fcDayEnded([call("ne1", "ne"), call("sw1", "sw"), call("nw1", "nw")], order)).toBe(
      "cleared",
    );
    // An empty deal never counts as cleared.
    expect(fcDayEnded([], [])).toBeNull();
  });
});

describe("fcResume", () => {
  const order = ["ne1", "sw1", "nw1", "se1"];

  it("picks up the kept calls while they are the day's photos in order", () => {
    const kept = [call("ne1", "ne"), call("sw1", "sw")];
    expect(fcResume(order, kept, MAP)).toEqual(kept);
    expect(fcResume(order, undefined, MAP)).toEqual([]);
  });

  it("keeps a run that ended at its last call", () => {
    const kept = [call("ne1", "ne"), call("sw1", "se")];
    expect(fcResume(order, kept, MAP)).toEqual(kept);
  });

  it("starts afresh when a miss is followed by more calls", () => {
    expect(fcResume(order, [call("ne1", "nw"), call("sw1", "sw")], MAP)).toEqual([]);
  });

  it("starts afresh when the photos are out of order, not the day's, or too many", () => {
    expect(fcResume(order, [call("sw1", "sw")], MAP)).toEqual([]);
    expect(fcResume(order, [call("ne2", "ne")], MAP)).toEqual([]);
    expect(fcResume(["ne1"], [call("ne1", "ne"), call("sw1", "sw")], MAP)).toEqual([]);
  });

  it("starts afresh when a kept place or Atlas's pin is not the page's own", () => {
    // A miss rewritten as a hit by moving the photo into the quarter called.
    expect(fcResume(order, [{ ...call("ne1", "sw"), lat: -10, lng: -10 }], MAP)).toEqual([]);
    expect(fcResume(order, [{ ...call("ne1", "ne"), atlas: null }], MAP)).toEqual([]);
    const moved = { ...call("ne1", "ne"), atlas: { lat: 48, lng: 4 } };
    expect(fcResume(order, [moved], MAP)).toEqual([]);
    expect(fcResume(["sw1"], [{ ...call("sw1", "sw"), atlas: { lat: 0, lng: 0 } }], MAP)).toEqual(
      [],
    );
  });
});

describe("parseFcDay", () => {
  it("reads back what it writes", () => {
    const day = { calls: [call("ne1", "ne"), call("sw1", "sw")] };
    expect(parseFcDay(JSON.parse(JSON.stringify(day)))).toEqual(day);
    const dealt = { ...day, dealt: 40 };
    expect(parseFcDay(JSON.parse(JSON.stringify(dealt)))).toEqual(dealt);
  });

  it("refuses anything else", () => {
    const ok = call("ne1", "ne");
    expect(parseFcDay(null)).toBeNull();
    expect(parseFcDay({ calls: "ne1" })).toBeNull();
    expect(parseFcDay({ calls: [{ ...ok, picked: "north" }] })).toBeNull();
    expect(parseFcDay({ calls: [{ ...ok, lat: 91 }] })).toBeNull();
    expect(parseFcDay({ calls: [{ ...ok, lng: -181 }] })).toBeNull();
    expect(parseFcDay({ calls: [{ ...ok, lat: "48.9" }] })).toBeNull();
    expect(parseFcDay({ calls: [{ ...ok, atlas: { lat: 48 } }] })).toBeNull();
    expect(parseFcDay({ calls: [{ ...ok, atlas: undefined }] })).toBeNull();
    expect(parseFcDay({ calls: [{ ...ok, id: "" }] })).toBeNull();
    expect(parseFcDay({ calls: [ok, ok] })).toBeNull();
    // A deal shorter than the calls kept, or not a whole count.
    expect(parseFcDay({ calls: [ok, call("sw1", "sw")], dealt: 1 })).toBeNull();
    expect(parseFcDay({ calls: [ok], dealt: 2.5 })).toBeNull();
  });
});

describe("fcDayRun", () => {
  it("reads a run still going, one ended at a miss and one that called every photo", () => {
    const calls = [call("ne1", "ne"), call("se1", "se")];
    expect(fcDayRun({ calls, dealt: 6 })).toEqual({
      streak: 2,
      atlasRight: 1,
      atlasPlayed: 2,
      ended: null,
    });
    expect(fcDayRun({ calls: [...calls, call("sw1", "nw")], dealt: 6 })).toEqual({
      streak: 2,
      atlasRight: 1,
      atlasPlayed: 2,
      ended: "miss",
    });
    expect(fcDayRun({ calls, dealt: 2 }).ended).toBe("cleared");
    // A day kept without its deal's length can only end at a miss.
    expect(fcDayRun({ calls }).ended).toBeNull();
  });

  it("counts nothing kept after the miss that ended the run", () => {
    const calls = [call("ne1", "ne"), call("nw1", "ne"), call("ne2", "ne")];
    expect(fcDayRun({ calls })).toEqual({
      streak: 1,
      atlasRight: 2,
      atlasPlayed: 2,
      ended: "miss",
    });
  });
});

describe("kept in the browser", () => {
  it("keeps each day under its own key and never the free runs' best", () => {
    rememberFcDay("2026-12-13", [call("ne1", "ne")]);
    rememberFcDay("2026-12-14", [call("sw1", "sw"), call("nw1", "nw")]);
    expect(loadFcDay("2026-12-13")?.calls).toEqual([call("ne1", "ne")]);
    rememberFcDay("2026-12-13", [call("ne1", "ne")], 6);
    expect(loadFcDay("2026-12-13")?.dealt).toBe(6);
    expect(Object.keys(loadFcDays())).toEqual(["2026-12-13", "2026-12-14"]);
    expect(loadFcDay("2026-12-15")).toBeNull();
    expect(localStorage.getItem(BEST_FOUR_CORNERS_KEY)).toBeNull();
  });

  it("skips a malformed day and stored junk", () => {
    localStorage.setItem(
      FC_DAILY_KEY,
      JSON.stringify({ "2026-12-13": { calls: [{ id: "ne1" }] }, "not-a-day": { calls: [] } }),
    );
    expect(loadFcDays()).toEqual({});
    localStorage.setItem(FC_DAILY_KEY, "{");
    expect(loadFcDay("2026-12-13")).toBeNull();
  });
});

describe("fcDailyShare", () => {
  const href = "https://example.org/whereabout/four-corners/daily/?x=1#y";

  it("shares the streak, the squares and Atlas's tally, naming no place or quarter", () => {
    const calls = [call("se1", "se"), call("sw1", "sw"), call("ne1", "nw")];
    const text = fcDailyShare("2026-12-13", fcDayResults(calls), "miss", href);
    expect(text).toBe(
      [
        "Whereabout · Four corners · 2026-12-13",
        "🧭 2 photos in a row",
        "🟩🟩🟥",
        "Atlas: 1 of 2",
        "https://example.org/whereabout/four-corners/daily/",
      ].join("\n"),
    );
    // Past the title and before the address.
    const body = text.split("\n").slice(1, -1).join("\n");
    expect(body).not.toMatch(/north|south|east|west|°/i);
  });

  it("flags a run that called every photo, and leaves Atlas out when it pinned none", () => {
    const text = fcDailyShare("2026-12-13", fcDayResults([call("sw1", "sw")]), "cleared", href);
    expect(text.split("\n").slice(1, 3)).toEqual(["🧭 1 photo in a row, every photo", "🟩🏁"]);
    expect(text).not.toContain("Atlas");
  });
});
