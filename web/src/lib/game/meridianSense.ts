/**
 * Your sense of the meridian, for Your map: over every East or west? call, how often you put each
 * side of Greenwich right beside Atlas, and which way your misses lean.
 *
 * Every call is kept once, as it is made (`keepMeridianCall`): free runs, runs near Greenwich and
 * today's run alike, so a reload adds nothing (a call is never made twice). A call is kept as three
 * side numbers, 0 for west and 1 for east: the photo's own side, yours, and the side Atlas's pin
 * lay on (null when it never pinned the photo). Never a photo, an id, a place or a longitude, and
 * the newest calls stay when the log is full, so the read follows recent play.
 *
 * The tallies and their words are latitude's (`latSense.ts`): the same three numbers, read the
 * same way.
 */

import { MERIDIAN_SIDES, type EastWestResult, type MeridianSide } from "./eastWest";
import { latSenseTotals, type LatTally } from "./latSense";

export const MERIDIAN_CALLS_KEY = "whereabout:meridian-calls";

/** How many calls are kept; the newest stay when it overflows. */
export const MAX_MERIDIAN_LOG = 400;

/** One call as Your map keeps it: sides as numbers, 0 west and 1 east. */
export interface MeridianCallLog {
  truth: number;
  pick: number;
  /** The side Atlas's pin lay on, or null when it sat the photo out. */
  atlas: number | null;
}

const isSide = (v: unknown): v is number => v === 0 || v === 1;

function parseCall(value: unknown): MeridianCallLog | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { truth, pick, atlas } = value as Record<string, unknown>;
  if (!isSide(truth) || !isSide(pick) || (atlas !== null && !isSide(atlas))) return null;
  return { truth, pick, atlas };
}

/** A judged call as the log keeps it. */
export function meridianCallLog(result: EastWestResult): MeridianCallLog {
  return {
    truth: MERIDIAN_SIDES.indexOf(result.truth),
    pick: MERIDIAN_SIDES.indexOf(result.picked),
    atlas: result.atlas === null ? null : MERIDIAN_SIDES.indexOf(result.atlas),
  };
}

/** The log with one more call, newest last. Pure: returns a new array. */
export function noteMeridianCall(
  log: readonly MeridianCallLog[],
  call: MeridianCallLog,
  max = MAX_MERIDIAN_LOG,
): MeridianCallLog[] {
  const next = [...log, call];
  return next.slice(Math.max(0, next.length - max));
}

/** What storage held, keeping the well-formed calls (the newest, up to the cap). */
export function parseMeridianCalls(value: unknown): MeridianCallLog[] {
  if (!Array.isArray(value)) return [];
  const log = value.map(parseCall).filter((c): c is MeridianCallLog => c !== null);
  return log.slice(Math.max(0, log.length - MAX_MERIDIAN_LOG));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The calls kept in this browser, oldest first. */
export function loadMeridianCalls(): MeridianCallLog[] {
  try {
    const raw = storage()?.getItem(MERIDIAN_CALLS_KEY);
    return raw ? parseMeridianCalls(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Keep one call. Best effort: storage that refuses it changes nothing. */
export function keepMeridianCall(result: EastWestResult): void {
  try {
    storage()?.setItem(
      MERIDIAN_CALLS_KEY,
      JSON.stringify(noteMeridianCall(loadMeridianCalls(), meridianCallLog(result))),
    );
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/** Each side with the calls whose photo was on it, west first; a side with none yet is left out. */
export function meridianSenseSides(
  log: readonly MeridianCallLog[],
): { side: MeridianSide; tally: LatTally }[] {
  return MERIDIAN_SIDES.map((side, i) => ({
    side,
    tally: latSenseTotals(log.filter((c) => c.truth === i)),
  })).filter(({ tally }) => tally.calls > 0);
}

/** Your misses by the side you called: an eastern photo called west, or a western one east. */
export interface MeridianLean {
  west: number;
  east: number;
}

export function meridianLean(log: readonly MeridianCallLog[]): MeridianLean {
  return {
    west: log.filter((c) => c.pick === 0 && c.truth === 1).length,
    east: log.filter((c) => c.pick === 1 && c.truth === 0).length,
  };
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Who tells east from west better over the photos Atlas pinned. Null when it pinned none. */
export function meridianSenseVerdict(t: LatTally): string | null {
  if (t.atlasPlayed === 0) return null;
  const over =
    t.atlasPlayed === t.calls
      ? "On the same photos"
      : `On the ${count(t.atlasPlayed, "photo")} Atlas pinned`;
  const score = `you put ${t.rightWhereAtlas} right to Atlas's ${t.atlasRight}`;
  if (t.rightWhereAtlas > t.atlasRight) return `${over} ${score}: you tell east from west better.`;
  if (t.rightWhereAtlas < t.atlasRight) {
    return `${over} ${score}: Atlas still tells them apart better.`;
  }
  return `${over} ${score}: level with Atlas.`;
}

/**
 * Which way the misses lean, or null with none: "Of your 5 misses, 4 called an eastern photo west
 * and 1 a western photo east: you lean west."
 */
export function meridianLeanLine(l: MeridianLean): string | null {
  const misses = l.west + l.east;
  if (misses === 0) return null;
  const head = `Of your ${count(misses, "miss", "misses")}, ${l.west} called an eastern photo west and ${l.east} a western photo east`;
  if (l.west > l.east) return `${head}: you lean west.`;
  if (l.east > l.west) return `${head}: you lean east.`;
  return `${head}: no lean either way.`;
}

/**
 * The side to practise, or null before any miss: the side whose photos you miss most, ties to the
 * one you get right least often, then west.
 */
export function meridianPracticeSide(log: readonly MeridianCallLog[]): MeridianSide | null {
  const missed = (i: number) => log.filter((c) => c.truth === i && c.pick !== i).length;
  const rate = (i: number) => {
    const of = log.filter((c) => c.truth === i);
    return of.length === 0 ? 1 : of.filter((c) => c.pick === i).length / of.length;
  };
  const [first] = [0, 1]
    .filter((i) => missed(i) > 0)
    .sort((a, b) => missed(b) - missed(a) || rate(a) - rate(b) || a - b);
  return first === undefined ? null : MERIDIAN_SIDES[first];
}

/** A side in a sentence: "photos west of Greenwich". */
export const meridianSideWords = (side: MeridianSide) => `photos ${side} of Greenwich`;
