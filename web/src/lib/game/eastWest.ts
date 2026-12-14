/**
 * East or west?: one photo at a time, and the player calls the side of the prime meridian it was
 * taken on. A run plays on while the calls are right and ends at the first miss; the best run is
 * kept in this browser.
 *
 * North or south?'s twin along the other axis. Most photos are easy, the Americas against the
 * rest, and the run is made by the hard ones: the meridian runs through Greenwich, so most of
 * Britain, Ireland, Portugal, nearly all of Spain, Morocco and most of West Africa are west of it,
 * while France, Norway and Nigeria are east. Atlas calls the side its own pin is on.
 *
 * Two thirds of the catalog lies east of Greenwich, so the deal flips a fair coin for each photo's
 * side (`fairCoinDeal`) and a player who always says east gains nothing. A photo within
 * `MERIDIAN_MARGIN_DEG` of either meridian, Greenwich or the 180th, is left out: a few kilometres
 * either side can't be told from a photo.
 *
 * The rules are a pure reducer, tested without photos.
 */

import { mulberry32, seededShuffle } from "./daily";
import { fairCoinDeal } from "./hemisphere";

export const BEST_EAST_WEST_KEY = "whereabout:east-west-best";
/** Near Greenwich's best, kept apart from the free runs': a harder deal is its own record. */
export const BEST_EW_GREENWICH_KEY = "whereabout:east-west-greenwich-best";
/**
 * Near Greenwich deals only photos closer to the prime meridian than this, in degrees: Western
 * Europe and West Africa, where Britain, Spain and Ghana sit west and France and Nigeria east.
 */
export const GREENWICH_NEAR_DEG = 15;
/** A photo this close to the prime meridian or the 180th meridian, in degrees, is too close to call. */
export const MERIDIAN_MARGIN_DEG = 1;
/**
 * A wrong side called from a pin this close to the meridian it crossed, in degrees of longitude,
 * is a slip, not a wild miss.
 */
export const MERIDIAN_SLIP_DEG = 5;

export const MERIDIAN_SIDES = ["west", "east"] as const;
export type MeridianSide = (typeof MERIDIAN_SIDES)[number];

export const MERIDIAN_SIDE_NAME: Record<MeridianSide, string> = { west: "West", east: "East" };

/** Each dealable photo's longitude, and Atlas's pin's (null where it didn't pin), in degrees. */
export interface EastWestEntry {
  lng: number;
  atlasLng: number | null;
}
export type EastWestMap = Readonly<Record<string, EastWestEntry>>;

/** The side of the prime meridian a longitude is on; Greenwich itself counts as east. */
export function meridianSideOf(lng: number): MeridianSide {
  return lng >= 0 ? "east" : "west";
}

/** The two lines a longitude can be on the wrong side of: Greenwich and the 180th meridian. */
export type Meridian = "greenwich" | "antimeridian";

/**
 * The meridian a longitude lies nearer to, Greenwich or the 180th, and how far from it in degrees
 * of longitude to a tenth. A pin in Fiji at 179° E is 1° from the 180th, not 179° from Greenwich:
 * the side it calls flips at whichever line it is near.
 */
export function nearestMeridian(lng: number): { meridian: Meridian; deg: number } {
  const off = Math.min(180, Math.abs(lng));
  const tenth = (deg: number) => Math.round(deg * 10) / 10;
  return off <= 90
    ? { meridian: "greenwich", deg: tenth(off) }
    : { meridian: "antimeridian", deg: tenth(180 - off) };
}

/**
 * Where a longitude sits on the strip drawn from the 180th meridian round through Greenwich to
 * the 180th again: 0 at 180° W, a half at Greenwich, 1 at 180° E. Out-of-range values are held to
 * the ends.
 */
export function lngStripPos(lng: number): number {
  return (Math.min(180, Math.max(-180, lng)) + 180) / 360;
}

/** True when a longitude is close enough to Greenwich or the 180th meridian to be a coin toss. */
function nearMeridian(lng: number): boolean {
  return Math.abs(lng) <= MERIDIAN_MARGIN_DEG || Math.abs(lng) >= 180 - MERIDIAN_MARGIN_DEG;
}

/**
 * The deck: every photo with a real longitude more than `MERIDIAN_MARGIN_DEG` from either
 * meridian, with Atlas's pin's longitude where it pinned one. Longitudes are kept to a tenth of a
 * degree.
 */
export function eastWestMap(
  photos: readonly { id: string; lng: number; atlasLng: number | null }[],
): Record<string, EastWestEntry> {
  const tenth = (deg: number) => Math.round(deg * 10) / 10;
  const real = (deg: number | null): deg is number =>
    deg !== null && Number.isFinite(deg) && Math.abs(deg) <= 180;
  return Object.fromEntries(
    photos.flatMap((p) =>
      real(p.lng) && !nearMeridian(p.lng)
        ? [[p.id, { lng: tenth(p.lng), atlasLng: real(p.atlasLng) ? tenth(p.atlasLng) : null }]]
        : [],
    ),
  );
}

/** Near Greenwich's deck: the photos closer to the prime meridian than `GREENWICH_NEAR_DEG`. */
export function greenwichMap(map: EastWestMap): Record<string, EastWestEntry> {
  return Object.fromEntries(
    Object.entries(map).filter(([, e]) => Math.abs(e.lng) < GREENWICH_NEAR_DEG),
  );
}

/**
 * A run's photos for `seed`: each side's photos shuffled, then a fair coin for each photo's side
 * until it lands on a side with none left. Pure in the seed; empty when either side has no photos.
 */
