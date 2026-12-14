/**
 * Four corners: one photo at a time, and the player calls the quarter of the globe it was taken
 * in — north-west, north-east, south-west or south-east of where the equator crosses Greenwich. A
 * run plays on while the calls are right and ends at the first miss; the best run is kept in this
 * browser.
 *
 * North or south? and East or west? at once. Atlas calls the quarter its own pin is in, so it can
 * be right on one line and wrong on the other.
 *
 * The catalog is lopsided (most of it is north-east of Greenwich), so the deal rolls a fair
 * four-sided die for each photo's quarter (`dealFourCorners`) and a player who always says
 * north-east gains nothing. A photo within `CORNER_MARGIN_DEG` of the equator, Greenwich or the
 * 180th meridian is left out: a few kilometres either side can't be told from a photo.
 *
 * The rules are a pure reducer, tested without photos.
 */

import { mulberry32, seededShuffle } from "./daily";
import { nearestMeridian } from "./eastWest";

export const BEST_FOUR_CORNERS_KEY = "whereabout:four-corners-best";
/** Near the cross's best, kept apart from the free runs': a harder deal is its own record. */
export const BEST_FC_CROSS_KEY = "whereabout:four-corners-cross-best";
/**
 * The best `cornerSpread` of any free or near-the-cross run, kept with `rememberFourCorners` like
 * a best, for the Four winds stamp.
 */
export const FC_SPREAD_KEY = "whereabout:four-corners-spread";
/**
 * Near the cross deals only photos closer than this, in degrees, to the equator or to Greenwich:
 * the tropics and the band from Britain down to Ghana, where one of the two lines is hard to tell.
 */
export const CROSS_NEAR_DEG = 15;
/** A photo this close to the equator, Greenwich or the 180th meridian, in degrees, is left out. */
export const CORNER_MARGIN_DEG = 1;

/** The quarters in reading order, as they sit on a map: top row, then bottom row. */
export const CORNERS = ["nw", "ne", "sw", "se"] as const;
export type Corner = (typeof CORNERS)[number];

export const CORNER_NAME: Record<Corner, string> = {
  nw: "North-west",
  ne: "North-east",
  sw: "South-west",
  se: "South-east",
};

/** A point in degrees. */
export interface LatLng {
  lat: number;
  lng: number;
}

/** Each dealable photo's place, and Atlas's pin (null where it didn't pin). */
export interface FourCornersEntry extends LatLng {
  atlas: LatLng | null;
}
export type FourCornersMap = Readonly<Record<string, FourCornersEntry>>;

/**
 * The quarter a point is in. The equator itself counts as north and Greenwich itself as east, as
 * North or south? and East or west? count them.
 */
export function cornerOf({ lat, lng }: LatLng): Corner {
  return lat >= 0 ? (lng >= 0 ? "ne" : "nw") : lng >= 0 ? "se" : "sw";
}

/**
 * The lines a wrong quarter crossed: "equator" when it is on the wrong side of the equator,
 * "meridian" when on the wrong side of Greenwich (or the 180th), both, or none when it is right.
 */
export function linesCrossed(picked: Corner, truth: Corner): ("equator" | "meridian")[] {
  const out: ("equator" | "meridian")[] = [];
  if (picked[0] !== truth[0]) out.push("equator");
  if (picked[1] !== truth[1]) out.push("meridian");
  return out;
}

/**
 * A wrong quarter called from a pin this close to every line it crossed, in degrees, is a slip,
 * not a wild miss: North or south?'s and East or west?'s bar, held to each line.
 */
export const CORNER_SLIP_DEG = 5;

/** A line a pin sits on the wrong side of, and how far past it, in degrees to a tenth. */
export interface LinePassed {
  line: "equator" | "greenwich" | "antimeridian";
  deg: number;
}

/**
 * How far a pin in the wrong quarter sits past each line it crossed: degrees of latitude past the
 * equator, and degrees of longitude past whichever of Greenwich or the 180th meridian is nearer
 * (as East or west? measures it). Empty when the pin is in the photo's own quarter.
 */
export function linesPassed(pin: LatLng, truth: Corner): LinePassed[] {
  return linesCrossed(cornerOf(pin), truth).map((l) => {
    if (l === "equator") return { line: "equator", deg: Math.round(Math.abs(pin.lat) * 10) / 10 };
    const { meridian, deg } = nearestMeridian(pin.lng);
    return { line: meridian, deg };
  });
}

/** A line a wrong call crossed, how far the photo sat from it, and on which side. */
export interface LineMissed extends LinePassed {
  side: "north" | "south" | "east" | "west";
}

/**
 * The lines a wrong call into `picked` crossed, each with how far the photo sat from it and on
 * which side, measured as `linesPassed` measures a pin: degrees of latitude from the equator, and of
 * longitude from whichever of Greenwich or the 180th is nearer. Empty when the call was right.
 */
