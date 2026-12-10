/**
 * Your sense of the sea, for Your map: over every How far to the sea? call, how often you put
 * each band right beside Atlas, and which way your misses lean, toward the coast or inland.
 *
 * Every call is kept once, as it is made (`keepSeaCall`): free games, friends' challenges and
 * today's game alike, so a reload adds nothing (a call is never made twice). A call is kept as
 * three band numbers, 0 for the coast to 3 for far inland: the photo's own band, yours, and the
 * band Atlas's pin lay in (null when it never pinned the photo). Never a photo, an id, a place or
 * a distance, and the newest calls stay when the log is full, so the read follows recent play.
 */

import { seededShuffle } from "./daily";
import {
  SEA_BANDS,
  SEA_NAME,
  SEA_PHOTOS,
  seaBand,
  type SeaBand,
  type SeaMap,
  type SeaResult,
} from "./toTheSea";

export const SEA_CALLS_KEY = "whereabout:sea-calls";

/** How many calls are kept; the newest stay when it overflows. */
export const MAX_SEA_LOG = 400;

/** One call as Your map keeps it: bands as numbers, 0 the coast to 3 far inland. */
export interface SeaCallLog {
  truth: number;
  pick: number;
  /** The band Atlas's pin lay in, or null when it sat the photo out. */
  atlas: number | null;
}

const isBand = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) < SEA_BANDS.length;

function parseCall(value: unknown): SeaCallLog | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { truth, pick, atlas } = value as Record<string, unknown>;
  if (!isBand(truth) || !isBand(pick) || (atlas !== null && !isBand(atlas))) return null;
  return { truth, pick, atlas };
}

/** A judged call as the log keeps it. */
export function seaCallLog(result: SeaResult): SeaCallLog {
  return {
    truth: SEA_BANDS.indexOf(result.truth),
    pick: SEA_BANDS.indexOf(result.picked),
    atlas: result.atlas === null ? null : SEA_BANDS.indexOf(result.atlas),
  };
}

/** The log with one more call, newest last. Pure: returns a new array. */
export function noteSeaCall(
  log: readonly SeaCallLog[],
  call: SeaCallLog,
  max = MAX_SEA_LOG,
): SeaCallLog[] {
  const next = [...log, call];
  return next.slice(Math.max(0, next.length - max));
}

