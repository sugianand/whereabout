/**
 * Your Match up mix-ups: the countries you paired wrong most often against each other, beside how
 * often Atlas's pins mixed up the same two on the same boards, for Your map.
 *
 * Every board is kept once, as it locks (`keepMatchBoard`): free games, friends' challenges and
 * today's game alike, so a reload adds nothing (a locked board is never locked again). A board is
 * kept as its five photos' countries in the order shown and both pairings as positions: `you[i]`
 * is the position of the photo whose place photo `i` was given, so `you[i] === i` is a right
 * pair. Only country codes and positions are kept, never a photo, and the newest boards stay when
 * the log is full, so the list follows recent play.
 *
 * A board's five photos come from five different countries, so a wrong pair always names two of
 * them: photo `i` given the place of photo `j` mixes up countries `i` and `j`. Two countries count
 * as mixed up once on a board when either was given the other's place (a swap is one mix-up, not
 * two), out of the boards both were on, and the same is read from Atlas's pairing of that board.
 * Countries rather than places, because a place is one photo and rarely comes back, while Sweden
 * and Norway meet on board after board.
 */

import { countryName } from "@/lib/countries";

import { BOARD, type LockedBoard } from "./matchUp";

export const MATCH_BOARDS_KEY = "whereabout:match-up-boards";

/** How many boards are kept; the newest stay when it overflows. */
export const MAX_MATCH_BOARDS = 200;
/** How many mixed-up pairs Your map lists. */
export const TOP_MATCH_MIX_UPS = 5;

/** One locked board: its countries in the order shown, and both sides' pairings as positions. */
export interface MatchBoardLog {
  countries: readonly string[];
  you: readonly number[];
  atlas: readonly number[];
}

function isPositions(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === BOARD &&
    value.every((v) => Number.isInteger(v) && v >= 0 && v < BOARD) &&
    new Set(value).size === BOARD
  );
}

function isCountries(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length === BOARD &&
    value.every((c) => typeof c === "string" && /^[A-Z]{2}$/.test(c)) &&
    new Set(value).size === BOARD
  );
}

function parseBoard(value: unknown): MatchBoardLog | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { countries, you, atlas } = value as Record<string, unknown>;
  if (!isCountries(countries) || !isPositions(you) || !isPositions(atlas)) return null;
  return { countries: [...countries], you: [...you], atlas: [...atlas] };
}

/**
 * A locked board as the log keeps it, its photos' countries read from `pool` (the photos Match up
 * deals, by country). Null when a photo isn't in the pool, two share a country (a forged link
 * can carry such a board) or a pairing isn't a whole pairing of the board's own photos.
 */
export function matchBoardLog(
  board: LockedBoard,
  pool: Readonly<Record<string, string>>,
): MatchBoardLog | null {
  const { ids, pairs, atlas } = board;
  const positions = (p: Readonly<Record<string, string>>) => ids.map((id) => ids.indexOf(p[id]));
  return parseBoard({
    countries: ids.map((id) => pool[id]?.toUpperCase()),
    you: positions(pairs),
    atlas: positions(atlas),
  });
}

/** The log with one more board, newest last. Pure: returns a new array. */
export function noteMatchBoard(
  log: readonly MatchBoardLog[],
  board: MatchBoardLog,
  max = MAX_MATCH_BOARDS,
): MatchBoardLog[] {
  const next = [...log, board];
  return next.slice(Math.max(0, next.length - max));
}

