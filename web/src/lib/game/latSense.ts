/**
 * Your sense of latitude, for Your map: over every How far from the equator? call, how often you
 * put each band right beside Atlas, and which way your misses lean, toward the equator or toward
 * the poles.
 *
 * Every call is kept once, as it is made (`keepLatCall`): free games, friends' challenges and
 * today's game alike, so a reload adds nothing (a call is never made twice). A call is kept as
 * three band numbers, 0 for the tropics to 3 for the high latitudes: the photo's own band, yours,
 * and the band Atlas's pin lay in (null when it never pinned the photo). Never a photo, an id, a
 * place or a latitude, and the newest calls stay when the log is full, so the read follows recent
 * play.
 */

import { seededShuffle } from "./daily";
import {
  EQUATOR_PHOTOS,
  LAT_BANDS,
  LAT_NAME,
  latBand,
  type EquatorMap,
  type EquatorResult,
  type LatBand,
} from "./equator";

export const LAT_CALLS_KEY = "whereabout:latitude-calls";

/** How many calls are kept; the newest stay when it overflows. */
export const MAX_LAT_LOG = 400;

/** One call as Your map keeps it: bands as numbers, 0 the tropics to 3 the high latitudes. */
export interface LatCallLog {
  truth: number;
  pick: number;
  /** The band Atlas's pin lay in, or null when it sat the photo out. */
  atlas: number | null;
}

const isBand = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) < LAT_BANDS.length;

function parseCall(value: unknown): LatCallLog | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { truth, pick, atlas } = value as Record<string, unknown>;
  if (!isBand(truth) || !isBand(pick) || (atlas !== null && !isBand(atlas))) return null;
  return { truth, pick, atlas };
}

/** A judged call as the log keeps it. */
export function latCallLog(result: EquatorResult): LatCallLog {
  return {
    truth: LAT_BANDS.indexOf(result.truth),
    pick: LAT_BANDS.indexOf(result.picked),
    atlas: result.atlas === null ? null : LAT_BANDS.indexOf(result.atlas),
  };
}

/** The log with one more call, newest last. Pure: returns a new array. */
export function noteLatCall(
  log: readonly LatCallLog[],
  call: LatCallLog,
  max = MAX_LAT_LOG,
): LatCallLog[] {
  const next = [...log, call];
  return next.slice(Math.max(0, next.length - max));
}

