/**
 * Next door: one photo, and three more; tap the one taken nearest to it. Eight rounds a game, a
 * point for each right tap.
 *
 * The game is about reading how far apart places are from what they look like, so each round's
 * three photos are a set made at build time (`nextDoorSets`): one of the photo's near neighbours
 * and two that are clearly further off (at least `MIN_RATIO` times as far and `MIN_GAP_KM`
 * further), taken from the same continent wherever it has enough, so Portugal's neighbour is set
 * against Sweden and Poland rather than Peru. A set lists its three photos in id order, never by
 * distance, and the page ships no coordinates, so it can't give the answer away; where each photo
 * was taken arrives with its record and the tap is judged from those.
 *
 * Atlas plays along from its own pins: it taps the photo it pinned nearest to its pin for the
 * first, and sits out a round where it didn't pin all four, so every answer shows whether the
 * model's sense of place would have told the neighbours apart.
 *
 * The rules live here as a pure reducer so they can be tested without photos. The best game is
 * kept in this browser only, best effort.
 */

import { continentOf } from "@/lib/continents";
import { haversineKm, type LngLat } from "@/lib/geo";

import { hashSeed, mulberry32 } from "./daily";
import type { GameRecord } from "./deck";
import type { AtlasGuess } from "./types";

/** Rounds in a game. */
export const NEXT_DOOR_ROUNDS = 8;
/** Photos to choose from in a round. */
export const NEXT_DOOR_CHOICES = 3;
export const BEST_NEXT_DOOR_KEY = "whereabout:next-door-best";

/** A photo's neighbour is picked from its nearest few, so it isn't always the very nearest. */
export const NEAR_RANK = 6;
/** Photos closer than this are the same spot, too easy to call; they are never the neighbour. */
export const MIN_NEAR_KM = 10;
/** Every other photo is at least this many times as far from the first as its neighbour... */
export const MIN_RATIO = 1.5;
/** ...and at least this much further, so no round hangs on a few kilometres. */
export const MIN_GAP_KM = 300;

