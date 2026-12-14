/**
 * North or south?: one photo at a time, and the player calls the side of the equator it was taken
 * on. A run plays on while the calls are right and ends at the first miss; the best run is kept.
 *
 * The plainest latitude question there is, and still a real one: the sun sits in the north at
 * noon south of the tropics, the seasons are flipped, and the cars, signs and plants that look
 * alike from Sydney to Seattle rarely tell. Atlas calls the side its own pin is on.
 *
 * Most of the catalog lies north of the equator, so a deck in catalog proportion would pay a
 * player who always says north. `dealHemisphere` flips a fair coin for each photo's side instead
 * and draws from that side's shuffled pile; the deck ends when the coin lands on an empty pile, so
 * every call in a run is a fair one. A photo within `HEMI_MARGIN_DEG` of the equator is left out:
 * a few kilometres either side can't be told from a photo.
 *
 * The rules are a pure reducer, tested without photos. The best run is kept in this browser only,
 * best effort.
 */

import { mulberry32, seededShuffle } from "./daily";
import { EARTH_RADIUS_KM } from "../geo";
import type { SideTally } from "./eastWest";
import { LAT_EDGES_DEG } from "./equator";

export const BEST_HEMISPHERE_KEY = "whereabout:hemisphere-best";
/** Near the line's best, kept apart from the free runs': a harder deal is its own record. */
export const BEST_HEMI_TROPICS_KEY = "whereabout:hemisphere-tropics-best";
/** Near the line deals only photos inside the tropics: closer to the equator than this, in degrees. */
export const HEMI_TROPICS_DEG = LAT_EDGES_DEG[0];
/** A photo this close to the equator, in degrees, is too close to call. */
export const HEMI_MARGIN_DEG = 1;
/** A wrong side called from a pin this close to the equator, in degrees, is a slip, not a wild miss. */
export const HEMI_SLIP_DEG = 5;

export const HEMISPHERES = ["north", "south"] as const;
export type Hemisphere = (typeof HEMISPHERES)[number];

export const HEMI_NAME: Record<Hemisphere, string> = { north: "North", south: "South" };

/** Each dealable photo's latitude, and Atlas's pin's (null where it didn't pin), in degrees. */
export interface HemisphereEntry {
  lat: number;
  atlasLat: number | null;
}
export type HemisphereMap = Readonly<Record<string, HemisphereEntry>>;

/**
 * How far a latitude lies from the equator along its meridian, in kilometres, to the nearest ten:
 * kept latitudes are only good to a tenth of a degree (about 11 km).
 */
export function kmFromEquator(lat: number): number {
  return Math.round((Math.abs(lat) * Math.PI * EARTH_RADIUS_KM) / 180 / 10) * 10;
}

/** The side of the equator a latitude is on; the line itself counts as north. */
export function hemisphereOf(lat: number): Hemisphere {
  return lat >= 0 ? "north" : "south";
}

/**
 * The deck: every photo with a real latitude more than `HEMI_MARGIN_DEG` from the equator, with
 * Atlas's pin's latitude where it pinned one. Latitudes are kept to a tenth of a degree.
 */
export function hemisphereMap(
  photos: readonly { id: string; lat: number; atlasLat: number | null }[],
): Record<string, HemisphereEntry> {
  const tenth = (deg: number) => Math.round(deg * 10) / 10;
  const real = (deg: number | null): deg is number =>
    deg !== null && Number.isFinite(deg) && Math.abs(deg) <= 90;
  return Object.fromEntries(
    photos.flatMap((p) =>
      real(p.lat) && Math.abs(p.lat) > HEMI_MARGIN_DEG
        ? [[p.id, { lat: tenth(p.lat), atlasLat: real(p.atlasLat) ? tenth(p.atlasLat) : null }]]
        : [],
    ),
  );
}

/**
 * Near the line's deck: the photos inside the tropics, where the noon sun stands high on both
 * sides of the equator and the seasons barely turn, so they tell least.
 */