/** What storage held, keeping the well-formed calls (the newest, up to the cap). */
export function parseSeaCalls(value: unknown): SeaCallLog[] {
  if (!Array.isArray(value)) return [];
  const log = value.map(parseCall).filter((c): c is SeaCallLog => c !== null);
  return log.slice(Math.max(0, log.length - MAX_SEA_LOG));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The calls kept in this browser, oldest first. */
export function loadSeaCalls(): SeaCallLog[] {
  try {
    const raw = storage()?.getItem(SEA_CALLS_KEY);
    return raw ? parseSeaCalls(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Keep one call. Best effort: storage that refuses it changes nothing. */
export function keepSeaCall(result: SeaResult): void {
  try {
    storage()?.setItem(
      SEA_CALLS_KEY,
      JSON.stringify(noteSeaCall(loadSeaCalls(), seaCallLog(result))),
    );
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/** Calls, yours right, the calls Atlas played, its right ones, and yours right on those. */
export interface SeaTally {
  calls: number;
  right: number;
  atlasPlayed: number;
  atlasRight: number;
  rightWhereAtlas: number;
}

const EMPTY: SeaTally = { calls: 0, right: 0, atlasPlayed: 0, atlasRight: 0, rightWhereAtlas: 0 };

function add(t: SeaTally, c: SeaCallLog): SeaTally {
  const right = c.pick === c.truth;
  return {
    calls: t.calls + 1,
    right: t.right + (right ? 1 : 0),
    atlasPlayed: t.atlasPlayed + (c.atlas !== null ? 1 : 0),
    atlasRight: t.atlasRight + (c.atlas === c.truth ? 1 : 0),
    rightWhereAtlas: t.rightWhereAtlas + (c.atlas !== null && right ? 1 : 0),
  };
}

/** Every call added up. */
export function seaSenseTotals(log: readonly SeaCallLog[]): SeaTally {
  return log.reduce(add, EMPTY);
}

/** Each band with the calls whose photo was in it, coast first; a band with none yet is left out. */
export function seaSenseBands(log: readonly SeaCallLog[]): { band: SeaBand; tally: SeaTally }[] {
  return SEA_BANDS.map((band, i) => ({
    band,
    tally: seaSenseTotals(log.filter((c) => c.truth === i)),
  })).filter(({ tally }) => tally.calls > 0);
}

/** Your misses by side: called nearer the coast than the photo was, or further inland. */
export interface SeaLean {
  coastward: number;
  inland: number;
}

export function seaLean(log: readonly SeaCallLog[]): SeaLean {
  return {
    coastward: log.filter((c) => c.pick < c.truth).length,
    inland: log.filter((c) => c.pick > c.truth).length,
  };
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const pct = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;
const sat = (n: number) => `Atlas sat ${n === 1 ? "it" : "them all"} out.`;

/** "Over 12 calls you put 7 right (58%); Atlas put 6 of the 10 it pinned right (60%)." */
export function seaSenseLine(t: SeaTally): string {
  const you = `Over ${count(t.calls, "call")} you put ${t.right} right (${pct(t.right, t.calls)})`;
  if (t.atlasPlayed === 0) return `${you}; ${sat(t.calls)}`;
  if (t.atlasPlayed === t.calls) {
    return `${you}; Atlas put ${t.atlasRight} right (${pct(t.atlasRight, t.atlasPlayed)}).`;
  }
  return `${you}; Atlas put ${t.atlasRight} of the ${t.atlasPlayed} it pinned right (${pct(t.atlasRight, t.atlasPlayed)}).`;
}

/** One band in words: "You 3 of 4 (75%), Atlas 2 of 3 (67%)." */
export function seaBandLine(t: SeaTally): string {
  const you = `You ${t.right} of ${t.calls} (${pct(t.right, t.calls)})`;
  if (t.atlasPlayed === 0) return `${you}; ${sat(t.calls)}`;
  return `${you}, Atlas ${t.atlasRight} of ${t.atlasPlayed} (${pct(t.atlasRight, t.atlasPlayed)}).`;
}

/** Who reads the sea better over the photos Atlas pinned. Null when it pinned none of them. */
export function seaSenseVerdict(t: SeaTally): string | null {
  if (t.atlasPlayed === 0) return null;
  const over =
    t.atlasPlayed === t.calls
      ? "On the same photos"
      : `On the ${count(t.atlasPlayed, "photo")} Atlas pinned`;
  const score = `you put ${t.rightWhereAtlas} right to Atlas's ${t.atlasRight}`;
  if (t.rightWhereAtlas > t.atlasRight) return `${over} ${score}: you read the sea better.`;
  if (t.rightWhereAtlas < t.atlasRight) return `${over} ${score}: Atlas still reads it better.`;
  return `${over} ${score}: level with Atlas.`;
}

/**
 * Which way the misses lean, or null with none: "Of your 5 misses, 4 called it nearer the coast
 * than it was and 1 further inland: you lean coastward."
 */
export function seaLeanLine(l: SeaLean): string | null {
  const misses = l.coastward + l.inland;
  if (misses === 0) return null;
  const head = `Of your ${count(misses, "miss", "misses")}, ${l.coastward} called it nearer the coast than it was and ${l.inland} further inland`;
  if (l.coastward > l.inland) return `${head}: you lean coastward.`;
  if (l.inland > l.coastward) return `${head}: you lean inland.`;
  return `${head}: no lean either way.`;
}

/** The photos a practice game takes from each of its two bands. */
export const PRACTICE_PER_BAND = SEA_PHOTOS / 2;

/** A practice game's two bands: the one you miss most, and the one you most often call it instead. */
export interface SeaPractice {
  missed: SeaBand;
  instead: SeaBand;
}

/**
 * The band to practise, or null before any miss: the band whose photos you miss most (ties to the
 * one you get right least often, then nearer the coast), and the band you most often call it
 * instead (ties to the nearer band, then nearer the coast).
 */
export function seaPractice(log: readonly SeaCallLog[]): SeaPractice | null {
  const misses = log.filter((c) => c.pick !== c.truth);
  if (misses.length === 0) return null;
  const rate = (b: number) => {
    const of = log.filter((c) => c.truth === b);
    return of.filter((c) => c.pick === b).length / of.length;
  };
  const missedBy = (b: number) => misses.filter((c) => c.truth === b).length;
  const missed = SEA_BANDS.map((_, i) => i)
    .filter((b) => missedBy(b) > 0)
    .sort((a, b) => missedBy(b) - missedBy(a) || rate(a) - rate(b) || a - b)[0];
  const calledFor = (b: number) => misses.filter((c) => c.truth === missed && c.pick === b).length;
  const instead = SEA_BANDS.map((_, i) => i)
    .filter((b) => calledFor(b) > 0)
    .sort(
      (a, b) => calledFor(b) - calledFor(a) || Math.abs(a - missed) - Math.abs(b - missed) || a - b,
    )[0];
  return { missed: SEA_BANDS[missed], instead: SEA_BANDS[instead] };
}

/** How many of the deck's photos sit in each band, for whether a practice game can be dealt. */
export function seaBandCounts(sea: SeaMap): Record<SeaBand, number> {
  const counts = Object.fromEntries(SEA_BANDS.map((b) => [b, 0])) as Record<SeaBand, number>;
  for (const { km } of Object.values(sea)) counts[seaBand(km)] += 1;
  return counts;
}

/** True when the deck has enough photos in both of a practice's bands to deal it. */
export function canPractiseSea(counts: Record<SeaBand, number>, p: SeaPractice): boolean {
  return counts[p.missed] >= PRACTICE_PER_BAND && counts[p.instead] >= PRACTICE_PER_BAND;
}

/**
 * A practice game for `seed`: three photos from each of the two bands, shuffled together, so the
 * call is between the band you miss and the one you take it for. Pure in the seed. Empty when
 * either band has too few photos.
 */
export function dealSeaPractice(sea: SeaMap, p: SeaPractice, seed: number): string[] {
  const ids = Object.keys(sea).sort();
  const pile = (band: SeaBand, salt: number) =>
    seededShuffle(
      ids.filter((id) => seaBand(sea[id].km) === band),
      (seed + salt) >>> 0,
    ).slice(0, PRACTICE_PER_BAND);
  const [a, b] = [pile(p.missed, 0), pile(p.instead, 0x9e3779b9)];
  if (a.length < PRACTICE_PER_BAND || b.length < PRACTICE_PER_BAND) return [];
  return seededShuffle([...a, ...b], (seed ^ 0x85ebca6b) >>> 0);
}

/**
 * The practice link's line: "Six photos, three on the coast and three near the sea: the band you
 * miss most and the one you call it instead."
 */
export function seaPracticeLine(p: SeaPractice): string {
  return `Six photos, three ${SEA_NAME[p.missed].toLowerCase()} and three ${SEA_NAME[p.instead].toLowerCase()}: the band you miss most and the one you call it instead.`;
}
