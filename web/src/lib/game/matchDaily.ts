/**
 * Today's Match up: three boards a day, dealt from the UTC date by the seeded random the other
 * daily games use (its own seed, apart from theirs), so friends pair the same five photos with
 * the same five places on each board.
 *
 * One try a day: the boards are kept as each one locks (./dailyRuns.ts), so a reload picks up at
 * the next board not yet locked and a day with all three locked shows its result instead of
 * dealing again. It never touches the free game's best, and the share line is counts and a
 * square per pair, so it spoils no place.
 *
 * A kept board is read back only when its pairs are a whole pairing of its own five photos, and
 * only while its photos are the ones the day deals in that place, so a stored day can't skip a
 * board or claim one it wasn't dealt. Whether a pair is right needs no record (a photo is paired
 * with its own place), and once a board's records arrive Atlas's pairs are worked out again from
 * its pins (`settleMatch`), so they never come from storage on the result.
 */

import { hashSeed, mulberry32 } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import type { GameRecord } from "./deck";
import {
  BOARD,
  BOARDS,
  atlasPairs,
  dealMatch,
  rightPairs,
  type LockedBoard,
  type MatchBoard,
  type Pairs,
} from "./matchUp";

export const MATCH_DAILY_KEY = "whereabout:match-up-daily";

/** One day's game: the boards locked so far, in the order dealt. */
export interface MatchDay {
  boards: readonly LockedBoard[];
}

/** The seed of `day`'s game. */
export function dailyMatchSeed(day: string): number {
  return hashSeed(`whereabout:match-up:${day}`);
}

/** The day's boards: the same for everyone on `day` with the same photos to deal. */
export function dailyMatchBoards(
  pool: Readonly<Record<string, string>>,
  day: string,
): MatchBoard[] {
  return dealMatch(pool, mulberry32(dailyMatchSeed(day)));
}

/** Whether `value` pairs each of `ids` with one of `ids`, no place twice. */
function isPairing(value: unknown, ids: readonly string[]): value is Pairs {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  if (entries.length !== ids.length) return false;
  if (!entries.every(([photo, place]) => ids.includes(photo) && ids.includes(place as string))) {
    return false;
  }
  return new Set(entries.map(([, place]) => place)).size === ids.length;
}

function parseBoard(value: unknown): LockedBoard | null {
  if (typeof value !== "object" || value === null) return null;
  const { ids, pairs, atlas } = value as Record<string, unknown>;
  if (!Array.isArray(ids) || ids.length !== BOARD) return null;
  if (!ids.every((id) => typeof id === "string" && id !== "")) return null;
  if (new Set(ids).size !== BOARD) return null;
  if (!isPairing(pairs, ids) || !isPairing(atlas, ids)) return null;
  return { ids: [...(ids as string[])], pairs: { ...pairs }, atlas: { ...atlas } };
}

/** A stored day read back only in the shape `rememberMatchDay` writes, else null. */
export function parseMatchDay(value: unknown): MatchDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { boards: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > BOARDS) return null;
  const boards = raw.map(parseBoard);
  if (!boards.every((b) => b !== null)) return null;
  // No photo on two boards.
  const ids = boards.flatMap((b) => b!.ids);
  if (new Set(ids).size !== ids.length) return null;
  return { boards: boards as LockedBoard[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadMatchDays(): Record<string, MatchDay> {
  return loadKeptDays(MATCH_DAILY_KEY, parseMatchDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadMatchDay(day: string): MatchDay | null {
  return loadMatchDays()[day] ?? null;
}

/** Keep `boards` as the game for `day`, written in the shape `parseMatchDay` reads. */
export function rememberMatchDay(day: string, boards: readonly LockedBoard[]): void {
  const entry: MatchDay = {
    boards: boards.map(({ ids, pairs, atlas }) => ({
      ids: [...ids],
      pairs: { ...pairs },
      atlas: { ...atlas },
    })),
  };
  rememberKeptDay(MATCH_DAILY_KEY, day, entry, parseMatchDay);
}

/** Whether all of the day's boards have been locked. */
export function matchDayDone(entry: MatchDay | null): boolean {
  return entry !== null && entry.boards.length >= BOARDS;
}

/**
 * The kept boards a day's game picks back up from: the first of `kept`, for as long as each
 * holds the same photos in the same order as the board the day deals in its place. A board that
 * doesn't (the photos to deal changed since) ends it, so that board and the rest are played.
 */
export function resumeMatch(
  dealt: readonly MatchBoard[],
  kept: readonly LockedBoard[] | undefined,
): LockedBoard[] {
  const out: LockedBoard[] = [];
  for (const [i, board] of (kept ?? []).entries()) {
    const ids = dealt[i]?.ids;
    if (!ids || ids.length !== board.ids.length || ids.some((id, k) => id !== board.ids[k])) break;
    out.push(board);
  }
  return out;
}

/**
 * Each kept board with Atlas's pairs worked out again from its photos' records, once all five
 * have arrived; a board still loading keeps the pairs it was read back with.
 */
export function settleMatch(
  boards: readonly LockedBoard[],
  records: ReadonlyMap<string, GameRecord>,
): LockedBoard[] {
  return boards.map((b) => {
    const recs = b.ids.map((id) => records.get(id));
    if (!recs.every((r): r is GameRecord => r !== undefined && r.atlas !== null)) return b;
    return { ...b, atlas: atlasPairs(recs) };
  });
}

/** Right pairs over `boards`, yours and Atlas's. */
export function matchTotals(boards: readonly LockedBoard[]): { total: number; atlas: number } {
  return boards.reduce(
    (t, b) => ({ total: t.total + rightPairs(b.pairs), atlas: t.atlas + rightPairs(b.atlas) }),
    { total: 0, atlas: 0 },
  );
}

/** A board in the share: a square per photo in the order shown, 🟩 right and 🟥 wrong. */
export function matchSquares(board: LockedBoard): string {
  return board.ids.map((id) => (board.pairs[id] === id ? "🟩" : "🟥")).join("");
}

/**
 * The share line: the day, your pairs beside Atlas's and a row of squares a board. Counts and
 * colours only, so it never names a place or says which photo went where.
 */
export function matchDailyShare(day: string, boards: readonly LockedBoard[], href: string): string {
  const { total, atlas } = matchTotals(boards);
  return [
    `Whereabout · Match up · ${day}`,
    `🧩 ${total} of ${boards.length * BOARD} pairs · Atlas ${atlas}`,
    ...boards.map(matchSquares),
    dailyRunUrl(href),
  ].join("\n");
}
