/**
 * Think like Atlas: Atlas got these photos wrong. Pin where it guessed.
 *
 * Every photo dealt is one Atlas pinned at least `THINK_MISS_KM` from where it was taken, so
 * guessing the real place is not the same as guessing Atlas's: the game asks what in the photo
 * would lead a model astray, and where to. Your pin scores by its distance to Atlas's pin, on the
 * main game's own curve (`scoreDistance`), so a pin on Atlas's scores 5,000.
 *
 * The rival is the right answer itself: the points a pin on the real place would have scored,
 * which is Atlas's own miss on that curve. Out-scoring it means your pin was nearer Atlas's guess
 * than the truth is, so you read where the model went, not only where the photo was.
 *
 * The rules live here as a pure reducer so they can be tested without a globe. The best game is
 * kept in this browser only, best effort.
 */

import { formatDistance, formatPoints, haversineKm, scoreDistance, type LngLat } from "@/lib/geo";
import type { Units } from "@/lib/units";

import type { GameRecord } from "./deck";

export const THINK_PHOTOS = 5;
/** How far off Atlas must have been for a photo to be dealt. */
export const THINK_MISS_KM = 500;
/** The most a photo can score: a pin right on Atlas's. */
export const THINK_PHOTO_POINTS = scoreDistance(0);
export const THINK_MAX = THINK_PHOTOS * THINK_PHOTO_POINTS;
export const BEST_THINK_KEY = "whereabout:think-like-atlas-best";

/** The photos the game can deal: those Atlas pinned at least `THINK_MISS_KM` off, in order. */
export function thinkIds(records: readonly GameRecord[]): string[] {
  return records.flatMap((r) =>
    r.atlas && haversineKm(r.atlas, r.photo) >= THINK_MISS_KM ? [r.photo.id] : [],
  );
}

export interface ThinkRound {
  id: string;
  /** Your pin. */
  at: LngLat;
  /** Atlas's pin. */
  atlas: LngLat;
  /** Your pin's distance from Atlas's, and what it scored. */
  km: number;
  score: number;
  /** How far Atlas's pin was from the real place, and what a pin on that place would score. */
  missKm: number;
  answerScore: number;
}

/** A pin at `at` on a photo taken at `truth` that Atlas pinned at `atlas`. */
export function thinkRound(id: string, at: LngLat, atlas: LngLat, truth: LngLat): ThinkRound {
  const km = haversineKm(at, atlas);
  const missKm = haversineKm(truth, atlas);
  return {
    id,
    at: { lng: at.lng, lat: at.lat },
    atlas: { lng: atlas.lng, lat: atlas.lat },
    km,
    score: scoreDistance(km),
    missKm,
    answerScore: scoreDistance(missKm),
  };
}

interface Game {
  order: readonly string[];
  index: number;
  results: readonly ThinkRound[];
}

export type ThinkState =
  | { phase: "idle" }
  | (Game & { phase: "guessing"; pin: LngLat | null })
  | (Game & { phase: "answered"; round: ThinkRound })
  | { phase: "finished"; order: readonly string[]; results: readonly ThinkRound[] };

export type ThinkAction =
  | { type: "start"; order: readonly string[]; from?: readonly ThinkRound[] }
  | { type: "pinned"; pin: LngLat }
  | { type: "guess"; atlas: LngLat; truth: LngLat }
  | { type: "next" };

export const initialThink: ThinkState = { phase: "idle" };

export function thinkReducer(state: ThinkState, action: ThinkAction): ThinkState {
  switch (action.type) {
    case "start": {
      const { order } = action;
      const results = action.from ?? [];
      if (results.length >= order.length) return { phase: "finished", order, results };
      return { phase: "guessing", order, index: results.length, results, pin: null };
    }
    case "pinned":
      return state.phase === "guessing" ? { ...state, pin: action.pin } : state;
    case "guess": {
      if (state.phase !== "guessing" || !state.pin) return state;
      const { order, index } = state;
      const round = thinkRound(order[index]!, state.pin, action.atlas, action.truth);
      return { phase: "answered", order, index, results: [...state.results, round], round };
    }
    case "next": {
      if (state.phase !== "answered") return state;
      const { order, results } = state;
      const index = state.index + 1;
      return index >= order.length
        ? { phase: "finished", order, results }
        : { phase: "guessing", order, index, results, pin: null };
    }
  }
}

/** Your points and the right answer's over `results`. */
export function thinkTotals(results: readonly ThinkRound[]): { total: number; answer: number } {
  return results.reduce(
    (t, r) => ({ total: t.total + r.score, answer: t.answer + r.answerScore }),
    { total: 0, answer: 0 },
  );
}

/** How many photos your pin was nearer Atlas's than the real place is. */
export function thinkReads(results: readonly ThinkRound[]): number {
  return results.filter((r) => r.km < r.missKm).length;
}

/** The answer card's line: "Your pin was 320 km from Atlas's: 4,040 points." */
export function thinkYouLine(r: ThinkRound, units: Units): string {
  return `Your pin was ${formatDistance(r.km, units)} from Atlas's: ${formatPoints(r.score)} points.`;
}

/** "Atlas missed by 2,140 km, so a pin on the right place scores 1,200." */
export function thinkAnswerLine(r: ThinkRound, units: Units): string {
  return `Atlas missed by ${formatDistance(r.missKm, units)}, so a pin on the right place scores ${formatPoints(r.answerScore)}.`;
}

/** Whether the pin read Atlas better than the right answer, for the answer card's kicker. */
export function thinkVerdict(r: ThinkRound): string {
  if (r.km < r.missKm) return "Nearer Atlas's guess than the right answer";
  if (r.km === r.missKm) return "As near Atlas's guess as the right answer";
  return "The right answer was nearer Atlas's guess";
}

/** The end screen's line: your total against the right answer's, over the same photos. */
export function thinkAnswerTotalLine(results: readonly ThinkRound[]): string | null {
  if (results.length === 0) return null;
  const { total, answer } = thinkTotals(results);
  const reads = thinkReads(results);
  const head = `Pins on the right places would have scored ${formatPoints(answer)}.`;
  const tail = `You were nearer Atlas's guess than the right answer on ${reads} of ${results.length} photos.`;
  if (total === answer) return `${head} Level with you. ${tail}`;
  const by = formatPoints(Math.abs(total - answer));
  return total > answer
    ? `${head} You read Atlas better by ${by}. ${tail}`
    : `${head} That's ${by} ahead of you. ${tail}`;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The best whole game's points in this browser, 0 when none is stored or it can't be read. */
export function loadBestThink(): number {
  try {
    const value = Number(storage()?.getItem(BEST_THINK_KEY));
    return Number.isInteger(value) && value > 0 && value <= THINK_MAX ? value : 0;
  } catch {
    return 0;
  }
}

/** Keep `total` if it beats the stored best, and return the best after that. */
export function rememberThink(total: number): number {
  const best = loadBestThink();
  if (!Number.isInteger(total) || total <= best || total > THINK_MAX) return best;
  try {
    storage()?.setItem(BEST_THINK_KEY, String(total));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return total;
}
