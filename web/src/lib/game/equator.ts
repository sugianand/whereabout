/**
 * How far from the equator?: one photo and four bands of latitude, from the tropics to the high
 * latitudes. The player calls how far from the equator the spot is, north or south alike, six
 * photos a game, a point a right band, against the latitude of Atlas's own pin for the same photo.
 *
 * Latitude is the one number every photo carries in its light, its plants and its buildings: a low
 * sun and long shadows, palms or birches, steep roofs for snow. The truth is the photo's own
 * latitude from the catalog; Atlas plays from its pin's, so the page carries each dealable photo's
 * pair of latitudes (`EquatorMap`) as How far to the sea? carries its distances. A photo within
 * `EDGE_MARGIN_DEG` of a band's edge is left out of the deck, so no call hangs on a few kilometres.
 *
 * The catalog leans to the mid-latitudes, so `dealEquator` deals evenly instead: each photo's band
 * is drawn by a fair die over the bands that still have photos, then a photo from that band's
 * shuffled pile.
 *
 * The rules are a pure reducer, tested without photos. The best game is kept in this browser
 * only, best effort.
 */

import { mulberry32, seededShuffle } from "./daily";

export const BEST_EQUATOR_KEY = "whereabout:equator-best";
/** Photos in a game, and so the most a game can score. */
export const EQUATOR_PHOTOS = 6;

export const LAT_BANDS = ["tropics", "subtropics", "mid", "high"] as const;
export type LatBand = (typeof LAT_BANDS)[number];

/**
 * Where each band ends, in degrees from the equator: the tropics end at the Tropics of Cancer and
 * Capricorn (23.4°), the subtropics at 35°, the mid-latitudes at 55°.
 */
export const LAT_EDGES_DEG = [23.4, 35, 55] as const;
/** A photo within this many degrees of a band's edge, either side, is too close to call. */
export const EDGE_MARGIN_DEG = 1;

/** Each band's name on its button and the band. */
export const LAT_NAME: Record<LatBand, string> = {
  tropics: "Tropics",
  subtropics: "Subtropics",
  mid: "Mid-latitudes",
  high: "High latitudes",
};

/** Each dealable photo's latitude, and Atlas's pin's (null where it didn't pin), in degrees. */
export interface EquatorEntry {
  lat: number;
  atlasLat: number | null;
}
export type EquatorMap = Readonly<Record<string, EquatorEntry>>;

/** The band a latitude falls in, north or south of the equator alike. */
export function latBand(lat: number): LatBand {
  const off = Math.abs(lat);
  const i = LAT_EDGES_DEG.findIndex((edge) => off < edge);
  return LAT_BANDS[i === -1 ? LAT_BANDS.length - 1 : i];
}

/** True when `lat` is clearly inside its band: more than `EDGE_MARGIN_DEG` from either edge. */
export function clearOfLatEdges(lat: number): boolean {
  const off = Math.abs(lat);
  return LAT_EDGES_DEG.every((edge) => Math.abs(off - edge) > EDGE_MARGIN_DEG);
}

/** What a band spans: "under 23.4°", "23.4° to 35°", "over 55°", north or south. */
export function latSpan(band: LatBand): string {
  const i = LAT_BANDS.indexOf(band);
  if (i === 0) return `under ${LAT_EDGES_DEG[0]}°`;
  if (i === LAT_BANDS.length - 1) return `over ${LAT_EDGES_DEG[i - 1]}°`;
  return `${LAT_EDGES_DEG[i - 1]}° to ${LAT_EDGES_DEG[i]}°`;
}

/** A latitude as a person reads it: "38.7° N", "12.0° S", "0.0°" on the line itself. */
export function formatLat(lat: number): string {
  const tenth = Math.round(Math.abs(lat) * 10) / 10;
  if (tenth === 0) return "0.0°";
  return `${tenth.toFixed(1)}° ${lat > 0 ? "N" : "S"}`;
}

/**
 * The deck: every photo with a real latitude clear of the bands' edges, with Atlas's pin's
 * latitude where it pinned one. Latitudes are kept to a tenth of a degree.
 */
export function equatorMap(
  photos: readonly { id: string; lat: number; atlasLat: number | null }[],
): Record<string, EquatorEntry> {
  const tenth = (deg: number) => Math.round(deg * 10) / 10;
  const real = (deg: number | null): deg is number =>
    deg !== null && Number.isFinite(deg) && Math.abs(deg) <= 90;
  return Object.fromEntries(
    photos.flatMap((p) =>
      real(p.lat) && clearOfLatEdges(p.lat)
        ? [[p.id, { lat: tenth(p.lat), atlasLat: real(p.atlasLat) ? tenth(p.atlasLat) : null }]]
        : [],
    ),
  );
}

/**
 * A game's photos for `seed`: each band's photos shuffled, then `EQUATOR_PHOTOS` draws, each from
 * a band picked by a fair die over the bands with photos left. Pure in the seed. Empty when the
 * map can't fill a game from at least two bands.
 */
export function dealEquator(map: EquatorMap, seed: number): string[] {
  const ids = Object.keys(map).sort();
  const piles = LAT_BANDS.map((band, i) =>
    seededShuffle(
      ids.filter((id) => latBand(map[id].lat) === band),
      (seed + i * 0x9e3779b9) >>> 0,
    ),
  );
  const total = piles.reduce((n, p) => n + p.length, 0);
  if (total < EQUATOR_PHOTOS || piles.filter((p) => p.length > 0).length < 2) return [];
  const die = mulberry32((seed ^ 0x85ebca6b) >>> 0);
  const out: string[] = [];
  while (out.length < EQUATOR_PHOTOS) {
    const open = piles.filter((p) => p.length > 0);
    const pile = open[Math.min(open.length - 1, Math.floor(die() * open.length))];
    out.push(pile.shift()!);
  }
  return out;
}