export function linesMissed(photo: LatLng, picked: Corner): LineMissed[] {
  return linesPassed(photo, picked).map((p) => ({
    ...p,
    side:
      p.line === "equator"
        ? photo.lat >= 0
          ? "north"
          : "south"
        : // East of Greenwich is west of the 180th.
          photo.lng >= 0 === (p.line === "greenwich")
          ? "east"
          : "west",
  }));
}

/** True when a wrong pin crossed every line it crossed by less than `CORNER_SLIP_DEG`. */
export function isCornerSlip(passed: readonly LinePassed[]): boolean {
  return passed.length > 0 && passed.every((p) => p.deg < CORNER_SLIP_DEG);
}

/**
 * Where a point sits on the small world drawn in the answer, a plate carrée from 180° W to 180° E
 * and from the North Pole down to the South: `x` 0 at 180° W, a half at Greenwich, 1 at 180° E;
 * `y` 0 at the North Pole, a half at the equator, 1 at the South Pole. Out-of-range values are
 * held to the edges.
 */
export function worldSquarePos({ lat, lng }: LatLng): { x: number; y: number } {
  const clamp = (v: number, lim: number) => Math.min(lim, Math.max(-lim, v));
  return { x: (clamp(lng, 180) + 180) / 360, y: (90 - clamp(lat, 90)) / 180 };
}

const real = (p: LatLng | null): p is LatLng =>
  p !== null &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lng) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lng) <= 180;

/** True when a point is close enough to the equator or either meridian to be a coin toss. */
function nearLine({ lat, lng }: LatLng): boolean {
  return (
    Math.abs(lat) <= CORNER_MARGIN_DEG ||
    Math.abs(lng) <= CORNER_MARGIN_DEG ||
    Math.abs(lng) >= 180 - CORNER_MARGIN_DEG
  );
}

/**
 * The deck: every photo with a real place more than `CORNER_MARGIN_DEG` from the equator and both
 * meridians, with Atlas's pin where it pinned one. Places are kept to a tenth of a degree.
 */
export function fourCornersMap(
  photos: readonly { id: string; lat: number; lng: number; atlas: LatLng | null }[],
): Record<string, FourCornersEntry> {
  const tenth = (deg: number) => Math.round(deg * 10) / 10;
  const round = (p: LatLng): LatLng => ({ lat: tenth(p.lat), lng: tenth(p.lng) });
  return Object.fromEntries(
    photos.flatMap((p) =>
      real(p) && !nearLine(p)
        ? [[p.id, { ...round(p), atlas: real(p.atlas) ? round(p.atlas) : null }]]
        : [],
    ),
  );
}

/**
 * Near the cross's deck: the photos closer than `CROSS_NEAR_DEG` to the equator or to Greenwich
 * (the 180th meridian doesn't count: the cross is where the equator meets Greenwich).
 */
export function crossMap(map: FourCornersMap): Record<string, FourCornersEntry> {
  return Object.fromEntries(
    Object.entries(map).filter(
      ([, e]) => Math.abs(e.lat) < CROSS_NEAR_DEG || Math.abs(e.lng) < CROSS_NEAR_DEG,
    ),
  );
}

/**
 * A run's photos for `seed`: each quarter's photos shuffled, then a fair four-sided die for each
 * photo's quarter until it lands on a quarter with none left. Pure in the seed; empty when any
 * quarter has no photos, since a die that can't land on one face is not fair.
 */
export function dealFourCorners(map: FourCornersMap, seed: number): string[] {
  const ids = Object.keys(map).sort();
  const piles = CORNERS.map((corner, i) =>
    seededShuffle(
      ids.filter((id) => cornerOf(map[id]) === corner),
      (seed + i * 0x9e3779b9) >>> 0,
    ),
  );
  if (piles.some((p) => p.length === 0)) return [];
  const die = mulberry32((seed ^ 0x2c1b3c6d) >>> 0);
  const out: string[] = [];
  for (;;) {
    const pile = piles[Math.min(3, Math.floor(die() * 4))];
    if (pile.length === 0) return out;
    out.push(pile.shift()!);
  }
}

/** The photos a practice run deals at most, and the chance each is from the quarter you miss. */
export const FC_PRACTICE_PHOTOS = 10;
export const FC_PRACTICE_WEIGHT = 0.5;

/**
 * A practice run for `seed`, weighted to `corner`: each photo's quarter is drawn by a die that
 * lands on `corner` half the time and on each other quarter a sixth of the time, from that
 * quarter's shuffled pile, up to `FC_PRACTICE_PHOTOS` photos or until the die lands on an empty
 * pile. The other quarters still turn up, so always calling `corner` is a coin toss at best. Pure
 * in the seed; empty when any quarter has no photos.
 */
