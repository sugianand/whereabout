/**
 * Same country?: two photos side by side, and the player calls whether they were taken in the
 * same country or in two different ones. Eight pairs a game, a point for each right call.
 *
 * Half the pairs are two photos of one country and half are two photos from different countries
 * of the same continent, so "different" is never a free call across an ocean: Lisbon against
 * Madrid, not Lisbon against Lima. The kinds come in a shuffled order, so the run of answers
 * gives nothing away either.
 *
 * Atlas plays along from its own reads: it calls "same" when it picked one country for both
 * photos (`atlasPick`), so every answer shows whether the model would have told them apart.
 *
 * The rules live here as a pure reducer so they can be tested without photos. The best game is
 * kept in this browser only, best effort.
 */

import { continentOf } from "@/lib/continents";

import type { GameRecord } from "./deck";
import { atlasPick } from "./secondOpinion";
import type { AtlasGuess } from "./types";

/** Pairs in a game. */
export const SAME_PAIRS = 8;
export const BEST_SAME_KEY = "whereabout:same-country-best";

/** The pair's ids as dealt, and whether they were dealt from one country. */
export interface SamePair {
  ids: readonly [string, string];
  same: boolean;
}

/** The player's call on a pair: true for "same country". */
export type SameCall = boolean;

/**
 * The photos the game can deal, by their catalog country: those Atlas named a country for, in a
 * country with a known continent, so Atlas can make its call and a "different" pair can be
 * dealt from one continent. A few bytes a photo for the browser.
 */