export function tropicsMap(map: HemisphereMap): Record<string, HemisphereEntry> {
  return Object.fromEntries(
    Object.entries(map).filter(([, e]) => Math.abs(e.lat) < HEMI_TROPICS_DEG),
  );
}

/**
 * A run's photos for `seed`: each side's photos shuffled, then a fair coin for each photo's side,
 * drawing from that side's pile until the coin lands on a side with none left. Pure in the seed.
 * Empty when either side has no photos, since then there is nothing to call.
 */
export function dealHemisphere(map: HemisphereMap, seed: number): string[] {
  const ids = Object.keys(map).sort();
  const piles = HEMISPHERES.map((side, i) =>
    seededShuffle(
      ids.filter((id) => hemisphereOf(map[id].lat) === side),
      (seed + i * 0x9e3779b9) >>> 0,
    ),
  );
  return fairCoinDeal(piles, seed);
}

/**
 * Deal from two already shuffled piles by a fair coin seeded from `seed`, one photo per flip,
 * until the coin lands on an empty pile. Empty when either pile starts empty. Shared by the
 * two-sided streak games (North or south?, East or west?) so a lopsided catalog never pays a
 * player who always calls the bigger side. The piles are not changed.
 */
export function fairCoinDeal(piles: readonly (readonly string[])[], seed: number): string[] {
  if (piles.length !== 2 || piles.some((p) => p.length === 0)) return [];
  const left = piles.map((p) => [...p]);
  const coin = mulberry32((seed ^ 0x27d4eb2f) >>> 0);
  const out: string[] = [];
  for (;;) {
    const pile = left[coin() < 0.5 ? 0 : 1];
    if (pile.length === 0) return out;
    out.push(pile.shift()!);
  }
}

/** The photos a practice run deals at most, and the chance each is from the side you miss. */
export const HEMI_PRACTICE_PHOTOS = 10;
export const HEMI_PRACTICE_WEIGHT = 0.7;

/**
 * A practice run for `seed`, weighted to `side`: each photo's side is drawn by a coin that lands on
 * `side` seven times in ten, from that side's shuffled pile, up to `HEMI_PRACTICE_PHOTOS` photos or
 * until the coin lands on an empty pile. The other side still turns up, so always calling `side`
 * is not a sure thing. Pure in the seed; empty when either side has no photos.
 */
export function dealHemiPractice(map: HemisphereMap, side: Hemisphere, seed: number): string[] {
  const ids = Object.keys(map).sort();
  const [mine, other] = [side, side === "north" ? "south" : "north"].map((s, i) =>
    seededShuffle(
      ids.filter((id) => hemisphereOf(map[id].lat) === s),
      (seed + i * 0x9e3779b9) >>> 0,
    ),
  );
  if (mine.length === 0 || other.length === 0) return [];
  const coin = mulberry32((seed ^ 0x165667b1) >>> 0);
  const out: string[] = [];
  while (out.length < HEMI_PRACTICE_PHOTOS) {
    const pile = coin() < HEMI_PRACTICE_WEIGHT ? mine : other;
    if (pile.length === 0) break;
    out.push(pile.shift()!);
  }
  return out;
}

/** One photo as it was called. */
export interface HemisphereResult {
  id: string;
  picked: Hemisphere;
  truth: Hemisphere;
  correct: boolean;
  lat: number;
  /** The side Atlas's pin is on and its latitude, or null if it sat the photo out. */
  atlas: Hemisphere | null;
  atlasLat: number | null;
}

/** Judge a call from the photo's entry. */
export function judgeHemisphere(
  id: string,
  picked: Hemisphere,
  entry: HemisphereEntry,
): HemisphereResult {
  const truth = hemisphereOf(entry.lat);
  return {
    id,
    picked,
    truth,
    correct: picked === truth,
    lat: entry.lat,
    atlas: entry.atlasLat === null ? null : hemisphereOf(entry.atlasLat),
    atlasLat: entry.atlasLat,
  };
}

