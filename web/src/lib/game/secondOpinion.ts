/**
 * Second opinion: Atlas pins first. Its pin stands on the globe from the start, with the country
 * it picked and how sure it was of it; keep that pin with one press, or drop your own where you
 * think the photo really is.
 *
 * Your pin scores on the main game's curve (`scoreDistance`) by its distance to the real place,
 * and Atlas's pin scores on the same curve, so keeping its pin draws level on that photo and only
 * a pin you moved can win or lose ground. Every photo shows whether your second opinion helped
 * the model or talked it out of a good answer. Five photos a game.
 *
 * The rules live here as a pure reducer so they can be tested without a globe. The best game, and
 * the most pins one whole free game moved with every one landing nearer than Atlas's, are kept in
 * this browser only, best effort.
 */

import { countryName } from "@/lib/countries";
import { formatDistance, formatPoints, haversineKm, scoreDistance, type LngLat } from "@/lib/geo";
import type { Units } from "@/lib/units";

import type { GameRecord } from "./deck";
import { atlasPercent } from "./nameCountry";
import type { AtlasGuess } from "./types";

export const SECOND_PHOTOS = 5;
/** The most a photo can score: a pin right on the real place. */
export const SECOND_PHOTO_POINTS = scoreDistance(0);
export const SECOND_MAX = SECOND_PHOTOS * SECOND_PHOTO_POINTS;
export const BEST_SECOND_KEY = "whereabout:second-opinion-best";
/** The most pins one whole free game moved with every one landing nearer than Atlas's. */
export const BEST_SECOND_SHARP_KEY = "whereabout:second-opinion-sharp";
/**
 * Pins closer to the real place than this to each other's distance count as level: a few hundred
 * metres either way is no second opinion, and would read as "0 m nearer".
 */
export const LEVEL_KM = 1;

/** The photos the game can deal: every one Atlas pinned, in deck order. */
export function secondIds(records: readonly GameRecord[]): string[] {
  return records.flatMap((r) => (r.atlas ? [r.photo.id] : []));
}

/**
 * The country Atlas picked and how much it gave it, for the line under its pin: its top country
 * when it listed any, else its stated confidence with no country. Null when it gave nothing.
 */
export function atlasPick(guess: AtlasGuess): { country: string | null; p: number } | null {
  const top = guess.topCountries.reduce<{ country: string; p: number } | null>(
    (best, t) => (best === null || t.p > best.p ? t : best),
    null,
  );
  if (top && top.p > 0) return { country: top.country, p: top.p };
  return guess.confidence > 0 ? { country: null, p: guess.confidence } : null;
}

/** "Atlas picked France, 72% sure." or, with no country listed, "Atlas was 40% sure." */
export function atlasPickLine(guess: AtlasGuess): string {
  const pick = atlasPick(guess);
  if (!pick) return "Atlas pinned it here.";
  const sure = `${atlasPercent(pick.p)}% sure`;
  return pick.country
    ? `Atlas picked ${countryName(pick.country)}, ${sure}.`
    : `Atlas was ${sure} of its pin.`;
}

export interface SecondRound {
  id: string;
  /** Your final pin: Atlas's own when you kept it. */
  at: LngLat;
  /** Atlas's pin. */
  atlas: LngLat;
  /** Whether you kept Atlas's pin rather than dropping your own. */
  kept: boolean;
  /** Your pin's distance from the real place, and what it scored. */
  km: number;
  score: number;
  /** Atlas's pin's distance from the real place, and what it scored. */
  atlasKm: number;
  atlasScore: number;
}

