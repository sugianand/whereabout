/**
 * How far to the sea?: one photo and four bands, from the coast to far inland. The player calls
 * how far the spot is from the sea, six photos a game, a point a right band, against Atlas's own
 * pin for the same photos measured the same way.
 *
 * The truth is the photo's distance to the nearest coastline of Natural Earth's 1:50m land
 * (src/lib/seaDistance.ts), measured at build time with Atlas's pin's, so the page carries each
 * dealable photo's distances (`SeaMap`) as What's on the ground? carries its covers. A photo too
 * close to the edge of a band (within `EDGE_MARGIN` of it either way) is left out of the deck:
 * the coastline is drawn at 1:50m, and a call shouldn't hang on a few kilometres of it.
 *
 * The catalog leans to the coast, so a deck in catalog proportions would make "always the coast"
 * a fair strategy. `dealSea` deals evenly instead: each photo's band is drawn by a fair die over
 * the bands that still have photos, then a photo from that band's shuffled pile.
 *
 * The rules are a pure reducer, tested without photos. The best game is kept in this browser
 * only, best effort.
 */

import { KM_PER_MILE, type Units } from "@/lib/units";

import { mulberry32, seededShuffle } from "./daily";

export const BEST_SEA_KEY = "whereabout:to-the-sea-best";
/** Photos in a game, and so the most a game can score. */
export const SEA_PHOTOS = 6;

export const SEA_BANDS = ["coast", "near", "inland", "far"] as const;
export type SeaBand = (typeof SEA_BANDS)[number];

/** Where each band ends, in km: the coast is under 10 km, near the sea under 100, and so on. */
export const SEA_EDGES_KM = [10, 100, 500] as const;
/** A photo within this factor of a band's edge, either side, is too close to call. */
export const EDGE_MARGIN = 1.25;

/** Each band's name on its button and the band. */
export const SEA_NAME: Record<SeaBand, string> = {
  coast: "On the coast",
  near: "Near the sea",
  inland: "Inland",
  far: "Far inland",
};

/** Each dealable photo's distance to the sea, and Atlas's pin's (null where it didn't pin). */
export interface SeaEntry {
  km: number;
  atlasKm: number | null;
}
export type SeaMap = Readonly<Record<string, SeaEntry>>;

/** The band a distance from the sea falls in. */
export function seaBand(km: number): SeaBand {
  const i = SEA_EDGES_KM.findIndex((edge) => km < edge);
  return SEA_BANDS[i === -1 ? SEA_BANDS.length - 1 : i];
}

/** True when `km` is clearly inside its band: not within `EDGE_MARGIN` of either edge. */
export function clearOfEdges(km: number): boolean {
  return SEA_EDGES_KM.every((edge) => km < edge / EDGE_MARGIN || km >= edge * EDGE_MARGIN);
}

/** A band edge in the player's units, rounded the way a person would say it. */
function edge(km: number, units: Units): string {
  return units === "km" ? `${km} km` : `${Math.round(km / KM_PER_MILE)} mi`;
}

/** What a band spans, in the player's units: "under 10 km", "10 to 100 km", "over 500 km". */
export function seaSpan(band: SeaBand, units: Units): string {
  const i = SEA_BANDS.indexOf(band);
  if (i === 0) return `under ${edge(SEA_EDGES_KM[0], units)}`;
  if (i === SEA_BANDS.length - 1) return `over ${edge(SEA_EDGES_KM[i - 1], units)}`;
  const [from, to] = [edge(SEA_EDGES_KM[i - 1], units), edge(SEA_EDGES_KM[i], units)];
  return `${from.split(" ")[0]} to ${to}`;
}

/**
 * The deck: every photo whose distance to the sea is measured and clear of the bands' edges,
 * with Atlas's pin's distance where it pinned one. Distances are kept to a tenth of a km.
 */
export function seaMap(
  photos: readonly { id: string; km: number | null; atlasKm: number | null }[],
): Record<string, SeaEntry> {
  const tenth = (km: number) => Math.round(km * 10) / 10;
  return Object.fromEntries(
    photos.flatMap((p) =>
      p.km !== null && Number.isFinite(p.km) && p.km >= 0 && clearOfEdges(p.km)
        ? [
            [
              p.id,
              {
                km: tenth(p.km),
                atlasKm: p.atlasKm !== null && Number.isFinite(p.atlasKm) ? tenth(p.atlasKm) : null,
              },
            ],
          ]
        : [],
    ),
  );
}

/**
 * A game's photos for `seed`: each band's photos shuffled, then `SEA_PHOTOS` draws, each from a
 * band picked by a fair die over the bands with photos left. Pure in the seed. Empty when the map
 * can't fill a game from at least two bands.
 */