export function sameCountries(records: readonly GameRecord[]): Record<string, string> {
  return Object.fromEntries(
    records
      .filter(
        (r) =>
          r.atlas !== null &&
          atlasPick(r.atlas)?.country != null &&
          continentOf(r.photo.country) !== null,
      )
      .map((r) => [r.photo.id, r.photo.country.toUpperCase()]),
  );
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Deal a game of up to `count` pairs from `countries` (photo id → country): half from one country
 * and half from two countries of one continent, in a shuffled order, never a photo twice. When the
 * pool runs out of one kind the other fills in; the game is shorter only when neither can.
 */
export function dealSamePairs(
  countries: Readonly<Record<string, string>>,
  random: () => number,
  count = SAME_PAIRS,
): SamePair[] {
  // Unused photos by country, each list shuffled so `pop` takes a random one.
  const byCountry = new Map<string, string[]>();
  for (const id of shuffle(Object.keys(countries).sort(), random)) {
    const country = countries[id];
    byCountry.set(country, [...(byCountry.get(country) ?? []), id]);
  }
  const left = (country: string) => byCountry.get(country)!.length;

  const dealSame = (): SamePair | null => {
    const options = [...byCountry.keys()].sort().filter((c) => left(c) >= 2);
    if (options.length === 0) return null;
    const country = options[Math.floor(random() * options.length)];
    const photos = byCountry.get(country)!;
    return { ids: [photos.pop()!, photos.pop()!], same: true };
  };

  const dealDifferent = (): SamePair | null => {
    const byContinent = new Map<string, string[]>();
    for (const country of [...byCountry.keys()].sort()) {
      if (left(country) === 0) continue;
      const continent = continentOf(country)!;
      byContinent.set(continent, [...(byContinent.get(continent) ?? []), country]);
    }
    // A country with exactly two photos left is a whole one-country pair, so a continent's other
    // countries go first wherever two of them can make the pair without it.
    const options = [...byContinent.values()]
      .filter((list) => list.length >= 2)
      .map((list) => {
        const spare = list.filter((c) => left(c) !== 2);
        return spare.length >= 2 ? spare : list;
      });
    if (options.length === 0) return null;
    const [a, b] = shuffle(options[Math.floor(random() * options.length)], random);
    return { ids: [byCountry.get(a)!.pop()!, byCountry.get(b)!.pop()!], same: false };
  };

  const kinds = shuffle(
    Array.from({ length: count }, (_, i) => i % 2 === 0),
    random,
  );
  const pairs: SamePair[] = [];
  for (const same of kinds) {
    const pair = same ? (dealSame() ?? dealDifferent()) : (dealDifferent() ?? dealSame());
    if (!pair) break;
    pairs.push(pair);
  }
  return pairs;
}

/** The country Atlas picked for a photo, or null when it named none. */
export function atlasCountry(guess: AtlasGuess | null): string | null {
  const country = guess ? atlasPick(guess)?.country : null;
  return country ? country.toUpperCase() : null;
}

/** How one pair came out. */
export interface SameResult {
  /** Whether the two photos were taken in one country. */
  same: boolean;
  call: SameCall;
  correct: boolean;
  /** The countries Atlas picked for the two photos, or null where it named none. */
  atlas: readonly [string, string] | null;
  /** Atlas's call (one country picked for both) and whether it was right; null if it sat out. */
  atlasCall: SameCall | null;
  atlasCorrect: boolean | null;
}

/** Judge a call on a pair taken in `countries`, with Atlas's picks for the two photos. */
export function judgeSame(
  call: SameCall,
  countries: readonly [string, string],
  atlas: readonly [string | null, string | null],
): SameResult {
  const same = countries[0].toUpperCase() === countries[1].toUpperCase();
  const [a, b] = atlas;
  const atlasPicks = a !== null && b !== null ? ([a, b] as const) : null;
  const atlasCall = atlasPicks ? atlasPicks[0] === atlasPicks[1] : null;
  return {
    same,
    call,
    correct: call === same,
    atlas: atlasPicks,
    atlasCall,
    atlasCorrect: atlasCall === null ? null : atlasCall === same,
  };
}

interface Game {
  pairs: readonly SamePair[];
  /** The pair on screen. */
  index: number;
  results: readonly SameResult[];
}

export type SameState =
  | { phase: "idle" }
  | (Game & { phase: "calling" })
  | (Game & { phase: "answered" })
  | (Game & { phase: "finished" });

export type SameAction =
  | {
      type: "start";
      pairs: readonly SamePair[];
      /** Pairs already called, for today's game picked back up after a reload. */
      from?: readonly SameResult[];
    }
  | {
      type: "called";
      call: SameCall;
      /** Where the pair's photos were really taken (catalog country codes). */
      countries: readonly [string, string];
      /** The countries Atlas picked for them, or null where it named none. */
      atlas: readonly [string | null, string | null];
    }
  | { type: "next" };

export const initialSame: SameState = { phase: "idle" };

export function sameReducer(state: SameState, action: SameAction): SameState {
  switch (action.type) {
    case "start": {
      // A resume longer than the deal can't be the deal's, so it starts afresh.
      const from = action.from && action.from.length <= action.pairs.length ? action.from : [];
      const game: Game = { pairs: action.pairs, index: from.length, results: [...from] };
      return from.length >= action.pairs.length
        ? { phase: "finished", ...game }
        : { phase: "calling", ...game };
    }
    case "called": {
      if (state.phase !== "calling") return state;
      const result = judgeSame(action.call, action.countries, action.atlas);
      return { ...state, phase: "answered", results: [...state.results, result] };
    }
    case "next": {
      if (state.phase !== "answered") return state;
      const index = state.index + 1;
      return index >= state.pairs.length
        ? { ...state, phase: "finished" }
        : { ...state, phase: "calling", index };
    }
  }
}

/** Right calls so far. */
export function sameScore(results: readonly SameResult[]): number {
  return results.filter((r) => r.correct).length;
}

/** Atlas's right calls over the pairs it played, and how many it played. */
export function atlasSameScore(results: readonly SameResult[]): { right: number; played: number } {
  let right = 0;
  let played = 0;
  for (const r of results) {
    if (r.atlasCorrect === null) continue;
    played += 1;
    if (r.atlasCorrect) right += 1;
  }
  return { right, played };
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The best game's right calls this browser has kept, or 0 when none is stored or readable. */
export function loadBestSame(): number {
  try {
    const raw = storage()?.getItem(BEST_SAME_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= SAME_PAIRS
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/**
 * Keep a whole game's right calls if they beat the stored best, and return the best after that.
 * Only a game of `SAME_PAIRS` pairs counts, so games are compared on the same number of pairs.
 */
export function rememberSame(right: number, pairs: number): number {
  const best = loadBestSame();
  if (pairs !== SAME_PAIRS || right <= best) return best;
  try {
    storage()?.setItem(BEST_SAME_KEY, JSON.stringify(right));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return right;
}