/** What storage held, keeping the well-formed calls (the newest, up to the cap). */
export function parseLatCalls(value: unknown): LatCallLog[] {
  if (!Array.isArray(value)) return [];
  const log = value.map(parseCall).filter((c): c is LatCallLog => c !== null);
  return log.slice(Math.max(0, log.length - MAX_LAT_LOG));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The calls kept in this browser, oldest first. */
export function loadLatCalls(): LatCallLog[] {
  try {
    const raw = storage()?.getItem(LAT_CALLS_KEY);
    return raw ? parseLatCalls(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Keep one call. Best effort: storage that refuses it changes nothing. */
export function keepLatCall(result: EquatorResult): void {
  try {
    storage()?.setItem(
      LAT_CALLS_KEY,
      JSON.stringify(noteLatCall(loadLatCalls(), latCallLog(result))),
    );
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/** Calls, yours right, the calls Atlas played, its right ones, and yours right on those. */
export interface LatTally {
  calls: number;
  right: number;
  atlasPlayed: number;
  atlasRight: number;
  rightWhereAtlas: number;
}

const EMPTY: LatTally = { calls: 0, right: 0, atlasPlayed: 0, atlasRight: 0, rightWhereAtlas: 0 };

function add(t: LatTally, c: LatCallLog): LatTally {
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
export function latSenseTotals(log: readonly LatCallLog[]): LatTally {
  return log.reduce(add, EMPTY);
}

/** Each band with the calls whose photo was in it, the tropics first; a band with none yet is left out. */
export function latSenseBands(log: readonly LatCallLog[]): { band: LatBand; tally: LatTally }[] {
  return LAT_BANDS.map((band, i) => ({
    band,
    tally: latSenseTotals(log.filter((c) => c.truth === i)),
  })).filter(({ tally }) => tally.calls > 0);
}

/** Your misses by side: called nearer the equator than the photo was, or nearer the poles. */
export interface LatLean {
  equatorward: number;
  poleward: number;
}

export function latLean(log: readonly LatCallLog[]): LatLean {
  return {
    equatorward: log.filter((c) => c.pick < c.truth).length,
    poleward: log.filter((c) => c.pick > c.truth).length,
  };
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const pct = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;
const sat = (n: number) => `Atlas sat ${n === 1 ? "it" : "them all"} out.`;

/** "Over 12 calls you put 7 right (58%); Atlas put 6 of the 10 it pinned right (60%)." */
export function latSenseLine(t: LatTally): string {
  const you = `Over ${count(t.calls, "call")} you put ${t.right} right (${pct(t.right, t.calls)})`;
  if (t.atlasPlayed === 0) return `${you}; ${sat(t.calls)}`;
  if (t.atlasPlayed === t.calls) {
    return `${you}; Atlas put ${t.atlasRight} right (${pct(t.atlasRight, t.atlasPlayed)}).`;
  }
  return `${you}; Atlas put ${t.atlasRight} of the ${t.atlasPlayed} it pinned right (${pct(t.atlasRight, t.atlasPlayed)}).`;
}

/** One band in words: "You 3 of 4 (75%), Atlas 2 of 3 (67%)." */
export function latBandLine(t: LatTally): string {
  const you = `You ${t.right} of ${t.calls} (${pct(t.right, t.calls)})`;
  if (t.atlasPlayed === 0) return `${you}; ${sat(t.calls)}`;
  return `${you}, Atlas ${t.atlasRight} of ${t.atlasPlayed} (${pct(t.atlasRight, t.atlasPlayed)}).`;
}

/** Who reads latitude better over the photos Atlas pinned. Null when it pinned none of them. */
export function latSenseVerdict(t: LatTally): string | null {
  if (t.atlasPlayed === 0) return null;
  const over =
    t.atlasPlayed === t.calls
      ? "On the same photos"
      : `On the ${count(t.atlasPlayed, "photo")} Atlas pinned`;
  const score = `you put ${t.rightWhereAtlas} right to Atlas's ${t.atlasRight}`;
  if (t.rightWhereAtlas > t.atlasRight) return `${over} ${score}: you read latitude better.`;
  if (t.rightWhereAtlas < t.atlasRight) return `${over} ${score}: Atlas still reads it better.`;
  return `${over} ${score}: level with Atlas.`;
}

/**
 * Which way the misses lean, or null with none: "Of your 5 misses, 4 called it nearer the equator
 * than it was and 1 nearer the poles: you lean toward the equator."
 */
export function latLeanLine(l: LatLean): string | null {
  const misses = l.equatorward + l.poleward;
  if (misses === 0) return null;
  const head = `Of your ${count(misses, "miss", "misses")}, ${l.equatorward} called it nearer the equator than it was and ${l.poleward} nearer the poles`;
  if (l.equatorward > l.poleward) return `${head}: you lean toward the equator.`;
  if (l.poleward > l.equatorward) return `${head}: you lean toward the poles.`;
  return `${head}: no lean either way.`;
}

/** The photos a practice game takes from each of its two bands. */
export const LAT_PRACTICE_PER_BAND = EQUATOR_PHOTOS / 2;

/** A practice game's two bands: the one you miss most, and the one you most often call it instead. */
export interface LatPractice {
  missed: LatBand;
  instead: LatBand;
}

/**
 * The band to practise, or null before any miss: the band whose photos you miss most (ties to the
 * one you get right least often, then nearer the equator), and the band you most often call it
 * instead (ties to the nearer band, then nearer the equator).
 */
export function latPractice(log: readonly LatCallLog[]): LatPractice | null {
  const misses = log.filter((c) => c.pick !== c.truth);
  if (misses.length === 0) return null;
  const rate = (b: number) => {
    const of = log.filter((c) => c.truth === b);
    return of.filter((c) => c.pick === b).length / of.length;
  };
  const missedBy = (b: number) => misses.filter((c) => c.truth === b).length;
  const missed = LAT_BANDS.map((_, i) => i)
    .filter((b) => missedBy(b) > 0)
    .sort((a, b) => missedBy(b) - missedBy(a) || rate(a) - rate(b) || a - b)[0];
  const calledFor = (b: number) => misses.filter((c) => c.truth === missed && c.pick === b).length;
  const instead = LAT_BANDS.map((_, i) => i)
    .filter((b) => calledFor(b) > 0)
    .sort(
      (a, b) => calledFor(b) - calledFor(a) || Math.abs(a - missed) - Math.abs(b - missed) || a - b,
    )[0];
  return { missed: LAT_BANDS[missed], instead: LAT_BANDS[instead] };
}

/** How many of the deck's photos sit in each band, for whether a practice game can be dealt. */
export function latBandCounts(map: EquatorMap): Record<LatBand, number> {
  const counts = Object.fromEntries(LAT_BANDS.map((b) => [b, 0])) as Record<LatBand, number>;
  for (const { lat } of Object.values(map)) counts[latBand(lat)] += 1;
  return counts;
}

/** True when the deck has enough photos in both of a practice's bands to deal it. */
export function canPractiseLat(counts: Record<LatBand, number>, p: LatPractice): boolean {
  return counts[p.missed] >= LAT_PRACTICE_PER_BAND && counts[p.instead] >= LAT_PRACTICE_PER_BAND;
}

/**
 * A practice game for `seed`: three photos from each of the two bands, shuffled together, so the
 * call is between the band you miss and the one you take it for. Pure in the seed. Empty when
 * either band has too few photos.
 */
export function dealLatPractice(map: EquatorMap, p: LatPractice, seed: number): string[] {
  const ids = Object.keys(map).sort();
  const pile = (band: LatBand, salt: number) =>
    seededShuffle(
      ids.filter((id) => latBand(map[id].lat) === band),
      (seed + salt) >>> 0,
    ).slice(0, LAT_PRACTICE_PER_BAND);
  const [a, b] = [pile(p.missed, 0), pile(p.instead, 0x9e3779b9)];
  if (a.length < LAT_PRACTICE_PER_BAND || b.length < LAT_PRACTICE_PER_BAND) return [];
  return seededShuffle([...a, ...b], (seed ^ 0x85ebca6b) >>> 0);
}

/** A band in a sentence: "the tropics", "the mid-latitudes". */
export const latBandWords = (band: LatBand) => `the ${LAT_NAME[band].toLowerCase()}`;

/** "Six photos, three from the high latitudes and three from the mid-latitudes: …" */
export function latPracticeLine(p: LatPractice): string {
  return `Six photos, three from ${latBandWords(p.missed)} and three from ${latBandWords(p.instead)}: the band you miss most and the one you call it instead.`;
}