export function dealSea(sea: SeaMap, seed: number): string[] {
  const ids = Object.keys(sea).sort();
  const piles = SEA_BANDS.map((band, i) =>
    seededShuffle(
      ids.filter((id) => seaBand(sea[id].km) === band),
      (seed + i * 0x9e3779b9) >>> 0,
    ),
  );
  const total = piles.reduce((n, p) => n + p.length, 0);
  if (total < SEA_PHOTOS || piles.filter((p) => p.length > 0).length < 2) return [];
  const die = mulberry32((seed ^ 0x85ebca6b) >>> 0);
  const out: string[] = [];
  while (out.length < SEA_PHOTOS) {
    const open = piles.filter((p) => p.length > 0);
    const pile = open[Math.min(open.length - 1, Math.floor(die() * open.length))];
    out.push(pile.shift()!);
  }
  return out;
}

/** One photo as it was called. */
export interface SeaResult {
  id: string;
  picked: SeaBand;
  truth: SeaBand;
  correct: boolean;
  /** How far the spot is from the sea. */
  km: number;
  /** The band Atlas's pin lies in and how far that pin is from the sea, or null if it sat out. */
  atlas: SeaBand | null;
  atlasKm: number | null;
}

/** Judge a call from the photo's entry. */
export function judgeSea(id: string, picked: SeaBand, entry: SeaEntry): SeaResult {
  const truth = seaBand(entry.km);
  const atlas = entry.atlasKm === null ? null : seaBand(entry.atlasKm);
  return {
    id,
    picked,
    truth,
    correct: picked === truth,
    km: entry.km,
    atlas,
    atlasKm: entry.atlasKm,
  };
}

interface Game {
  order: readonly string[];
  results: readonly SeaResult[];
}

export type SeaState =
  | { phase: "idle" }
  /** The photo on screen is `order[results.length]`. */
  | (Game & { phase: "picking" })
  /** The answer to `results[results.length - 1]` is shown. */
  | (Game & { phase: "answered" })
  | (Game & { phase: "done" });

export type SeaAction =
  | {
      type: "start";
      order: readonly string[];
      /** Calls already made to pick up from: play goes on after them. */
      from?: readonly SeaResult[];
    }
  | { type: "picked"; band: SeaBand; entry: SeaEntry }
  | { type: "next" };

export const initialSea: SeaState = { phase: "idle" };

export function seaReducer(state: SeaState, action: SeaAction): SeaState {
  switch (action.type) {
    case "start": {
      const results = action.from ?? [];
      return results.length >= action.order.length
        ? { phase: "done", order: action.order, results }
        : { phase: "picking", order: action.order, results };
    }
    case "picked": {
      if (state.phase !== "picking") return state;
      const result = judgeSea(state.order[state.results.length], action.band, action.entry);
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
export function seaTotals(results: readonly SeaResult[]) {
  return {
    right: results.filter((r) => r.correct).length,
    atlasRight: results.filter((r) => r.atlas !== null && r.atlas === r.truth).length,
    atlasPlayed: results.filter((r) => r.atlas !== null).length,
  };
}

/** How many bands apart two calls are: 0 for right, 1 for a neighbouring band, and so on. */
export function bandsOff(a: SeaBand, b: SeaBand): number {
  return Math.abs(SEA_BANDS.indexOf(a) - SEA_BANDS.indexOf(b));
}

/** The answer in words: "142 km from the sea: inland." */
export function seaTruthLine(result: SeaResult, format: (km: number) => string): string {
  return `${format(result.km)} from the sea: ${SEA_NAME[result.truth].toLowerCase()}.`;
}

/** Atlas's call in words: "Atlas's pin is 1,204 km from the sea, far inland: wrong." */
export function seaAtlasLine(result: SeaResult, format: (km: number) => string): string {
  if (result.atlas === null || result.atlasKm === null) {
    return "Atlas never pinned this photo: no point for it.";
  }
  const verdict = result.atlas === result.truth ? ", and got it." : ": wrong.";
  return `Atlas's pin is ${format(result.atlasKm)} from the sea, ${SEA_NAME[result.atlas].toLowerCase()}${verdict}`;
}

/** Who took the game: "You beat Atlas 4 to 2." */
export function seaVerdict(right: number, atlasRight: number): string {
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
export function loadBestSea(): number {
  try {
    const raw = storage()?.getItem(BEST_SEA_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= SEA_PHOTOS
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/**
 * Keep a whole game's points if they beat the stored best, and return the best after that. Only
 * a game of `SEA_PHOTOS` photos counts, so games are compared on the same number of calls.
 */
export function rememberSea(right: number, photos: number): number {
  const best = loadBestSea();
  if (photos !== SEA_PHOTOS || right <= best) return best;
  try {
    storage()?.setItem(BEST_SEA_KEY, JSON.stringify(right));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return right;
}
