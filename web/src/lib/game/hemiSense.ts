/**
 * Your sense of the hemispheres, for Your map: over every North or south? call, how often you put
 * each side of the equator right beside Atlas, and which way your misses lean.
 *
 * Every call is kept once, as it is made (`keepHemiCall`): free runs and today's run alike, so a
 * reload adds nothing (a call is never made twice). A call is kept as three side numbers, 0 for
 * north and 1 for south: the photo's own side, yours, and the side Atlas's pin lay on (null when it
 * never pinned the photo). Never a photo, an id, a place or a latitude, and the newest calls stay
 * when the log is full, so the read follows recent play.
 *
 * The tallies and their words are latitude's (`latSense.ts`): the same three numbers, read the
 * same way.
 */

import { HEMISPHERES, type Hemisphere, type HemisphereResult } from "./hemisphere";
import { latSenseTotals, type LatTally } from "./latSense";

export const HEMI_CALLS_KEY = "whereabout:hemisphere-calls";

/** How many calls are kept; the newest stay when it overflows. */
export const MAX_HEMI_LOG = 400;

/** One call as Your map keeps it: sides as numbers, 0 north and 1 south. */
export interface HemiCallLog {
  truth: number;
  pick: number;
  /** The side Atlas's pin lay on, or null when it sat the photo out. */
  atlas: number | null;
}

const isSide = (v: unknown): v is number => v === 0 || v === 1;

function parseCall(value: unknown): HemiCallLog | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { truth, pick, atlas } = value as Record<string, unknown>;
  if (!isSide(truth) || !isSide(pick) || (atlas !== null && !isSide(atlas))) return null;
  return { truth, pick, atlas };
}

/** A judged call as the log keeps it. */
export function hemiCallLog(result: HemisphereResult): HemiCallLog {
  return {
    truth: HEMISPHERES.indexOf(result.truth),
    pick: HEMISPHERES.indexOf(result.picked),
    atlas: result.atlas === null ? null : HEMISPHERES.indexOf(result.atlas),
  };
}

/** The log with one more call, newest last. Pure: returns a new array. */
export function noteHemiCall(
  log: readonly HemiCallLog[],
  call: HemiCallLog,
  max = MAX_HEMI_LOG,
): HemiCallLog[] {
  const next = [...log, call];
  return next.slice(Math.max(0, next.length - max));
}

/** What storage held, keeping the well-formed calls (the newest, up to the cap). */
export function parseHemiCalls(value: unknown): HemiCallLog[] {
  if (!Array.isArray(value)) return [];
  const log = value.map(parseCall).filter((c): c is HemiCallLog => c !== null);
  return log.slice(Math.max(0, log.length - MAX_HEMI_LOG));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The calls kept in this browser, oldest first. */
export function loadHemiCalls(): HemiCallLog[] {
  try {
    const raw = storage()?.getItem(HEMI_CALLS_KEY);
    return raw ? parseHemiCalls(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Keep one call. Best effort: storage that refuses it changes nothing. */
export function keepHemiCall(result: HemisphereResult): void {
  try {
    storage()?.setItem(
      HEMI_CALLS_KEY,
      JSON.stringify(noteHemiCall(loadHemiCalls(), hemiCallLog(result))),
    );
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/** Each side with the calls whose photo was on it, north first; a side with none yet is left out. */
export function hemiSenseSides(
  log: readonly HemiCallLog[],
): { side: Hemisphere; tally: LatTally }[] {
  return HEMISPHERES.map((side, i) => ({
    side,
    tally: latSenseTotals(log.filter((c) => c.truth === i)),
  })).filter(({ tally }) => tally.calls > 0);
}

/** Your misses by the side you called: a southern photo called north, or a northern one south. */
export interface HemiLean {
  north: number;
  south: number;
}

export function hemiLean(log: readonly HemiCallLog[]): HemiLean {
  return {
    north: log.filter((c) => c.pick === 0 && c.truth === 1).length,
    south: log.filter((c) => c.pick === 1 && c.truth === 0).length,
  };
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Who tells the hemispheres apart better over the photos Atlas pinned. Null when it pinned none. */
export function hemiSenseVerdict(t: LatTally): string | null {
  if (t.atlasPlayed === 0) return null;
  const over =
    t.atlasPlayed === t.calls
      ? "On the same photos"
      : `On the ${count(t.atlasPlayed, "photo")} Atlas pinned`;
  const score = `you put ${t.rightWhereAtlas} right to Atlas's ${t.atlasRight}`;
  if (t.rightWhereAtlas > t.atlasRight) {
    return `${over} ${score}: you tell the hemispheres apart better.`;
  }
  if (t.rightWhereAtlas < t.atlasRight) {
    return `${over} ${score}: Atlas still tells them apart better.`;
  }
  return `${over} ${score}: level with Atlas.`;
}

/**
 * Which way the misses lean, or null with none: "Of your 5 misses, 4 called a southern photo north
 * and 1 a northern photo south: you lean north."
 */
export function hemiLeanLine(l: HemiLean): string | null {
  const misses = l.north + l.south;
  if (misses === 0) return null;
  const head = `Of your ${count(misses, "miss", "misses")}, ${l.north} called a southern photo north and ${l.south} a northern photo south`;
  if (l.north > l.south) return `${head}: you lean north.`;
  if (l.south > l.north) return `${head}: you lean south.`;
  return `${head}: no lean either way.`;
}

/**
 * The side to practise, or null before any miss: the side whose photos you miss most, ties to the
 * one you get right least often, then north.
 */
export function hemiPracticeSide(log: readonly HemiCallLog[]): Hemisphere | null {
  const missed = (i: number) => log.filter((c) => c.truth === i && c.pick !== i).length;
  const rate = (i: number) => {
    const of = log.filter((c) => c.truth === i);
    return of.length === 0 ? 1 : of.filter((c) => c.pick === i).length / of.length;
  };
  const [first] = [0, 1]
    .filter((i) => missed(i) > 0)
    .sort((a, b) => missed(b) - missed(a) || rate(a) - rate(b) || a - b);
  return first === undefined ? null : HEMISPHERES[first];
}

/** A side in a sentence: "photos south of the equator". */
export const hemiSideWords = (side: Hemisphere) => `photos ${side} of the equator`;
