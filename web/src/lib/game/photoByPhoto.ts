/**
 * Photo by photo: one country, up to four of its photos, four names. Name the country after the
 * first photo for 4 points, or show another for one point less each time; a wrong name scores
 * nothing. Five countries a game, 20 points at most.
 *
 * The names are Name the country's (`nameOptions`): the truth and three more from its continent,
 * from the countries the globe draws, worked out from the game's seed rather than held in state.
 *
 * Atlas plays the same country from its own probabilities, photo by photo. After each photo it
 * pools what it gave each of the four names over the photos it has seen, as independent evidence
 * (summed logs, `atlasBlend`), and names the leader once the pool gives it `ATLAS_SURE` of the
 * four, or after the last photo whatever it says. It never sees the answer before it names one,
 * so its points follow the same rule as yours.
 *
 * The rules live here as a pure reducer so they can be tested without photos. The best game is
 * kept in this browser only, best effort.
 */

import { hashSeed, seededShuffle } from "./daily";
import type { GameRecord } from "./deck";
import { atlasP, nameIds, nameOptions, type CountryPool } from "./nameCountry";
import type { Regions } from "./regions";
import type { AtlasGuess } from "./types";

export const PBP_COUNTRIES = 5;
/** Photos a country can show, and the points a right name after the first one scores. */
export const PBP_PHOTOS = 4;
export const PBP_MAX = PBP_COUNTRIES * PBP_PHOTOS;
export const BEST_PBP_KEY = "whereabout:photo-by-photo-best";
/** How much of the four Atlas's pooled read must give one name before it says it. */
export const ATLAS_SURE = 0.6;
/**
 * The least a name counts for on one photo when Atlas's read of it is pooled. Atlas only keeps
 * countries it gave half a percent or more, so a name it left out isn't ruled out for good by one
 * photo: another photo can still bring it back.
 */
export const ATLAS_FLOOR = 0.001;

/**
 * The countries a game can deal, each with its photos in deck order: photos Name the country
 * could deal (a country the globe draws, on a continent with a game's worth of photos) that Atlas
 * guessed, from countries with at least `PBP_PHOTOS` of them.
 */
