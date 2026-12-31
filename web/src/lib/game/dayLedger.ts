/**
 * The day ledger: each day's count and its calls against Atlas, kept after the games forget the
 * day. Every daily game keeps only its last `ARCHIVE_DAYS` days, so by the first week of a new
 * month the start of last month is already gone and its lines would count only part of it. Today
 * copies the days it can still read into this ledger on every visit, and reads last month back
 * from it.
 *
 * Only what the month lines need is kept: the games finished, the games dealt, and who took each
 * game that can be called. A day the games still keep always wins over the ledger, which only
 * fills in the days before them. Days older than `LEDGER_DAYS` are dropped. It lives in
 * localStorage under `DAY_LEDGER_KEY`, best effort: when storage is blocked, Today reads only the
 * days the games keep, as before.
 */

import { daysBetween } from "@/lib/playerRecord";

import { type AtlasCall, type DayTally, TODAY_GAMES, type TodayGameId, type Versus } from "./today";

export const DAY_LEDGER_KEY = "whereabout:day-ledger";

/** How many days back the ledger keeps, today included: a year and a little over. */
export const LEDGER_DAYS = 400;

/** One day as the ledger keeps it. */
export interface LedgerDay {
  done: number;
  of: number;
  /** Who took each game finished that day that can be called. */
  calls: Partial<Record<TodayGameId, AtlasCall>>;
}

/** Days by date ("2026-12-01"). */
export type DayLedger = Readonly<Record<string, LedgerDay>>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const CALLS: readonly string[] = ["you", "atlas", "level"];
const GAME_IDS = new Set<string>(TODAY_GAMES.map((g) => g.id));

function count(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0;
}

/** A stored ledger, with anything malformed dropped day by day; an empty one for bad JSON. */
export function parseDayLedger(raw: string | null): DayLedger {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return {};
  const ledger: Record<string, LedgerDay> = {};
  for (const [day, entry] of Object.entries(data)) {
    if (!DAY.test(day) || !entry || typeof entry !== "object") continue;
    const { done, of, calls } = entry as Record<string, unknown>;
    if (!count(done) || !count(of) || done > of) continue;
    const kept: Partial<Record<TodayGameId, AtlasCall>> = {};
    if (calls && typeof calls === "object" && !Array.isArray(calls)) {
      for (const [id, call] of Object.entries(calls)) {
        if (GAME_IDS.has(id) && typeof call === "string" && CALLS.includes(call)) {
          kept[id as TodayGameId] = call as AtlasCall;
        }
      }
    }
    ledger[day] = { done, of, calls: kept };
  }
  return ledger;
}

/**
 * The ledger with the days the games still keep copied in: a day with a game finished replaces
 * the ledger's own copy, and days older than `LEDGER_DAYS` before `today` are dropped.
 */
export function mergeDayLedger(
  ledger: DayLedger,
  tallies: readonly DayTally[],
  today: string,
): DayLedger {
  const next: Record<string, LedgerDay> = {};
  for (const [day, entry] of Object.entries(ledger)) {
    if (day <= today && daysBetween(day, today) < LEDGER_DAYS) next[day] = entry;
  }
  for (const t of tallies) {
    if (t.done === 0 || t.day > today) continue;
    const calls: Partial<Record<TodayGameId, AtlasCall>> = {};
    for (const [id, v] of Object.entries(t.versus ?? {})) calls[id as TodayGameId] = v.call;
    next[t.day] = { done: t.done, of: t.of, calls };
  }
  return next;
}

/**
 * The days the games keep (newest first), followed by the ledger's older days, newest first, as
 * tallies. A ledger day carries no list of games finished and no game's own numbers, only its
 * calls, which is all the month lines read.
 */
export function withLedger(tallies: readonly DayTally[], ledger: DayLedger): DayTally[] {
  const oldest = tallies.reduce<string | null>(
    (min, t) => (min === null || t.day < min ? t.day : min),
    null,
  );
  const older = Object.keys(ledger)
    .filter((day) => oldest === null || day < oldest)
    .sort()
    .reverse()
    .map((day): DayTally => {
      const { done, of, calls } = ledger[day];
      const versus: Partial<Record<TodayGameId, Versus>> = {};
      for (const [id, call] of Object.entries(calls)) {
        versus[id as TodayGameId] = { you: 0, atlas: 0, unit: "", call: call as AtlasCall };
      }
      return { day, done, of, versus };
    });
  return [...tallies, ...older];
}

/** Minimal storage surface, so tests can pass a fake (including one that throws). */
export type LedgerStore = Pick<Storage, "getItem" | "setItem">;

function browserStore(): LedgerStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // Touching localStorage itself can throw when storage is blocked.
  }
}

/**
 * Copy the days the games keep into the stored ledger (saved best effort) and return the tallies
 * with the ledger's older days after them (`withLedger`).
 */
export function keepDays(
  tallies: readonly DayTally[],
  today: string,
  store: LedgerStore | null = browserStore(),
): DayTally[] {
  let stored: DayLedger = {};
  try {
    stored = parseDayLedger(store?.getItem(DAY_LEDGER_KEY) ?? null);
  } catch {
    // Blocked storage: only this visit's days.
  }
  const next = mergeDayLedger(stored, tallies, today);
  try {
    store?.setItem(DAY_LEDGER_KEY, JSON.stringify(next));
  } catch {
    // Quota or privacy mode: the lines still read the days the games keep.
  }
  return withLedger(tallies, next);
}
