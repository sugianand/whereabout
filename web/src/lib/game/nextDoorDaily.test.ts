import { beforeEach, describe, expect, it } from "vitest";

import { bundledNextDoorSets } from "./bundled";
import type { GameRecord } from "./deck";
import { NEXT_DOOR_CHOICES, NEXT_DOOR_ROUNDS, type NextDoorRound } from "./nextDoor";
import {
  NEXT_DOOR_DAILY_KEY,
  dailyNextDoorRounds,
  loadNextDoorDay,
  loadNextDoorDays,
  nextDoorDailyShare,
  nextDoorDayDone,
  nextDoorDayResults,
  nextDoorKept,
  nextDoorResume,
  nextDoorSquare,
  nextDoorTap,
  parseNextDoorDay,
  rememberNextDoorDay,
  type NextDoorDayTap,
} from "./nextDoorDaily";

beforeEach(() => localStorage.clear());

const LISBON = { lng: -9.14, lat: 38.72 };
const SEVILLE = { lng: -5.98, lat: 37.39 };
const STOCKHOLM = { lng: 18.07, lat: 59.33 };
const KRAKOW = { lng: 19.94, lat: 50.06 };
const TOKYO = { lng: 139.69, lat: 35.69 };
const OSAKA = { lng: 135.5, lat: 34.69 };
const DELHI = { lng: 77.21, lat: 28.61 };
const BANGKOK = { lng: 100.5, lat: 13.75 };
const CAIRO = { lng: 31.24, lat: 30.04 };
const ALEXANDRIA = { lng: 29.92, lat: 31.2 };
const LAGOS = { lng: 3.38, lat: 6.52 };
const NAIROBI = { lng: 36.82, lat: -1.29 };

// Found Seville next to Lisbon (Atlas did too), tapped Delhi for Tokyo where Osaka was nearest
// (Atlas pinned Bangkok nearest its Tokyo pin), and found Alexandria next to Cairo with Atlas
// sitting out: it didn't pin the Lagos photo.
const TAPS: NextDoorDayTap[] = [
  {
    anchor: "a0",
    ids: ["a1", "a2", "a3"],
    at: LISBON,
    places: [STOCKHOLM, SEVILLE, KRAKOW],
    pick: 1,
    atlas: [LISBON, STOCKHOLM, SEVILLE, KRAKOW],
  },
  {
    anchor: "b0",
    ids: ["b1", "b2", "b3"],
    at: TOKYO,
    places: [DELHI, OSAKA, BANGKOK],
    pick: 0,
    atlas: [TOKYO, DELHI, DELHI, BANGKOK],
  },
  {
    anchor: "c0",
    ids: ["c1", "c2", "c3"],
    at: CAIRO,
    places: [LAGOS, NAIROBI, ALEXANDRIA],
    pick: 2,
    atlas: [CAIRO, null, NAIROBI, ALEXANDRIA],
  },
];

const ROUNDS: NextDoorRound[] = TAPS.map((t) => ({ anchor: t.anchor, ids: t.ids }));

/** Records that agree with every tap: each photo where it says, Atlas's pins where it says. */
function recordsFor(taps: readonly NextDoorDayTap[]): Map<string, GameRecord> {
  const records = new Map<string, GameRecord>();
  for (const t of taps) {
    [t.anchor, ...t.ids].forEach((id, i) => {
      const where = i === 0 ? t.at : t.places[i - 1];
      const pin = t.atlas[i];
      records.set(id, {
        photo: { id, ...where },
        atlas: pin ? { ...pin, confidence: 0.5, topCountries: [] } : null,
      } as unknown as GameRecord);
    });
  }
  return records;
}