export function pbpCountries(
  records: readonly GameRecord[],
  streakIds: readonly string[],
  regions: Regions,
): Record<string, string[]> {
  const dealable = new Set(nameIds(streakIds, regions));
  const by: Record<string, string[]> = {};
  for (const r of records) {
    if (!r.atlas || !dealable.has(r.photo.id)) continue;
    (by[r.photo.country] ??= []).push(r.photo.id);
  }
  return Object.fromEntries(
    Object.entries(by)
      .filter(([, ids]) => ids.length >= PBP_PHOTOS)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

/** One country of a game: the country and the photos it shows, in the order they come. */
export interface PbpRound {
  country: string;
  ids: string[];
}

/**
 * A game from `seed`: `PBP_COUNTRIES` different countries, each with `PBP_PHOTOS` of its photos in
 * a shuffled order. Fewer when fewer countries can be dealt. Pure in `seed`.
 */
export function dealPbp(countries: Record<string, readonly string[]>, seed: number): PbpRound[] {
  const names = Object.keys(countries).sort();
  return seededShuffle(names, seed)
    .slice(0, PBP_COUNTRIES)
    .map((country) => ({
      country,
      ids: seededShuffle(countries[country]!, hashSeed(`${seed}:${country}`)).slice(0, PBP_PHOTOS),
    }));
}

/** The four names for a country in a game seeded `seed`. */
export function pbpOptions(country: string, pool: CountryPool, seed: number): string[] {
  return nameOptions(country, pool, hashSeed(`whereabout:photo-by-photo:${seed}:${country}`));
}

/** What a name scores after `shown` photos: 4 after one, down to 1 after four; nothing if wrong. */
export function pbpPoints(shown: number, correct: boolean): number {
  return correct ? Math.max(0, PBP_PHOTOS + 1 - shown) : 0;
}

/**
 * Atlas's pooled read of `options` over `guesses`: each photo's probabilities for the four, at
 * least `ATLAS_FLOOR`, multiplied together and scaled to sum to 1. Highest first, the earlier
 * name on a tie.
 */
export function atlasBlend(
  guesses: readonly AtlasGuess[],
  options: readonly string[],
): { country: string; p: number }[] {
  const logs = options.map((country) =>
    guesses.reduce((sum, g) => sum + Math.log(Math.max(ATLAS_FLOOR, atlasP(g, country))), 0),
  );
  const top = Math.max(...logs);
  const weights = logs.map((l) => Math.exp(l - top));
  const total = weights.reduce((a, b) => a + b, 0);
  return options
    .map((country, i) => ({ country, p: weights[i]! / total, i }))
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .map(({ country, p }) => ({ country, p }));
}

/** Atlas's play of one country. */
export interface AtlasPbp {
  /** The name it said, after how many photos, and how much of the four its pool gave it. */
  picked: string;
  shown: number;
  p: number;
  correct: boolean;
  points: number;
}

/**
 * Atlas's play over a country's photos in the order they come: the first photo count where its
 * pooled read gives a name `ATLAS_SURE`, or the last photo. Null when it guessed none of them.
 */
export function atlasPbp(
  guesses: readonly (AtlasGuess | null)[],
  options: readonly string[],
  truth: string,
): AtlasPbp | null {
  if (options.length === 0 || guesses.every((g) => g === null)) return null;
  for (let shown = 1; shown <= guesses.length; shown++) {
    const seen = guesses.slice(0, shown).filter((g): g is AtlasGuess => g !== null);
    if (seen.length === 0) continue;
    const [lead] = atlasBlend(seen, options);
    if (lead!.p >= ATLAS_SURE || shown === guesses.length) {
      const correct = lead!.country === truth;
      return {
        picked: lead!.country,
        shown,
        p: lead!.p,
        correct,
        points: pbpPoints(shown, correct),
      };
    }
  }
  return null;
}

/** One country played. */
export interface PbpResult {
  country: string;
  picked: string;
  shown: number;
  points: number;
  atlas: AtlasPbp | null;
}

interface Game {
  rounds: readonly PbpRound[];
  index: number;
  results: readonly PbpResult[];
}

export type PbpState =
  | { phase: "idle" }
  /** Nothing to deal. */
  | { phase: "none" }
  /** `shown` photos of the country on screen, waiting for a name or another photo. */
  | (Game & { phase: "naming"; shown: number })
  | (Game & { phase: "answered"; result: PbpResult })
  | { phase: "finished"; rounds: readonly PbpRound[]; results: readonly PbpResult[] };

export type PbpAction =
  /** `from`: countries already named, in order, to pick a game up after them (today's game). */
  | { type: "start"; rounds: readonly PbpRound[]; from?: readonly PbpResult[] }
  /** Show the next photo; ignored once every photo is out. */
  | { type: "more" }
  | {
      type: "picked";
      /** The name tapped; ignored unless it is one of `options`. */
      country: string;
      options: readonly string[];
      /** Atlas's guesses on the country's photos, in the order they come. */
      atlas: readonly (AtlasGuess | null)[];
    }
  | { type: "next" };

export const initialPbp: PbpState = { phase: "idle" };

export function pbpReducer(state: PbpState, action: PbpAction): PbpState {
  switch (action.type) {
    case "start": {
      const { rounds } = action;
      if (rounds.length === 0) return { phase: "none" };
      const results = action.from ?? [];
      if (results.length >= rounds.length) return { phase: "finished", rounds, results };
      return { phase: "naming", rounds, index: results.length, results, shown: 1 };
    }
    case "more": {
      if (state.phase !== "naming") return state;
      const photos = state.rounds[state.index]!.ids.length;
      return state.shown >= photos ? state : { ...state, shown: state.shown + 1 };
    }
    case "picked": {
      if (state.phase !== "naming" || !action.options.includes(action.country)) return state;
      const { country } = state.rounds[state.index]!;
      const correct = action.country === country;
      const result: PbpResult = {
        country,
        picked: action.country,
        shown: state.shown,
        points: pbpPoints(state.shown, correct),
        atlas: atlasPbp(action.atlas, action.options, country),
      };
      const { rounds, index, results } = state;
      return { phase: "answered", rounds, index, results: [...results, result], result };
    }
    case "next": {
      if (state.phase !== "answered") return state;
      const { rounds, index, results } = state;
      return index + 1 >= rounds.length
        ? { phase: "finished", rounds, results }
        : { phase: "naming", rounds, index: index + 1, results, shown: 1 };
    }
  }
}

/** Both sides' points over `results`, and how many countries each named right. */
export function pbpTotals(results: readonly PbpResult[]) {
  let you = 0;
  let atlas = 0;
  let right = 0;
  let atlasRight = 0;
  for (const r of results) {
    you += r.points;
    atlas += r.atlas?.points ?? 0;
    if (r.picked === r.country) right++;
    if (r.atlas?.correct) atlasRight++;
  }
  return { you, atlas, right, atlasRight };
}

/**
 * A place without its last part, the country the catalog names it in ("Darwin, Australia" →
 * "Darwin"), so a country's four places read as one short line. A place of one part is kept.
 */
export function placeOnly(place: string): string {
  const parts = place.split(", ");
  return parts.length > 1 ? parts.slice(0, -1).join(", ") : place;
}

/** "1 photo", "3 photos". */
export function photosWord(n: number): string {
  return `${n} photo${n === 1 ? "" : "s"}`;
}

/** "1 point", "3 points". */
export function pointsWord(n: number): string {
  return `${n} point${n === 1 ? "" : "s"}`;
}

/** Who came out ahead over a whole game. */
export function pbpVerdict(you: number, atlas: number): string {
  if (you > atlas) return "You beat Atlas";
  if (you < atlas) return "Atlas wins this one";
  return "Level with Atlas";
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The best whole game this browser has kept, or 0 when none is stored or it can't be read. */
export function loadBestPbp(): number {
  try {
    const raw = storage()?.getItem(BEST_PBP_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= PBP_MAX
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/** Keep a whole game's points if they beat the stored best, and return the best after that. */
export function rememberPbp(points: number): number {
  const best = loadBestPbp();
  if (points <= best) return best;
  try {
    storage()?.setItem(BEST_PBP_KEY, JSON.stringify(points));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return points;
}