/** A photo taken at `truth` that Atlas pinned at `atlas`, answered with a pin at `at`. */
export function secondRound(
  id: string,
  at: LngLat,
  atlas: LngLat,
  truth: LngLat,
  kept: boolean,
): SecondRound {
  const atlasKm = haversineKm(atlas, truth);
  // A kept pin is Atlas's own, so it scores exactly what Atlas's does.
  const km = kept ? atlasKm : haversineKm(at, truth);
  return {
    id,
    at: kept ? { lng: atlas.lng, lat: atlas.lat } : { lng: at.lng, lat: at.lat },
    atlas: { lng: atlas.lng, lat: atlas.lat },
    kept,
    km,
    score: scoreDistance(km),
    atlasKm,
    atlasScore: scoreDistance(atlasKm),
  };
}

/** Whether a pin you moved landed nearer the real place than Atlas's, by `LEVEL_KM` or more. */
export function helped(r: SecondRound): boolean {
  return !r.kept && r.km <= r.atlasKm - LEVEL_KM;
}

/** Whether a pin you moved landed further from the real place than Atlas's, by `LEVEL_KM` or more. */
export function hurt(r: SecondRound): boolean {
  return !r.kept && r.km >= r.atlasKm + LEVEL_KM;
}

interface Game {
  order: readonly string[];
  index: number;
  results: readonly SecondRound[];
}

export type SecondState =
  | { phase: "idle" }
  | (Game & { phase: "guessing"; pin: LngLat | null })
  | (Game & { phase: "answered"; round: SecondRound })
  | { phase: "finished"; order: readonly string[]; results: readonly SecondRound[] };

export type SecondAction =
  /** `from`: photos already played, in order, to pick a game up after them. */
  | { type: "start"; order: readonly string[]; from?: readonly SecondRound[] }
  | { type: "pinned"; pin: LngLat }
  /** Keep Atlas's pin, whether or not a pin of your own was dropped. */
  | { type: "keep"; atlas: LngLat; truth: LngLat }
  /** Guess with your own pin; ignored until one is dropped. */
  | { type: "guess"; atlas: LngLat; truth: LngLat }
  | { type: "next" };

export const initialSecond: SecondState = { phase: "idle" };

function answer(state: Game & { phase: "guessing" }, round: SecondRound): SecondState {
  const { order, index } = state;
  return { phase: "answered", order, index, results: [...state.results, round], round };
}