export function dealEastWest(map: EastWestMap, seed: number): string[] {
  const ids = Object.keys(map).sort();
  const piles = MERIDIAN_SIDES.map((side, i) =>
    seededShuffle(
      ids.filter((id) => meridianSideOf(map[id].lng) === side),
      (seed + i * 0x9e3779b9) >>> 0,
    ),
  );
  return fairCoinDeal(piles, seed);
}

/** The photos a practice run deals at most, and the chance each is from the side you miss. */
export const EW_PRACTICE_PHOTOS = 10;
export const EW_PRACTICE_WEIGHT = 0.7;

/**
 * A practice run for `seed`, weighted to `side`: each photo's side is drawn by a coin that lands on
 * `side` seven times in ten, from that side's shuffled pile, up to `EW_PRACTICE_PHOTOS` photos or
 * until the coin lands on an empty pile. The other side still turns up, so always calling `side`
 * is not a sure thing. Pure in the seed; empty when either side has no photos.
 */
export function dealEwPractice(map: EastWestMap, side: MeridianSide, seed: number): string[] {
  const ids = Object.keys(map).sort();
  const [mine, other] = [side, side === "west" ? "east" : "west"].map((s, i) =>
    seededShuffle(
      ids.filter((id) => meridianSideOf(map[id].lng) === s),
      (seed + i * 0x9e3779b9) >>> 0,
    ),
  );
  if (mine.length === 0 || other.length === 0) return [];
  const coin = mulberry32((seed ^ 0x165667b1) >>> 0);
  const out: string[] = [];
  while (out.length < EW_PRACTICE_PHOTOS) {
    const pile = coin() < EW_PRACTICE_WEIGHT ? mine : other;
    if (pile.length === 0) break;
    out.push(pile.shift()!);
  }
  return out;
}

/** One photo as it was called. */
export interface EastWestResult {
  id: string;
  picked: MeridianSide;
  truth: MeridianSide;
  correct: boolean;
  lng: number;
  /** The side Atlas's pin is on and its longitude, or null if it sat the photo out. */
  atlas: MeridianSide | null;
  atlasLng: number | null;
}

/** Judge a call from the photo's entry. */
export function judgeEastWest(
  id: string,
  picked: MeridianSide,
  entry: EastWestEntry,
): EastWestResult {
  const truth = meridianSideOf(entry.lng);
  return {
    id,
    picked,
    truth,
    correct: picked === truth,
    lng: entry.lng,
    atlas: entry.atlasLng === null ? null : meridianSideOf(entry.atlasLng),
    atlasLng: entry.atlasLng,
  };
}

interface Run {
  order: readonly string[];
  results: readonly EastWestResult[];
}

export type EastWestState =
  | { phase: "idle" }
  /** The photo on screen is `order[results.length]`. */
  | (Run & { phase: "picking" })
  /** The answer to the last result is shown; a miss ends the run there. */
  | (Run & { phase: "answered" })
  /** Every photo in the deck called right. */
  | (Run & { phase: "cleared" });

export type EastWestAction =
  /** `from`: calls already made on `order` (today's run picking up after a reload). */
  | { type: "start"; order: readonly string[]; from?: readonly EastWestResult[] }
  | { type: "picked"; side: MeridianSide; entry: EastWestEntry }
  | { type: "next" };

export const initialEastWest: EastWestState = { phase: "idle" };

export function eastWestReducer(state: EastWestState, action: EastWestAction): EastWestState {
  switch (action.type) {
    case "start": {
      const results = action.from ?? [];
      return results.length >= action.order.length
        ? { phase: "cleared", order: action.order, results }
        : { phase: "picking", order: action.order, results };
    }
    case "picked": {
      if (state.phase !== "picking") return state;
      const result = judgeEastWest(state.order[state.results.length], action.side, action.entry);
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
export function eastWestOver(state: EastWestState): boolean {
  return (
    state.phase === "cleared" || (state.phase === "answered" && !state.results.at(-1)!.correct)
  );
}

/** A run's tally: your streak of right calls, and Atlas's right calls of the photos it pinned. */
export function eastWestTotals(results: readonly EastWestResult[]) {
  return {
    streak: results.filter((r) => r.correct).length,
    atlasRight: results.filter((r) => r.atlas !== null && r.atlas === r.truth).length,
    atlasPlayed: results.filter((r) => r.atlas !== null).length,
  };
}

/** One side's share of a run: its photos, your right calls, and Atlas's on those it pinned. */
export interface SideTally {
  photos: number;
  you: number;
  atlas: number;
  atlasPlayed: number;
}

/** A run sorted by the side of Greenwich each photo was taken on, for the tally at its end. */
export function meridianTally(results: readonly EastWestResult[]): Record<MeridianSide, SideTally> {
  const tally = Object.fromEntries(
    MERIDIAN_SIDES.map((side) => [side, { photos: 0, you: 0, atlas: 0, atlasPlayed: 0 }]),
  ) as Record<MeridianSide, SideTally>;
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
 * The best run this browser has kept under `key` (the free runs', or Near Greenwich's), or 0 when
 * none is stored or it can't be read.
 */
export function loadBestEastWest(key: string = BEST_EAST_WEST_KEY): number {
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
export function rememberEastWest(streak: number, key: string = BEST_EAST_WEST_KEY): number {
  const best = loadBestEastWest(key);
  if (streak <= best) return best;
  try {
    storage()?.setItem(key, JSON.stringify(streak));
  } catch {
    // Private mode or full storage: the run still counts for this visit.
  }
  return streak;
}