interface Run {
  order: readonly string[];
  results: readonly HemisphereResult[];
}

export type HemisphereState =
  | { phase: "idle" }
  /** The photo on screen is `order[results.length]`. */
  | (Run & { phase: "picking" })
  /** The answer to the last result is shown; a miss ends the run there. */
  | (Run & { phase: "answered" })
  /** Every photo in the deck called right. */
  | (Run & { phase: "cleared" });

export type HemisphereAction =
  | {
      type: "start";
      order: readonly string[];
      /** Right calls already made to pick up from (today's run): play goes on after them. */
      from?: readonly HemisphereResult[];
    }
  | { type: "picked"; side: Hemisphere; entry: HemisphereEntry }
  | { type: "next" };

export const initialHemisphere: HemisphereState = { phase: "idle" };

export function hemisphereReducer(
  state: HemisphereState,
  action: HemisphereAction,
): HemisphereState {
  switch (action.type) {
    case "start": {
      const results = action.from ?? [];
      return results.length >= action.order.length
        ? { phase: "cleared", order: action.order, results }
        : { phase: "picking", order: action.order, results };
    }
    case "picked": {
      if (state.phase !== "picking") return state;
      const result = judgeHemisphere(state.order[state.results.length], action.side, action.entry);
      return { ...state, phase: "answered", results: [...state.results, result] };
    }
    case "next": {
      // A miss ends the run; only a new "start" plays on.
      if (state.phase !== "answered" || !state.results.at(-1)!.correct) return state;
      return state.results.length >= state.order.length
        ? { ...state, phase: "cleared" }
        : { ...state, phase: "picking" };
    }
  }
}

/** True once the run has ended, by a miss or by calling every photo. */
export function hemisphereOver(state: HemisphereState): boolean {
  return (
    state.phase === "cleared" || (state.phase === "answered" && !state.results.at(-1)!.correct)
  );
}

/** A run's tally: your streak of right calls, and Atlas's right calls of the photos it pinned. */
export function hemisphereTotals(results: readonly HemisphereResult[]) {
  return {
    streak: results.filter((r) => r.correct).length,
    atlasRight: results.filter((r) => r.atlas !== null && r.atlas === r.truth).length,
    atlasPlayed: results.filter((r) => r.atlas !== null).length,
  };
}

/** A run sorted by the side of the equator each photo was taken on, for the tally at its end. */
export function hemisphereTally(
  results: readonly HemisphereResult[],
): Record<Hemisphere, SideTally> {
  const tally = Object.fromEntries(
    HEMISPHERES.map((side) => [side, { photos: 0, you: 0, atlas: 0, atlasPlayed: 0 }]),
  ) as Record<Hemisphere, SideTally>;
  for (const r of results) {
    // A miss is filed under the side the photo was on, not the one called.
    const t = tally[r.truth];
    t.photos++;
    if (r.correct) t.you++;
    if (r.atlas !== null) {
      t.atlasPlayed++;
      if (r.atlas === r.truth) t.atlas++;
    }
  }
  return tally;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The best run this browser has kept under `key` (the free runs', or Near the line's), or 0 when
 * none is stored or it can't be read.
 */
export function loadBestHemisphere(key: string = BEST_HEMISPHERE_KEY): number {
  try {
    const raw = storage()?.getItem(key);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

/**
 * Keep `streak` if it beats the stored best, and return the best after that. Called after every
 * right call, so a player who leaves mid-run keeps how far they got.
 */
export function rememberHemisphere(streak: number, key: string = BEST_HEMISPHERE_KEY): number {
  const best = loadBestHemisphere(key);
  if (streak <= best) return best;
  try {
    storage()?.setItem(key, JSON.stringify(streak));
  } catch {
    // Private mode or full storage: the run still counts for this visit.
  }
  return streak;
}