export function secondReducer(state: SecondState, action: SecondAction): SecondState {
  switch (action.type) {
    case "start": {
      const { order } = action;
      const results = action.from ?? [];
      if (results.length >= order.length) return { phase: "finished", order, results };
      return { phase: "guessing", order, index: results.length, results, pin: null };
    }
    case "pinned":
      return state.phase === "guessing" ? { ...state, pin: action.pin } : state;
    case "keep": {
      if (state.phase !== "guessing") return state;
      const id = state.order[state.index]!;
      return answer(state, secondRound(id, action.atlas, action.atlas, action.truth, true));
    }
    case "guess": {
      if (state.phase !== "guessing" || !state.pin) return state;
      const id = state.order[state.index]!;
      return answer(state, secondRound(id, state.pin, action.atlas, action.truth, false));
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

/** Both sides' points over `results`, the pins you moved and how many of them helped or hurt. */
export function secondTotals(results: readonly SecondRound[]) {
  let you = 0;
  let atlas = 0;
  let moved = 0;
  let helpedN = 0;
  let hurtN = 0;
  for (const r of results) {
    you += r.score;
    atlas += r.atlasScore;
    if (!r.kept) moved++;
    if (helped(r)) helpedN++;
    if (hurt(r)) hurtN++;
  }
  return { you, atlas, moved, helped: helpedN, hurt: hurtN };
}

/**
 * The answer's kicker: "You kept Atlas's pin", "Your pin was 340 km nearer than Atlas's",
 * "Atlas's pin was 120 km nearer than yours", "As near as Atlas's pin".
 */
export function secondVerdict(r: SecondRound, units: Units): string {
  if (r.kept) return "You kept Atlas's pin";
  const by = formatDistance(Math.abs(r.atlasKm - r.km), units);
  if (helped(r)) return `Your pin was ${by} nearer than Atlas's`;
  if (hurt(r)) return `Atlas's pin was ${by} nearer than yours`;
  return "As near as Atlas's pin";
}

/** "Your pin was 320 km away: 4,040 points." or, kept, "Atlas's pin, which you kept, was ...". */
export function secondYouLine(r: SecondRound, units: Units): string {
  const away = `${formatDistance(r.km, units)} away: ${formatPoints(r.score)} points.`;
  return r.kept ? `Atlas's pin, which you kept, was ${away}` : `Your pin was ${away}`;
}

/** "Atlas's pin was 1,200 km away: 2,000 points." */
export function secondAtlasLine(r: SecondRound, units: Units): string {
  return `Atlas's pin was ${formatDistance(r.atlasKm, units)} away: ${formatPoints(r.atlasScore)} points.`;
}

/** Who came out ahead over a whole game, and by how much. */
export function secondVerdictLine(results: readonly SecondRound[]): string {
  const { you, atlas } = secondTotals(results);
  if (you === atlas) return "Level with Atlas.";
  const by = formatPoints(Math.abs(you - atlas));
  return you > atlas ? `You beat Atlas by ${by}.` : `Atlas wins by ${by}.`;
}

/**
 * The end screen's line on your second opinions: "You moved 3 of 5 pins: 2 landed nearer than
 * Atlas's, 1 further." or "You kept all 5 of Atlas's pins."
 */
export function secondMovedLine(results: readonly SecondRound[]): string | null {
  if (results.length === 0) return null;
  const { moved, helped: nearer, hurt: further } = secondTotals(results);
  if (moved === 0) {
    return results.length === 1
      ? "You kept Atlas's pin."
      : `You kept all ${results.length} of Atlas's pins.`;
  }
  const level = moved - nearer - further;
  const parts = [`${nearer} landed nearer than Atlas's`, `${further} further`];
  if (level > 0) parts.push(`${level} level`);
  const pins = results.length === 1 ? "pin" : "pins";
  return `You moved ${moved} of ${results.length} ${pins}: ${parts.join(", ")}.`;
}

/**
 * The pins a game moved when every one of them landed nearer than Atlas's (`helped`), else 0: a
 * single moved pin that landed level or further spoils the game. Kept pins don't count either way.
 */
export function sharpMoves(results: readonly SecondRound[]): number {
  const moved = results.filter((r) => !r.kept);
  return moved.every(helped) ? moved.length : 0;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The best whole game's points in this browser, 0 when none is stored or it can't be read. */
export function loadBestSecond(): number {
  try {
    const raw = storage()?.getItem(BEST_SECOND_KEY);
    if (!raw) return 0;
    const value = Number(raw);
    return Number.isInteger(value) && value > 0 && value <= SECOND_MAX ? value : 0;
  } catch {
    return 0;
  }
}

/** Keep `total` if it beats the stored best, and return the best after that. */
export function rememberSecond(total: number): number {
  const best = loadBestSecond();
  if (!Number.isInteger(total) || total <= best || total > SECOND_MAX) return best;
  try {
    storage()?.setItem(BEST_SECOND_KEY, String(total));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return total;
}

/**
 * The most pins one whole free game moved with every one landing nearer than Atlas's, or 0 when
 * none is stored or it can't be read.
 */
export function loadBestSecondSharp(): number {
  try {
    const raw = storage()?.getItem(BEST_SECOND_SHARP_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" &&
      Number.isInteger(value) &&
      value > 0 &&
      value <= SECOND_PHOTOS
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/** Keep a whole game's `sharpMoves` if they beat the stored most; return the most after that. */
export function rememberSecondSharp(moves: number): number {
  const most = loadBestSecondSharp();
  if (!Number.isInteger(moves) || moves <= most || moves > SECOND_PHOTOS) return most;
  try {
    storage()?.setItem(BEST_SECOND_SHARP_KEY, JSON.stringify(moves));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return moves;
}
