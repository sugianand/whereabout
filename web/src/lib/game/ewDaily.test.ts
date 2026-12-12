import { beforeEach, describe, expect, it } from "vitest";

import { bundledEastWest } from "./bundled";
import { BEST_EAST_WEST_KEY, dealEastWest, type EastWestMap } from "./eastWest";
import {
  EW_DAILY_KEY,
  dailyEwOrder,
  ewCall,
  ewDailyShare,
  ewDayEnded,
  ewDayResults,
  ewDayRun,
  ewDaySeed,
  ewResume,
  loadEwDay,
  loadEwDays,
  parseEwDay,
  rememberEwDay,
  type EwDayCall,
} from "./ewDaily";

/** Three photos a side; Atlas pins e3 on the wrong side and never pins w3. */
const MAP: EastWestMap = {
  e1: { lng: 48.9, atlasLng: 50.1 },
  e2: { lng: 35.7, atlasLng: 34 },
  e3: { lng: 3.2, atlasLng: -2.5 },
  w1: { lng: -33.9, atlasLng: -30 },
  w2: { lng: -22.9, atlasLng: -12 },
  w3: { lng: -41.3, atlasLng: null },
};

const call = (id: string, picked: EwDayCall["picked"]): EwDayCall => ewCall(id, picked, MAP[id]);

beforeEach(() => localStorage.clear());

describe("dailyEwOrder", () => {
  it("deals the same run to everyone on a day, and another on other days", () => {
    const day = dailyEwOrder(bundledEastWest, "2026-12-12");
    expect(day.length).toBeGreaterThan(0);
    expect(dailyEwOrder(bundledEastWest, "2026-12-12")).toEqual(day);
    expect(dailyEwOrder(bundledEastWest, "2026-12-13")).not.toEqual(day);
    expect(day).toEqual(dealEastWest(bundledEastWest, ewDaySeed("2026-12-12")));
  });

  it("keeps its seed apart from day to day", () => {
    expect(ewDaySeed("2026-12-12")).not.toBe(ewDaySeed("2026-12-13"));
  });

  it("deals nothing when a side has no photos", () => {
    expect(dailyEwOrder({ e1: MAP.e1, e2: MAP.e2 }, "2026-12-12")).toEqual([]);
  });
});

describe("a kept day", () => {
  it("judges its calls again from their own longitudes, never from storage", () => {
    const results = ewDayResults([call("e3", "east"), call("w3", "east")]);
    expect(results.map((r) => [r.correct, r.atlas])).toEqual([
      [true, "west"],
      [false, null],
    ]);
  });

  it("ends at a miss, after every photo, or not yet", () => {
    const order = ["e1", "w1", "e2"];
    expect(ewDayEnded([], order)).toBeNull();
    expect(ewDayEnded([call("e1", "east")], order)).toBeNull();
    expect(ewDayEnded([call("e1", "east"), call("w1", "east")], order)).toBe("miss");
    expect(ewDayEnded([call("e1", "east"), call("w1", "west"), call("e2", "east")], order)).toBe(
      "cleared",
    );
    // An empty deal never counts as cleared.
    expect(ewDayEnded([], [])).toBeNull();
  });
});

describe("ewResume", () => {
  const order = ["e1", "w1", "e2", "w2"];

  it("picks up the kept calls while they are the day's photos in order", () => {
    const kept = [call("e1", "east"), call("w1", "west")];
    expect(ewResume(order, kept, MAP)).toEqual(kept);
    expect(ewResume(order, undefined, MAP)).toEqual([]);
  });

  it("keeps a run that ended at its last call", () => {
    const kept = [call("e1", "east"), call("w1", "east")];
    expect(ewResume(order, kept, MAP)).toEqual(kept);
  });

  it("starts afresh when a miss is followed by more calls", () => {
    expect(ewResume(order, [call("e1", "west"), call("w1", "west")], MAP)).toEqual([]);
  });

  it("starts afresh when the photos are out of order, not the day's, or too many", () => {
    expect(ewResume(order, [call("w1", "west")], MAP)).toEqual([]);
    expect(ewResume(order, [call("w3", "west")], MAP)).toEqual([]);
    expect(ewResume(["e1"], [call("e1", "east"), call("w1", "west")], MAP)).toEqual([]);
  });

  it("starts afresh when a kept longitude is not the page's own", () => {
    const forged = { ...call("e1", "west"), lng: -10 };
    expect(ewResume(order, [forged], MAP)).toEqual([]);
    const atlas = { ...call("e1", "east"), atlasLng: null };
    expect(ewResume(order, [atlas], MAP)).toEqual([]);
  });
});