describe("dailyNextDoorRounds", () => {
  it("deals the same eight rounds to everyone on a day, and others the next", () => {
    const a = dailyNextDoorRounds(bundledNextDoorSets, "2026-12-08");
    expect(a).toHaveLength(NEXT_DOOR_ROUNDS);
    const ids = a.flatMap((r) => [r.anchor, ...r.ids]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of a) expect(r.ids).toHaveLength(NEXT_DOOR_CHOICES);
    expect(dailyNextDoorRounds(bundledNextDoorSets, "2026-12-08")).toEqual(a);
    expect(dailyNextDoorRounds(bundledNextDoorSets, "2026-12-09")).not.toEqual(a);
  });
});

describe("a kept day", () => {
  it("is kept after every tap and read back as written", () => {
    rememberNextDoorDay("2026-12-08", TAPS.slice(0, 1));
    expect(loadNextDoorDay("2026-12-08")).toEqual({ taps: TAPS.slice(0, 1) });
    rememberNextDoorDay("2026-12-08", TAPS);
    expect(loadNextDoorDay("2026-12-08")).toEqual({ taps: TAPS });
    expect(loadNextDoorDay("2026-12-09")).toBeNull();
    expect(Object.keys(loadNextDoorDays())).toEqual(["2026-12-08"]);
  });

  it("judges every tap again, never trusting a stored verdict", () => {
    const results = nextDoorDayResults(TAPS);
    expect(results.map((r) => r.correct)).toEqual([true, false, true]);
    expect(results.map((r) => r.atlasCorrect)).toEqual([true, false, null]);
    expect(results[1]).toMatchObject({ answer: 1, pick: 0, atlas: { index: 2 } });
    // A forged "correct" rides along but is dropped on reading.
    const forged = { taps: TAPS.map((t) => ({ ...t, correct: true })) };
    const read = parseNextDoorDay(forged)!;
    expect(read.taps[1]).not.toHaveProperty("correct");
    expect(nextDoorDayResults(read.taps).map((r) => r.correct)).toEqual([true, false, true]);
  });

  it("refuses anything not in the shape it writes", () => {
    const bad = (patch: Partial<Record<keyof NextDoorDayTap, unknown>>) => ({
      taps: [{ ...TAPS[0], ...patch }],
    });
    for (const value of [
      null,
      "x",
      { taps: "x" },
      { taps: Array(NEXT_DOOR_ROUNDS + 1).fill(TAPS[0]) },
      bad({ anchor: "" }),
      bad({ ids: ["a1", "a2"] }),
      bad({ ids: ["a1", "a1", "a3"] }),
      bad({ ids: ["a0", "a2", "a3"] }),
      bad({ at: { lng: 200, lat: 0 } }),
      bad({ at: { lng: Number.NaN, lat: 0 } }),
      bad({ places: [STOCKHOLM, SEVILLE] }),
      bad({ places: [STOCKHOLM, SEVILLE, "Kraków"] }),
      // No photo clearly nearest: two taken in the same place.
      bad({ places: [SEVILLE, SEVILLE, KRAKOW] }),
      bad({ pick: 3 }),
      bad({ pick: 0.5 }),
      bad({ pick: "1" }),
      bad({ atlas: [LISBON, STOCKHOLM, SEVILLE] }),
      bad({ atlas: [LISBON, STOCKHOLM, SEVILLE, { lng: 0 }] }),
      // A photo twice in one day.
      { taps: [TAPS[0], { ...TAPS[1], anchor: "a1" }] },
    ]) {
      expect(parseNextDoorDay(value)).toBeNull();
    }
    localStorage.setItem(NEXT_DOOR_DAILY_KEY, JSON.stringify({ "2026-12-08": bad({ pick: -1 }) }));
    expect(loadNextDoorDay("2026-12-08")).toBeNull();
    localStorage.setItem(NEXT_DOOR_DAILY_KEY, "{not json");
    expect(loadNextDoorDays()).toEqual({});
  });

  it("counts as done only with every round tapped", () => {
    expect(nextDoorDayDone(null)).toBe(false);
    expect(nextDoorDayDone({ taps: TAPS })).toBe(false);
    const eight = Array.from({ length: NEXT_DOOR_ROUNDS }, (_, i) => ({
      ...TAPS[0],
      anchor: `${TAPS[0].anchor}-${i}`,
      ids: TAPS[0].ids.map((id) => `${id}-${i}`),
    }));
    expect(nextDoorDayDone({ taps: eight })).toBe(true);
  });
});