/** One photo as it was called. */
export interface EquatorResult {
  id: string;
  picked: LatBand;
  truth: LatBand;
  correct: boolean;
  /** The spot's latitude. */
  lat: number;
  /** The band Atlas's pin lies in and its latitude, or null if it sat the photo out. */
  atlas: LatBand | null;
  atlasLat: number | null;
}

/** Judge a call from the photo's entry. */
export function judgeEquator(id: string, picked: LatBand, entry: EquatorEntry): EquatorResult {
  const truth = latBand(entry.lat);
  return {
    id,
    picked,
    truth,
    correct: picked === truth,
    lat: entry.lat,
    atlas: entry.atlasLat === null ? null : latBand(entry.atlasLat),
    atlasLat: entry.atlasLat,
  };
}

interface Game {
  order: readonly string[];
  results: readonly EquatorResult[];
}

export type EquatorState =
  | { phase: "idle" }
  /** The photo on screen is `order[results.length]`. */
  | (Game & { phase: "picking" })
  /** The answer to `results[results.length - 1]` is shown. */
  | (Game & { phase: "answered" })
  | (Game & { phase: "done" });

export type EquatorAction =
  | {
      type: "start";
      order: readonly string[];
      /** Calls already made to pick up from: play goes on after them. */
      from?: readonly EquatorResult[];
    }
  | { type: "picked"; band: LatBand; entry: EquatorEntry }
  | { type: "next" };

export const initialEquator: EquatorState = { phase: "idle" };

export function equatorReducer(state: EquatorState, action: EquatorAction): EquatorState {
  switch (action.type) {
    case "start": {
      const results = action.from ?? [];
      return results.length >= action.order.length
        ? { phase: "done", order: action.order, results }
        : { phase: "picking", order: action.order, results };
    }
    case "picked": {
      if (state.phase !== "picking") return state;
      const result = judgeEquator(state.order[state.results.length], action.band, action.entry);
      return { ...state, phase: "answered", results: [...state.results, result] };
    }
    case "next": {
      if (state.phase !== "answered") return state;
      return state.results.length >= state.order.length
        ? { ...state, phase: "done" }
        : { ...state, phase: "picking" };
    }
  }
}

/** A game's tally so far: your points, Atlas's, and the photos it pinned. */
export function equatorTotals(results: readonly EquatorResult[]) {
  return {
    right: results.filter((r) => r.correct).length,
    atlasRight: results.filter((r) => r.atlas !== null && r.atlas === r.truth).length,
    atlasPlayed: results.filter((r) => r.atlas !== null).length,
  };
}

/** The answer in words: "38.7° N: mid-latitudes." */
export function equatorTruthLine(result: EquatorResult): string {
  return `${formatLat(result.lat)}: ${LAT_NAME[result.truth].toLowerCase()}.`;
}

/** Atlas's call in words: "Atlas's pin is at 61.2° N, high latitudes: wrong." */
export function equatorAtlasLine(result: EquatorResult): string {
  if (result.atlas === null || result.atlasLat === null) {
    return "Atlas never pinned this photo: no point for it.";
  }
  const verdict = result.atlas === result.truth ? ", and got it." : ": wrong.";
  return `Atlas's pin is at ${formatLat(result.atlasLat)}, ${LAT_NAME[result.atlas].toLowerCase()}${verdict}`;
}

/** Who took the game: "You beat Atlas 4 to 2." */
export function equatorVerdict(right: number, atlasRight: number): string {
  if (right > atlasRight) return `You beat Atlas ${right} to ${atlasRight}.`;
  if (right < atlasRight) return `Atlas wins ${atlasRight} to ${right}.`;
  return `You and Atlas tie on ${right}.`;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The best game this browser has kept, or 0 when none is stored or it can't be read. */
export function loadBestEquator(): number {
  try {
    const raw = storage()?.getItem(BEST_EQUATOR_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" &&
      Number.isInteger(value) &&
      value > 0 &&
      value <= EQUATOR_PHOTOS
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/**
 * Keep a whole game's points if they beat the stored best, and return the best after that. Only
 * a game of `EQUATOR_PHOTOS` photos counts, so games are compared on the same number of calls.
 */
export function rememberEquator(right: number, photos: number): number {
  const best = loadBestEquator();
  if (photos !== EQUATOR_PHOTOS || right <= best) return best;
  try {
    storage()?.setItem(BEST_EQUATOR_KEY, JSON.stringify(right));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return right;
}

/** Where a latitude sits on a pole-to-pole strip, 0 at the South Pole to 1 at the North Pole. */
export function latStripPos(lat: number): number {
  return (Math.min(90, Math.max(-90, lat)) + 90) / 180;
}

/** One stretch of the pole-to-pole strip: a band on one side of the equator. */
export interface LatStripSegment {
  band: LatBand;
  /** Where the stretch starts and ends on the strip, 0 to 1 from the South Pole. */
  from: number;
  to: number;
}

/**
 * The strip from the South Pole to the North Pole cut at every band edge: the four bands south of
 * the equator, outermost first, then the same four north of it, so each band shows twice.
 */
export function latStripSegments(): LatStripSegment[] {
  const edges = [0, ...LAT_EDGES_DEG, 90];
  const north = LAT_BANDS.map((band, i) => ({
    band,
    from: latStripPos(edges[i]),
    to: latStripPos(edges[i + 1]),
  }));
  const south = north
    .map((s) => ({ band: s.band, from: 1 - s.to, to: 1 - s.from }))
    .reverse();
  return [...south, ...north];
}
