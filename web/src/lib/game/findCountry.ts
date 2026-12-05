/**
 * Find the country: Name the country turned around. One country is named and four photos are
 * shown; tap the one taken there. Eight rounds a game, a point for each right tap.
 *
 * The other three photos come from three other countries of the same continent, so Portugal is
 * set against Spain, France and Italy rather than Japan: the game is about what tells neighbours
 * apart. No country is the one to find twice in a game while another can take its turn.
 *
 * Atlas plays along from its own reads: of the four photos it taps the one where it gave the named
 * country the most weight among its top countries, and sits a round out when it listed that
 * country for none of them, so every answer shows whether the model would have found it.
 *
 * The rules live here as a pure reducer so they can be tested without photos. The best game is
 * kept in this browser only, best effort.
 */

import { continentOf } from "@/lib/continents";

import type { AtlasGuess } from "./types";

/** Rounds in a game. */
export const FIND_ROUNDS = 8;
/** Photos to choose from in a round. */
export const FIND_CHOICES = 4;
export const BEST_FIND_KEY = "whereabout:find-country-best";

/** A round as dealt: the country to find and four photos, exactly one taken there. */
export interface FindRound {
  /** The country to find (catalog code, upper case). */
  country: string;
  ids: readonly string[];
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
 * Deal a game of up to `count` rounds from `countries` (photo id → country): each round names a
 * country and sets one of its photos among photos from three other countries of its continent,
 * in a shuffled order, never a photo twice. A country is named again only once every country that
 * could be named has been; the game is shorter only when no continent has four countries left.
 */
export function dealFindRounds(
  countries: Readonly<Record<string, string>>,
  random: () => number,
  count = FIND_ROUNDS,
): FindRound[] {
  // Unused photos by country, each list shuffled so `pop` takes a random one.
  const byCountry = new Map<string, string[]>();
  for (const id of shuffle(Object.keys(countries).sort(), random)) {
    const country = countries[id].toUpperCase();
    if (continentOf(country) === null) continue;
    byCountry.set(country, [...(byCountry.get(country) ?? []), id]);
  }
  const named = new Set<string>();
  const rounds: FindRound[] = [];

  while (rounds.length < count) {
    const byContinent = new Map<string, string[]>();
    for (const country of [...byCountry.keys()].sort()) {
      if (byCountry.get(country)!.length === 0) continue;
      const continent = continentOf(country)!;
      byContinent.set(continent, [...(byContinent.get(continent) ?? []), country]);
    }
    const playable = [...byContinent.values()].filter((list) => list.length >= FIND_CHOICES);
    if (playable.length === 0) break;
    // Countries not yet named go first, wherever any is left.
    const fresh = playable.flatMap((list) => list.filter((c) => !named.has(c)));
    const targets = fresh.length > 0 ? fresh : playable.flat();
    const country = targets[Math.floor(random() * targets.length)];
    // The other photos come from the countries with the most photos left, ties in a random
    // order, so no country runs dry early and cuts the game short.
    const left = (c: string) => byCountry.get(c)!.length;
    const others = shuffle(
      byContinent.get(continentOf(country)!)!.filter((c) => c !== country),
      random,
    )
      .sort((a, b) => left(b) - left(a))
      .slice(0, FIND_CHOICES - 1);
    named.add(country);
    const ids = shuffle([country, ...others], random).map((c) => byCountry.get(c)!.pop()!);
    rounds.push({ country, ids });
  }
  return rounds;
}

/** The weight Atlas gave `country` for a photo among its top countries; 0 when it isn't listed. */
export function atlasWeight(guess: AtlasGuess | null | undefined, country: string): number {
  const code = country.toUpperCase();
  let best = 0;
  for (const t of guess?.topCountries ?? []) {
    if (t.country.toUpperCase() === code && Number.isFinite(t.p) && t.p > best) best = t.p;
  }
  return best;
}

/**
 * The photo Atlas taps for `country`: the one it gave that country the most weight, the first of
 * them on a tie, or null when it listed the country for none of them.
 */
export function atlasFind(
  guesses: readonly (AtlasGuess | null | undefined)[],
  country: string,
): { index: number; p: number } | null {
  return atlasFindWeights(guesses.map((guess) => atlasWeight(guess, country)));
}

/**
 * The photo Atlas taps given the weight it gave the named country on each photo (`atlasWeight`):
 * the heaviest, the first of them on a tie, or null when every weight is 0.
 */
export function atlasFindWeights(weights: readonly number[]): { index: number; p: number } | null {
  let pick: { index: number; p: number } | null = null;
  weights.forEach((p, index) => {
    if (Number.isFinite(p) && p > 0 && (pick === null || p > pick.p)) pick = { index, p };
  });
  return pick;
}

/** How one round came out. */
export interface FindResult {
  /** The photo taken in the named country, and the one you tapped (0 to 3). */
  answer: number;
  pick: number;
  correct: boolean;
  /** The photo Atlas tapped and the weight it gave the country there, or null if it sat out. */
  atlas: { index: number; p: number } | null;
  atlasCorrect: boolean | null;
}

/**
 * Judge a tap on a round whose photos were taken in `countries`, with Atlas's guesses for them.
 * Null when the round doesn't hold exactly one photo of the named country.
 */
export function judgeFind(
  round: FindRound,
  pick: number,
  countries: readonly string[],
  guesses: readonly (AtlasGuess | null | undefined)[],
): FindResult | null {
  return judgeFindWeights(
    round,
    pick,
    countries,
    guesses.map((guess) => atlasWeight(guess, round.country)),
  );
}

/**
 * Judge a tap as `judgeFind` does, from the weight Atlas gave the named country on each photo
 * rather than its whole guesses: what today's game keeps of a round to judge it again.
 */
export function judgeFindWeights(
  round: FindRound,
  pick: number,
  countries: readonly string[],
  weights: readonly number[],
): FindResult | null {
  const target = round.country.toUpperCase();
  const matches = countries.flatMap((c, i) => (c.toUpperCase() === target ? [i] : []));
  if (matches.length !== 1 || !Number.isInteger(pick) || pick < 0 || pick >= countries.length) {
    return null;
  }
  const answer = matches[0];
  const atlas = atlasFindWeights(weights);
  return {
    answer,
    pick,
    correct: pick === answer,
    atlas,
    atlasCorrect: atlas === null ? null : atlas.index === answer,
  };
}

interface Game {
  rounds: readonly FindRound[];
  /** The round on screen. */
  index: number;
  results: readonly FindResult[];
}

export type FindState =
  | { phase: "idle" }
  | (Game & { phase: "picking" })
  | (Game & { phase: "answered" })
  | (Game & { phase: "finished" });

export type FindAction =
  | {
      type: "start";
      rounds: readonly FindRound[];
      /** Rounds already answered, for today's game picked back up after a reload. */
      from?: readonly FindResult[];
    }
  | {
      type: "picked";
      pick: number;
      /** Where the round's photos were really taken (catalog country codes), in order. */
      countries: readonly string[];
      /** Atlas's guesses for them, in order. */
      atlas: readonly (AtlasGuess | null | undefined)[];
    }
  | { type: "next" };

export const initialFind: FindState = { phase: "idle" };

export function findReducer(state: FindState, action: FindAction): FindState {
  switch (action.type) {
    case "start": {
      // A resume longer than the deal can't be the deal's, so it starts afresh.
      const from = action.from && action.from.length <= action.rounds.length ? action.from : [];
      const game: Game = { rounds: action.rounds, index: from.length, results: [...from] };
      return from.length >= action.rounds.length
        ? { phase: "finished", ...game }
        : { phase: "picking", ...game };
    }
    case "picked": {
      if (state.phase !== "picking") return state;
      const result = judgeFind(
        state.rounds[state.index],
        action.pick,
        action.countries,
        action.atlas,
      );
      if (!result) return state;
      return { ...state, phase: "answered", results: [...state.results, result] };
    }
    case "next": {
      if (state.phase !== "answered") return state;
      const index = state.index + 1;
      return index >= state.rounds.length
        ? { ...state, phase: "finished" }
        : { ...state, phase: "picking", index };
    }
  }
}

/** Right taps so far. */
export function findScore(results: readonly FindResult[]): number {
  return results.filter((r) => r.correct).length;
}

/** Atlas's right taps over the rounds it played, and how many it played. */
export function atlasFindScore(results: readonly FindResult[]): { right: number; played: number } {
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

/** The best game's right taps this browser has kept, or 0 when none is stored or readable. */
export function loadBestFind(): number {
  try {
    const raw = storage()?.getItem(BEST_FIND_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= FIND_ROUNDS
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/**
 * Keep a whole game's right taps if they beat the stored best, and return the best after that.
 * Only a game of `FIND_ROUNDS` rounds counts, so games are compared on the same number of rounds.
 */
export function rememberFind(right: number, rounds: number): number {
  const best = loadBestFind();
  if (rounds !== FIND_ROUNDS || right <= best) return best;
  try {
    storage()?.setItem(BEST_FIND_KEY, JSON.stringify(right));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return right;
}