/** What storage held, keeping the well-formed boards (the newest, up to the cap). */
export function parseMatchBoards(value: unknown): MatchBoardLog[] {
  if (!Array.isArray(value)) return [];
  const log = value.map(parseBoard).filter((b): b is MatchBoardLog => b !== null);
  return log.slice(Math.max(0, log.length - MAX_MATCH_BOARDS));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The boards kept in this browser, oldest first. */
export function loadMatchBoards(): MatchBoardLog[] {
  try {
    const raw = storage()?.getItem(MATCH_BOARDS_KEY);
    return raw ? parseMatchBoards(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Keep one locked board. Best effort: a board that can't be read, or storage that refuses it, changes nothing. */
export function keepMatchBoard(board: LockedBoard, pool: Readonly<Record<string, string>>): void {
  const entry = matchBoardLog(board, pool);
  if (!entry) return;
  try {
    storage()?.setItem(MATCH_BOARDS_KEY, JSON.stringify(noteMatchBoard(loadMatchBoards(), entry)));
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/** Two countries that met on boards: how many, and on how many each side mixed them up. */
export interface MatchMixUp {
  /** The two countries' codes, in code order. */
  a: string;
  b: string;
  /** Boards both were on. */
  boards: number;
  /** Of those, the boards you mixed them up on, and Atlas's pins. */
  you: number;
  atlas: number;
}

/** The pairs of countries a pairing mixes up, each once, as "AA|BB" in code order. */
function mixedOn(countries: readonly string[], pairing: readonly number[]): Set<string> {
  const out = new Set<string>();
  for (const [i, j] of pairing.entries()) {
    if (i !== j) out.add([countries[i], countries[j]].sort().join("|"));
  }
  return out;
}

/**
 * The countries you mixed up, most boards first; on a tie the higher share of the boards both
 * were on, then the fewer Atlas mixed up (a pair that fools you but not Atlas first), then by
 * code, so the list reads the same every time. Only pairs you mixed up at least once; at most
 * `top`.
 */
export function matchMixUps(log: readonly MatchBoardLog[], top = TOP_MATCH_MIX_UPS): MatchMixUp[] {
  const by = new Map<string, MatchMixUp>();
  for (const { countries, you, atlas } of log) {
    const yours = mixedOn(countries, you);
    const atlases = mixedOn(countries, atlas);
    for (let i = 0; i < countries.length; i++) {
      for (let j = i + 1; j < countries.length; j++) {
        const [a, b] = [countries[i], countries[j]].sort();
        const key = `${a}|${b}`;
        const entry = by.get(key) ?? by.set(key, { a, b, boards: 0, you: 0, atlas: 0 }).get(key)!;
        entry.boards += 1;
        if (yours.has(key)) entry.you += 1;
        if (atlases.has(key)) entry.atlas += 1;
      }
    }
  }
  return [...by.values()]
    .filter((m) => m.you > 0)
    .sort(
      (x, y) =>
        y.you - x.you ||
        y.you / y.boards - x.you / x.boards ||
        x.atlas - y.atlas ||
        x.a.localeCompare(y.a) ||
        x.b.localeCompare(y.b),
    )
    .slice(0, top);
}

/** Right pairs over the log, yours and Atlas's, out of `pairs`. */
export function matchLogTotals(log: readonly MatchBoardLog[]): {
  boards: number;
  pairs: number;
  you: number;
  atlas: number;
} {
  const right = (p: readonly number[]) => p.filter((j, i) => i === j).length;
  return {
    boards: log.length,
    pairs: log.length * BOARD,
    you: log.reduce((n, b) => n + right(b.you), 0),
    atlas: log.reduce((n, b) => n + right(b.atlas), 0),
  };
}

const count = (n: number) => n.toLocaleString("en-US");

/** "Sweden and Norway", by the browser's own names, in code order. */
export function mixUpNames(m: MatchMixUp): string {
  return `${countryName(m.a)} and ${countryName(m.b)}`;
}

/** "You mixed them up on 3 of 4 boards they were both on; Atlas's pins did on 1." */
export function matchMixUpLine(m: MatchMixUp): string {
  const boards = `${count(m.you)} of ${count(m.boards)} board${m.boards === 1 ? "" : "s"} they were both on`;
  const atlas =
    m.atlas === 0
      ? "Atlas's pins never did"
      : m.atlas === m.boards
        ? `Atlas's pins did on every one`
        : `Atlas's pins did on ${count(m.atlas)}`;
  return `You mixed them up on ${boards}; ${atlas}.`;
}

/** "Over 6 boards you paired 22 of 30 right; Atlas's pins, 25." */
export function matchLogLine(log: readonly MatchBoardLog[]): string {
  const t = matchLogTotals(log);
  return `Over ${count(t.boards)} board${t.boards === 1 ? "" : "s"} you paired ${count(t.you)} of ${count(t.pairs)} right; Atlas's pins, ${count(t.atlas)}.`;
}
