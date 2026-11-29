import { afterEach, describe, expect, it } from "vitest";

import { bundledById, bundledMatchCountries } from "./bundled";
import { DAYS_KEPT } from "./dailyRuns";
import type { GameRecord } from "./deck";
import {
  MATCH_DAILY_KEY,
  dailyMatchBoards,
  loadMatchDay,
  loadMatchDays,
  matchDailyShare,
  matchDayDone,
  matchSquares,
  matchTotals,
  parseMatchDay,
  rememberMatchDay,
  resumeMatch,
  settleMatch,
} from "./matchDaily";
import { BOARD, BOARDS, atlasPairs, type LockedBoard } from "./matchUp";

afterEach(() => localStorage.clear());

const DAY = "2026-11-30";
const same = (ids: readonly string[]) => Object.fromEntries(ids.map((id) => [id, id]));
/** Photos 1 and 2 swapped, the rest right: three pairs. */
const swapped = (ids: readonly string[]) => ({ ...same(ids), [ids[0]]: ids[1], [ids[1]]: ids[0] });

const B1: LockedBoard = {
  ids: ["a", "b", "c", "d", "e"],
  pairs: same([..."abcde"]),
  atlas: swapped([..."abcde"]),
};
const B2: LockedBoard = {
  ids: ["f", "g", "h", "i", "j"],
  pairs: swapped([..."fghij"]),
  atlas: same([..."fghij"]),
};
const B3: LockedBoard = {
  ids: ["k", "l", "m", "n", "o"],
  pairs: swapped([..."klmno"]),
  atlas: swapped([..."klmno"]),
};

describe("today's deal", () => {
  it("is the same three boards for everyone on a day, and another deal the next", () => {
    const today = dailyMatchBoards(bundledMatchCountries, DAY);
    expect(dailyMatchBoards(bundledMatchCountries, DAY)).toEqual(today);
    expect(today).toHaveLength(BOARDS);
    for (const board of today) {
      const countries = board.ids.map((id) => bundledById.get(id)!.photo.country);
      expect(new Set(countries).size).toBe(BOARD);
    }
    expect(new Set(today.flatMap((b) => b.ids)).size).toBe(BOARDS * BOARD);
    expect(dailyMatchBoards(bundledMatchCountries, "2026-12-01")).not.toEqual(today);
  });
});

describe("a kept day", () => {
  it("reads back what it keeps", () => {
    rememberMatchDay(DAY, [B1, B2]);
    expect(loadMatchDay(DAY)).toEqual({ boards: [B1, B2] });
    expect(loadMatchDay("2026-12-01")).toBeNull();
  });

  it("refuses boards no game could have locked", () => {
    const bad: unknown[] = [
      null,
      { boards: "abc" },
      { boards: [B1, B2, B3, B1] },
      // Four photos, or one twice.
      { boards: [{ ...B1, ids: ["a", "b", "c", "d"] }] },
      { boards: [{ ...B1, ids: ["a", "a", "c", "d", "e"] }] },
      // A photo left unpaired, a place used twice, a place from off the board.
      { boards: [{ ...B1, pairs: { a: "a", b: "b", c: "c", d: "d" } }] },
      { boards: [{ ...B1, pairs: { ...same([..."abcde"]), e: "a" } }] },
      { boards: [{ ...B1, atlas: { ...same([..."abcde"]), e: "z" } }] },
      // A photo on two boards.
      { boards: [B1, { ...B2, ids: ["a", "g", "h", "i", "j"] }] },
    ];
    for (const value of bad) expect(parseMatchDay(value)).toBeNull();
    expect(parseMatchDay({ boards: [] })).toEqual({ boards: [] });
  });

  it("skips a malformed day and keeps the rest", () => {
    localStorage.setItem(
      MATCH_DAILY_KEY,
      JSON.stringify({
        [DAY]: { boards: [B1] },
        "2026-12-01": { boards: 3 },
        nope: { boards: [] },
      }),
    );
    expect(loadMatchDays()).toEqual({ [DAY]: { boards: [B1] } });
  });

  it("keeps only the latest days", () => {
    for (let d = 1; d <= DAYS_KEPT + 1; d++) {
      rememberMatchDay(`2026-10-${String(d).padStart(2, "0")}`, [B1]);
    }
    const days = Object.keys(loadMatchDays());
    expect(days).toHaveLength(DAYS_KEPT);
    expect(days).not.toContain("2026-10-01");
  });

  it("is done once all three boards are locked", () => {
    expect(matchDayDone(null)).toBe(false);
    expect(matchDayDone({ boards: [B1, B2] })).toBe(false);
    expect(matchDayDone({ boards: [B1, B2, B3] })).toBe(true);
  });
});

