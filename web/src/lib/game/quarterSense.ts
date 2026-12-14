/**
 * Your sense of the quarters, for Your map: over every Four corners call, how often you put each
 * quarter of the globe right beside Atlas, and which line your misses cross most.
 *
 * Every call is kept once, as it is made (`keepQuarterCall`): free runs, runs near the cross and
 * today's run alike, so a reload adds nothing (a call is never made twice). A call is kept as three
 * quarter numbers, 0 to 3 in `CORNERS` order (north-west, north-east, south-west, south-east): the
 * photo's own quarter, yours, and the quarter Atlas's pin lay in (null when it never pinned the
 * photo). Never a photo, an id, a place or a coordinate, and the newest calls stay when the log is
 * full, so the read follows recent play.
 *
 * The tallies and their words are latitude's (`latSense.ts`): the same three numbers, read the
 * same way.
 */

import {
  CORNER_NAME,
  CORNERS,
  linesCrossed,
  type Corner,
  type FourCornersResult,
} from "./fourCorners";
import { latSenseTotals, type LatTally } from "./latSense";

export const QUARTER_CALLS_KEY = "whereabout:quarter-calls";

/** How many calls are kept; the newest stay when it overflows. */
export const MAX_QUARTER_LOG = 400;

/** One call as Your map keeps it: quarters as their index in `CORNERS`. */
export interface QuarterCallLog {
  truth: number;
  pick: number;
  /** The quarter Atlas's pin lay in, or null when it sat the photo out. */
  atlas: number | null;
}

const isQuarter = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v < CORNERS.length;

function parseCall(value: unknown): QuarterCallLog | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { truth, pick, atlas } = value as Record<string, unknown>;
  if (!isQuarter(truth) || !isQuarter(pick) || (atlas !== null && !isQuarter(atlas))) return null;
  return { truth, pick, atlas };
}

/** A judged call as the log keeps it. */
export function quarterCallLog(result: FourCornersResult): QuarterCallLog {
  return {
    truth: CORNERS.indexOf(result.truth),
    pick: CORNERS.indexOf(result.picked),
    atlas: result.atlas === null ? null : CORNERS.indexOf(result.atlas),
  };
}

/** The log with one more call, newest last. Pure: returns a new array. */
export function noteQuarterCall(
  log: readonly QuarterCallLog[],
  call: QuarterCallLog,
  max = MAX_QUARTER_LOG,
): QuarterCallLog[] {
  const next = [...log, call];
  return next.slice(Math.max(0, next.length - max));
}

/** What storage held, keeping the well-formed calls (the newest, up to the cap). */
export function parseQuarterCalls(value: unknown): QuarterCallLog[] {
  if (!Array.isArray(value)) return [];
  const log = value.map(parseCall).filter((c): c is QuarterCallLog => c !== null);
  return log.slice(Math.max(0, log.length - MAX_QUARTER_LOG));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The calls kept in this browser, oldest first. */
export function loadQuarterCalls(): QuarterCallLog[] {
  try {
    const raw = storage()?.getItem(QUARTER_CALLS_KEY);
    return raw ? parseQuarterCalls(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Keep one call. Best effort: storage that refuses it changes nothing. */
export function keepQuarterCall(result: FourCornersResult): void {
  try {
    storage()?.setItem(
      QUARTER_CALLS_KEY,
      JSON.stringify(noteQuarterCall(loadQuarterCalls(), quarterCallLog(result))),
    );
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/**
 * Each quarter with the calls whose photo was in it, in `CORNERS` order (as they sit on a map); a
 * quarter with none yet is left out.
 */
export function quarterSenseQuarters(
  log: readonly QuarterCallLog[],
): { corner: Corner; tally: LatTally }[] {
  return CORNERS.map((corner, i) => ({
    corner,
    tally: latSenseTotals(log.filter((c) => c.truth === i)),
  })).filter(({ tally }) => tally.calls > 0);
}

/**
 * Your misses by the line they crossed: the equator (called north for a southern photo, or the
 * other way) and the meridian (Greenwich or the 180th). A miss into the opposite quarter crossed
 * both, so `both` is counted within each of the other two as well.
 */
export interface QuarterMisses {
  misses: number;
  equator: number;
  meridian: number;
  both: number;
}

export function quarterMisses(log: readonly QuarterCallLog[]): QuarterMisses {
  const out: QuarterMisses = { misses: 0, equator: 0, meridian: 0, both: 0 };
  for (const c of log) {
    if (c.pick === c.truth) continue;
    const lines = linesCrossed(CORNERS[c.pick], CORNERS[c.truth]);
    out.misses += 1;
    if (lines.includes("equator")) out.equator += 1;
    if (lines.includes("meridian")) out.meridian += 1;
    if (lines.length === 2) out.both += 1;
  }
  return out;
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Who tells the quarters apart better over the photos Atlas pinned. Null when it pinned none. */
export function quarterSenseVerdict(t: LatTally): string | null {
  if (t.atlasPlayed === 0) return null;
  const over =
    t.atlasPlayed === t.calls
      ? "On the same photos"
      : `On the ${count(t.atlasPlayed, "photo")} Atlas pinned`;
  const score = `you put ${t.rightWhereAtlas} right to Atlas's ${t.atlasRight}`;
  if (t.rightWhereAtlas > t.atlasRight) return `${over} ${score}: you read the quarters better.`;
  if (t.rightWhereAtlas < t.atlasRight) {
    return `${over} ${score}: Atlas still reads them better.`;
  }
  return `${over} ${score}: level with Atlas.`;
}

/**
 * Which line the misses cross most, or null with none: "Of your 5 misses, 4 crossed the equator
 * and 2 the meridian (1 crossed both): the equator trips you most."
 */
export function quarterMissesLine(m: QuarterMisses): string | null {
  if (m.misses === 0) return null;
  const both = m.both === 0 ? "" : ` (${m.both} crossed both)`;
  const head = `Of your ${count(m.misses, "miss", "misses")}, ${m.equator} crossed the equator and ${m.meridian} the meridian${both}`;
  if (m.equator > m.meridian) return `${head}: the equator trips you most.`;
  if (m.meridian > m.equator) return `${head}: the meridian trips you most.`;
  return `${head}: neither line more than the other.`;
}

/**
 * The quarter to practise, or null before any miss: the quarter whose photos you miss most, ties to
 * the one you get right least often, then the first in `CORNERS` order.
 */
export function quarterPracticeCorner(log: readonly QuarterCallLog[]): Corner | null {
  const missed = (i: number) => log.filter((c) => c.truth === i && c.pick !== i).length;
  const rate = (i: number) => {
    const of = log.filter((c) => c.truth === i);
    return of.length === 0 ? 1 : of.filter((c) => c.pick === i).length / of.length;
  };
  const [first] = [0, 1, 2, 3]
    .filter((i) => missed(i) > 0)
    .sort((a, b) => missed(b) - missed(a) || rate(a) - rate(b) || a - b);
  return first === undefined ? null : CORNERS[first];
}

/** A quarter in a sentence: "photos from the south-west". */
export const quarterWords = (corner: Corner) =>
  `photos from the ${CORNER_NAME[corner].toLowerCase()}`;