describe("nextDoorTap", () => {
  it("takes where each photo was taken and Atlas's pins from the records", () => {
    const records = recordsFor(TAPS);
    const t = TAPS[2];
    const shown = t.ids.map((id) => records.get(id)!);
    expect(nextDoorTap(ROUNDS[2], 2, records.get(t.anchor)!, shown)).toEqual(t);
  });
});

describe("resuming a day", () => {
  const records = recordsFor(TAPS);

  it("picks a day up while its taps are the day's rounds, in order, where the records say", () => {
    expect(nextDoorKept(ROUNDS, undefined)).toEqual([]);
    expect(nextDoorResume(ROUNDS, undefined, records)).toEqual([]);
    expect(nextDoorResume(ROUNDS, TAPS.slice(0, 2), records)).toEqual(TAPS.slice(0, 2));
    expect(nextDoorResume(ROUNDS, TAPS, records)).toEqual(TAPS);
  });

  it("starts afresh on another day's rounds, a longer game, or places the records disagree with", () => {
    expect(nextDoorKept(ROUNDS, [TAPS[1]])).toEqual([]);
    expect(nextDoorKept(ROUNDS.slice(0, 2), TAPS)).toEqual([]);
    // The same photos shown in another order.
    const shuffled = { ...TAPS[0], ids: ["a2", "a1", "a3"] };
    expect(nextDoorKept(ROUNDS, [shuffled])).toEqual([]);
    // Moves the Delhi photo to Osaka and back, to turn a missed tap into a found one.
    const forged = { ...TAPS[1], places: [OSAKA, DELHI, BANGKOK] };
    expect(nextDoorKept(ROUNDS, [TAPS[0], forged])).toHaveLength(2);
    expect(nextDoorResume(ROUNDS, [TAPS[0], forged], records)).toEqual([]);
    // Moves Atlas's pin, or claims a pin it never made.
    const pinned = { ...TAPS[2], atlas: [CAIRO, LAGOS, NAIROBI, ALEXANDRIA] };
    expect(nextDoorResume(ROUNDS, [...TAPS.slice(0, 2), pinned], records)).toEqual([]);
    // A round whose records didn't load.
    const partial = new Map(records);
    partial.delete("c3");
    expect(nextDoorResume(ROUNDS, TAPS, partial)).toEqual([]);
  });
});

describe("the share", () => {
  it("is counts and squares for you and for Atlas, naming no place", () => {
    expect([true, false, null].map(nextDoorSquare)).toEqual(["🟩", "🟥", "⬜"]);
    const text = nextDoorDailyShare(
      "2026-12-08",
      nextDoorDayResults(TAPS),
      "https://example.org/whereabout/next-door/daily?x=1",
    );
    expect(text).toBe(
      [
        "Whereabout · Next door · 2026-12-08",
        "🏘️ 2 of 3",
        "🟩🟥🟩",
        "🟩🟥⬜",
        "Atlas: 1 of 2 (sat out 1)",
        "https://example.org/whereabout/next-door/daily",
      ].join("\n"),
    );
    expect(text).not.toMatch(/km|mi\b|\d+\.\d/);
  });

  it("leaves Atlas's lines out when it sat every round out", () => {
    const silent = TAPS.map((t) => ({ ...t, atlas: [null, null, null, null] }));
    const text = nextDoorDailyShare("2026-12-08", nextDoorDayResults(silent), "https://e.org/x");
    expect(text).not.toContain("Atlas");
    expect(text.split("\n")).toHaveLength(4);
  });
});