export function dealFcPractice(map: FourCornersMap, corner: Corner, seed: number): string[] {
  const ids = Object.keys(map).sort();
  const piles = CORNERS.map((c, i) =>
    seededShuffle(
      ids.filter((id) => cornerOf(map[id]) === c),
      (seed + i * 0x9e3779b9) >>> 0,
    ),
  );
  if (piles.some((p) => p.length === 0)) return [];
  const mine = CORNERS.indexOf(corner);
  const others = [0, 1, 2, 3].filter((i) => i !== mine);
  const die = mulberry32((seed ^ 0x5bd1e995) >>> 0);
  const out: string[] = [];
  while (out.length < FC_PRACTICE_PHOTOS) {
    const roll = die();
    const pile =
      roll < FC_PRACTICE_WEIGHT
        ? piles[mine]
        : piles[
            others[
              Math.min(2, Math.floor(((roll - FC_PRACTICE_WEIGHT) / (1 - FC_PRACTICE_WEIGHT)) * 3))
            ]
          ];
    if (pile.length === 0) break;
    out.push(pile.shift()!);
  }
  return out;
}

/** One photo as it was called. */
export interface FourCornersResult {
  id: string;
  picked: Corner;
  truth: Corner;
  correct: boolean;
  lat: number;
  lng: number;
  /** The quarter Atlas's pin is in and the pin, or null if it sat the photo out. */
  atlas: Corner | null;
  atlasPin: LatLng | null;
}

/** Judge a call from the photo's entry. */
export function judgeFourCorners(
  id: string,
  picked: Corner,
  entry: FourCornersEntry,
): FourCornersResult {
  const truth = cornerOf(entry);
  return {
    id,
    picked,
    truth,
    correct: picked === truth,
    lat: entry.lat,
    lng: entry.lng,
    atlas: entry.atlas === null ? null : cornerOf(entry.atlas),
    atlasPin: entry.atlas,
  };
}

interface Run {
  order: readonly string[];
  results: readonly FourCornersResult[];
}

export type FourCornersState =
  | { phase: "idle" }
  /** The photo on screen is `order[results.length]`. */
  | (Run & { phase: "picking" })
  /** The answer to the last result is shown; a miss ends the run there. */
  | (Run & { phase: "answered" })
  /** Every photo in the deck called right. */
  | (Run & { phase: "cleared" });

export type FourCornersAction =
  /** `from`: calls already made on `order` (a daily run picking up after a reload). */
  | { type: "start"; order: readonly string[]; from?: readonly FourCornersResult[] }
  | { type: "picked"; corner: Corner; entry: FourCornersEntry }
  | { type: "next" };

export const initialFourCorners: FourCornersState = { phase: "idle" };

export function fourCornersReducer(
  state: FourCornersState,
  action: FourCornersAction,
): FourCornersState {
  switch (action.type) {
    case "start": {
      const results = action.from ?? [];
      return results.length >= action.order.length
        ? { phase: "cleared", order: action.order, results }
        : { phase: "picking", order: action.order, results };
    }
    case "picked": {
      if (state.phase !== "picking") return state;
      const result = judgeFourCorners(
        state.order[state.results.length],
        action.corner,
        action.entry,
      );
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
export function fourCornersOver(state: FourCornersState): boolean {
  return (
    state.phase === "cleared" || (state.phase === "answered" && !state.results.at(-1)!.correct)
  );
}

/** A run's tally: your streak of right calls, and Atlas's right calls of the photos it pinned. */
export function fourCornersTotals(results: readonly FourCornersResult[]) {
  return {
    streak: results.filter((r) => r.correct).length,
    atlasRight: results.filter((r) => r.atlas !== null && r.atlas === r.truth).length,
    atlasPlayed: results.filter((r) => r.atlas !== null).length,
  };
}

/** One quarter's share of a run: its photos, your right calls, and Atlas's on those it pinned. */
export interface CornerTally {
  photos: number;
  you: number;
  atlas: number;
  atlasPlayed: number;
}

/** A run sorted by the quarter each photo was taken in, for the 2×2 tally at its end. */
export function cornerTally(results: readonly FourCornersResult[]): Record<Corner, CornerTally> {
  const tally = Object.fromEntries(
    CORNERS.map((c) => [c, { photos: 0, you: 0, atlas: 0, atlasPlayed: 0 }]),
  ) as Record<Corner, CornerTally>;
  for (const r of results) {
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

/**
 * How evenly a run's right calls cover the globe: the fewest any one quarter got, by the quarter
 * each photo was taken in. 2 means every quarter was called right at least twice; a miss adds
 * nothing.
 */
export function cornerSpread(results: readonly FourCornersResult[]): number {
  return Math.min(...CORNERS.map((c) => results.filter((r) => r.correct && r.truth === c).length));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The best run this browser has kept, or 0 when none is stored or it can't be read. */
export function loadBestFourCorners(key: string = BEST_FOUR_CORNERS_KEY): number {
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
export function rememberFourCorners(streak: number, key: string = BEST_FOUR_CORNERS_KEY): number {
  const best = loadBestFourCorners(key);
  if (streak <= best) return best;
  try {
    storage()?.setItem(key, JSON.stringify(streak));
  } catch {
    // Private mode or full storage: the run still counts for this visit.
  }
  return streak;
}