/** A round as dealt: the photo, and three photos to choose the nearest of. */
export interface NextDoorRound {
  anchor: string;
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

const place = (r: GameRecord): LngLat => ({ lng: r.photo.lng, lat: r.photo.lat });

/**
 * One set for each photo Atlas pinned that can have one, at build time: a near neighbour picked
 * from its `NEAR_RANK` nearest (none closer than `MIN_NEAR_KM`), and two photos at least
 * `MIN_RATIO` times as far and `MIN_GAP_KM` further, from the same continent where two such photos
 * exist. Picks are seeded by the photo's id, so a build makes the same sets every time. The three
 * are listed in id order.
 */
export function nextDoorSets(records: readonly GameRecord[]): NextDoorRound[] {
  const pool = records.filter(
    (r) => r.atlas !== null && Number.isFinite(r.photo.lat) && Number.isFinite(r.photo.lng),
  );
  const sets: NextDoorRound[] = [];
  for (const anchor of pool) {
    const random = mulberry32(hashSeed(`next-door:${anchor.photo.id}`));
    const from = place(anchor);
    const others = pool
      .filter((r) => r.photo.id !== anchor.photo.id)
      .map((r) => ({ r, km: haversineKm(from, place(r)) }))
      .sort((a, b) => a.km - b.km || a.r.photo.id.localeCompare(b.r.photo.id));
    const continent = continentOf(anchor.photo.country);
    // The photos far enough from the first to stand against a neighbour `km` away.
    const decoysFor = (km: number) => {
      const floor = Math.max(km * MIN_RATIO, km + MIN_GAP_KM);
      const far = others.filter((o) => o.km >= floor);
      const local = far.filter((o) => continent && continentOf(o.r.photo.country) === continent);
      return local.length >= NEXT_DOOR_CHOICES - 1 ? local : far;
    };
    const near = others
      .filter((o) => o.km >= MIN_NEAR_KM)
      .slice(0, NEAR_RANK)
      .filter((o) => decoysFor(o.km).length >= NEXT_DOOR_CHOICES - 1);
    if (near.length === 0) continue;
    const neighbour = near[Math.floor(random() * near.length)];
    const picked = shuffle(decoysFor(neighbour.km), random).slice(0, NEXT_DOOR_CHOICES - 1);
    sets.push({
      anchor: anchor.photo.id,
      ids: [neighbour, ...picked].map((o) => o.r.photo.id).sort(),
    });
  }
  return sets;
}

/**
 * Deal a game of up to `count` rounds from the sets: each round a set in a random order, its
 * three photos shuffled, never a photo twice in a game. Shorter only when the sets run out.
 */
export function dealNextDoor(
  sets: readonly NextDoorRound[],
  random: () => number,
  count = NEXT_DOOR_ROUNDS,
): NextDoorRound[] {
  const used = new Set<string>();
  const rounds: NextDoorRound[] = [];
  for (const set of shuffle(sets, random)) {
    if (rounds.length >= count) break;
    const all = [set.anchor, ...set.ids];
    if (set.ids.length !== NEXT_DOOR_CHOICES || all.some((id) => used.has(id))) continue;
    if (new Set(all).size !== all.length) continue;
    all.forEach((id) => used.add(id));
    rounds.push({ anchor: set.anchor, ids: shuffle(set.ids, random) });
  }
  return rounds;
}

/**
 * The photo Atlas taps: the one it pinned nearest to its pin for the first photo, the first of
 * them on a tie, with how far apart those pins were. Null when it didn't pin all four.
 */
export function atlasNextDoor(
  anchor: LngLat | null | undefined,
  guesses: readonly (LngLat | null | undefined)[],
): { index: number; km: number } | null {
  if (!anchor || guesses.length === 0 || guesses.some((g) => !g)) return null;
  let pick: { index: number; km: number } | null = null;
  guesses.forEach((guess, index) => {
    const km = haversineKm(anchor, guess!);
    if (!Number.isFinite(km)) return;
    if (pick === null || km < pick.km) pick = { index, km };
  });
  return pick;
}

/** How one round came out. */
export interface NextDoorResult {
  /** The photo taken nearest to the first, and the one you tapped (0 to 2). */
  answer: number;
  pick: number;
  correct: boolean;
  /** How far each photo was taken from the first, in order. */
  km: readonly number[];
  /** The photo Atlas tapped and how far apart its two pins were, or null if it sat out. */
  atlas: { index: number; km: number } | null;
  atlasCorrect: boolean | null;
}

/**
 * Judge a tap from where the first photo and the three were really taken, with Atlas's pins for
 * them. Null when the places don't line up with the round, or no photo is clearly nearest (the
 * nearest less than a kilometre ahead of the next).
 */
export function judgeNextDoor(
  round: NextDoorRound,
  pick: number,
  anchor: LngLat,
  places: readonly LngLat[],
  atlasAnchor: LngLat | null | undefined,
  atlas: readonly (LngLat | null | undefined)[],
): NextDoorResult | null {
  if (places.length !== round.ids.length || places.length < 2) return null;
  if (!Number.isInteger(pick) || pick < 0 || pick >= places.length) return null;
  const km = places.map((p) => haversineKm(anchor, p));
  if (km.some((d) => !Number.isFinite(d))) return null;
  const order = km.map((d, i) => ({ d, i })).sort((a, b) => a.d - b.d);
  if (order[1].d - order[0].d < 1) return null;
  const answer = order[0].i;
  const atlasPick = atlas.length === places.length ? atlasNextDoor(atlasAnchor, atlas) : null;
  return {
    answer,
    pick,
    correct: pick === answer,
    km,
    atlas: atlasPick,
    atlasCorrect: atlasPick === null ? null : atlasPick.index === answer,
  };
}

interface Game {
  rounds: readonly NextDoorRound[];
  /** The round on screen. */
  index: number;
  results: readonly NextDoorResult[];
}

export type NextDoorState =
  | { phase: "idle" }
  | (Game & { phase: "picking" })
  | (Game & { phase: "answered" })
  | (Game & { phase: "finished" });

export type NextDoorAction =
  | {
      type: "start";
      rounds: readonly NextDoorRound[];
      /** Rounds already answered, for today's game picked back up after a reload. */
      from?: readonly NextDoorResult[];
    }
  | {
      type: "picked";
      pick: number;
      /** Where the first photo was really taken. */
      anchor: LngLat;
      /** Where the three were really taken, in order. */
      places: readonly LngLat[];
      /** Atlas's guess for the first photo, and for the three in order. */
      atlasAnchor: AtlasGuess | null | undefined;
      atlas: readonly (AtlasGuess | null | undefined)[];
    }
  | { type: "next" };

export const initialNextDoor: NextDoorState = { phase: "idle" };

export function nextDoorReducer(state: NextDoorState, action: NextDoorAction): NextDoorState {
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
      const result = judgeNextDoor(
        state.rounds[state.index],
        action.pick,
        action.anchor,
        action.places,
        action.atlasAnchor,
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
export function nextDoorScore(results: readonly NextDoorResult[]): number {
  return results.filter((r) => r.correct).length;
}

/** Atlas's right taps over the rounds it played, and how many it played. */
export function atlasNextDoorScore(results: readonly NextDoorResult[]): {
  right: number;
  played: number;
} {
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
export function loadBestNextDoor(): number {
  try {
    const raw = storage()?.getItem(BEST_NEXT_DOOR_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" &&
      Number.isInteger(value) &&
      value > 0 &&
      value <= NEXT_DOOR_ROUNDS
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/**
 * Keep a whole game's right taps if they beat the stored best, and return the best after that.
 * Only a game of `NEXT_DOOR_ROUNDS` rounds counts, so games are compared on the same rounds.
 */
export function rememberNextDoor(right: number, rounds: number): number {
  const best = loadBestNextDoor();
  if (rounds !== NEXT_DOOR_ROUNDS || right <= best) return best;
  try {
    storage()?.setItem(BEST_NEXT_DOOR_KEY, JSON.stringify(right));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return right;
}