describe("parseEwDay", () => {
  it("reads back what it writes", () => {
    const day = { calls: [call("e1", "east"), call("w3", "west")] };
    expect(parseEwDay(JSON.parse(JSON.stringify(day)))).toEqual(day);
    const dealt = { ...day, dealt: 40 };
    expect(parseEwDay(JSON.parse(JSON.stringify(dealt)))).toEqual(dealt);
  });

  it("refuses anything else", () => {
    expect(parseEwDay(null)).toBeNull();
    expect(parseEwDay({ calls: "e1" })).toBeNull();
    expect(parseEwDay({ calls: [{ ...call("e1", "east"), picked: "north" }] })).toBeNull();
    expect(parseEwDay({ calls: [{ ...call("e1", "east"), lng: 181 }] })).toBeNull();
    expect(parseEwDay({ calls: [{ ...call("e1", "east"), atlasLng: "50" }] })).toBeNull();
    expect(parseEwDay({ calls: [{ ...call("e1", "east"), id: "" }] })).toBeNull();
    expect(parseEwDay({ calls: [call("e1", "east"), call("e1", "east")] })).toBeNull();
    // A deal shorter than the calls kept, or not a whole count.
    expect(parseEwDay({ calls: [call("e1", "east"), call("w1", "west")], dealt: 1 })).toBeNull();
    expect(parseEwDay({ calls: [call("e1", "east")], dealt: 2.5 })).toBeNull();
  });
});

describe("ewDayRun", () => {
  it("reads a run still going, one ended at a miss and one that called every photo", () => {
    const calls = [call("e1", "east"), call("e3", "east")];
    expect(ewDayRun({ calls, dealt: 6 })).toEqual({
      streak: 2,
      atlasRight: 1,
      atlasPlayed: 2,
      ended: null,
    });
    expect(ewDayRun({ calls: [...calls, call("w3", "east")], dealt: 6 })).toEqual({
      streak: 2,
      atlasRight: 1,
      atlasPlayed: 2,
      ended: "miss",
    });
    expect(ewDayRun({ calls, dealt: 2 }).ended).toBe("cleared");
    // A day kept without its deal's length can only end at a miss.
    expect(ewDayRun({ calls }).ended).toBeNull();
  });

  it("counts nothing kept after the miss that ended the run", () => {
    const calls = [call("e1", "east"), call("w1", "east"), call("e2", "east")];
    expect(ewDayRun({ calls })).toEqual({
      streak: 1,
      atlasRight: 2,
      atlasPlayed: 2,
      ended: "miss",
    });
  });
});

describe("kept in the browser", () => {
  it("keeps each day under its own key and never the free runs' best", () => {
    rememberEwDay("2026-12-12", [call("e1", "east")]);
    rememberEwDay("2026-12-13", [call("w1", "west"), call("e2", "west")]);
    expect(loadEwDay("2026-12-12")?.calls).toEqual([call("e1", "east")]);
    rememberEwDay("2026-12-12", [call("e1", "east")], 6);
    expect(loadEwDay("2026-12-12")?.dealt).toBe(6);
    expect(Object.keys(loadEwDays())).toEqual(["2026-12-12", "2026-12-13"]);
    expect(loadEwDay("2026-12-14")).toBeNull();
    expect(localStorage.getItem(BEST_EAST_WEST_KEY)).toBeNull();
  });

  it("skips a malformed day and stored junk", () => {
    localStorage.setItem(
      EW_DAILY_KEY,
      JSON.stringify({ "2026-12-12": { calls: [{ id: "e1" }] }, "not-a-day": { calls: [] } }),
    );
    expect(loadEwDays()).toEqual({});
    localStorage.setItem(EW_DAILY_KEY, "{");
    expect(loadEwDay("2026-12-12")).toBeNull();
  });
});

describe("ewDailyShare", () => {
  const href = "https://example.org/whereabout/east-or-west/daily/?x=1#y";

  it("shares the streak, the squares and Atlas's tally, naming no place or side", () => {
    const calls = [call("e3", "east"), call("w3", "west"), call("e1", "west")];
    const text = ewDailyShare("2026-12-12", ewDayResults(calls), "miss", href);
    expect(text).toBe(
      [
        "Whereabout · East or west? · 2026-12-12",
        "🧭 2 photos in a row",
        "🟩🟩🟥",
        "Atlas: 1 of 2",
        "https://example.org/whereabout/east-or-west/daily/",
      ].join("\n"),
    );
    // Past the title and before the address.
    const body = text.split("\n").slice(1, -1).join("\n");
    expect(body).not.toMatch(/east|west|°/i);
  });

  it("flags a run that called every photo, and leaves Atlas out when it pinned none", () => {
    const text = ewDailyShare("2026-12-12", ewDayResults([call("w3", "west")]), "cleared", href);
    expect(text.split("\n").slice(1, 3)).toEqual(["🧭 1 photo in a row, every photo", "🟩🏁"]);
    expect(text).not.toContain("Atlas");
  });
});