describe("picking a day back up", () => {
  const dealt = [B1, B2, B3].map((b) => ({ continent: "Europe" as const, ids: [...b.ids] }));

  it("keeps the boards that match the day's deal, in order", () => {
    expect(resumeMatch(dealt, undefined)).toEqual([]);
    expect(resumeMatch(dealt, [B1, B2])).toEqual([B1, B2]);
  });

  it("stops at a board the day didn't deal in its place", () => {
    expect(resumeMatch(dealt, [B2])).toEqual([]);
    const reordered = { ...B2, ids: ["g", "f", "h", "i", "j"] };
    expect(resumeMatch(dealt, [B1, reordered, B3])).toEqual([B1]);
    expect(resumeMatch(dealt.slice(0, 1), [B1, B2])).toEqual([B1]);
  });
});

function record(id: string, at: [number, number], pin: [number, number]): GameRecord {
  return {
    photo: {
      id,
      imageUrl: `https://upload.wikimedia.org/${id}.jpg`,
      lat: at[0],
      lng: at[1],
      place: id.toUpperCase(),
      country: "SE",
      credit: { author: "A", license: "CC BY 4.0", sourceUrl: "https://c" },
    },
    atlas: { lat: pin[0], lng: pin[1], confidence: 0.5, topCountries: [], clues: [] },
  };
}

describe("settling a kept day", () => {
  // Atlas pins each photo of B1 on its own place.
  const spots: [number, number][] = [
    [59, 18],
    [41, 12],
    [38, -9],
    [52, 21],
    [48, 2],
  ];
  const recs = B1.ids.map((id, i) => record(id, spots[i], spots[i]));

  it("works out Atlas's pairs again from its pins once the board's records arrive", () => {
    const records = new Map(recs.map((r) => [r.photo.id, r]));
    const [settled, loading] = settleMatch([B1, B2], records);
    expect(settled.atlas).toEqual(atlasPairs(recs));
    expect(settled.atlas).toEqual(same(B1.ids));
    expect(settled.pairs).toEqual(B1.pairs);
    // B2's photos haven't arrived: it keeps what it was read back with.
    expect(loading).toBe(B2);
  });

  it("waits for a board's last record", () => {
    const records = new Map(recs.slice(0, 4).map((r) => [r.photo.id, r]));
    expect(settleMatch([B1], records)).toEqual([B1]);
  });
});

describe("the share", () => {
  it("counts pairs both sides and squares each board, naming no place", () => {
    expect(matchTotals([B1, B2, B3])).toEqual({ total: 11, atlas: 11 });
    expect(matchSquares(B2)).toBe("🟥🟥🟩🟩🟩");
    const text = matchDailyShare(
      DAY,
      [B1, B2, B3],
      "https://example.com/whereabout/match-up/daily?x=1",
    );
    expect(text).toBe(
      [
        "Whereabout · Match up · 2026-11-30",
        "🧩 11 of 15 pairs · Atlas 11",
        "🟩🟩🟩🟩🟩",
        "🟥🟥🟩🟩🟩",
        "🟥🟥🟩🟩🟩",
        "https://example.com/whereabout/match-up/daily",
      ].join("\n"),
    );
  });
});
