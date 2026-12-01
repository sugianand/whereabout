/**
 * Push your luck: one photo, three questions, each riskier and worth more. Name the continent to
 * put `CONTINENT_POT` in the pot; then bank it, or go on to name the country from four on that
 * continent (the pot grows to `COUNTRY_POT`); then bank that, or go on to drop a pin, which pays
 * the pot plus the pin's points on the main game's curve if it lands within `PIN_KM`. A wrong
 * answer at any step loses the whole pot. Five photos a game.
 *
 * A photo's play is three numbers' worth (`LuckPlay`): how many steps were answered, whether the
 * last one was right, and the pin's distance when it went all the way. A play answered right short
 * of the pin was banked. Points always follow from the play (`luckPoints`), never stored apart.
 *
 * Atlas plays the same photo from its own belief (`atlasLuck`): the continent it gives the most,
 * then the country it gives the most of the four if that is `ATLAS_GO` of what it gives the four,
 * then its own pin if it gave that country `ATLAS_PIN` of everything. It never sees the answer
 * before it commits, so its points follow the same rule as yours.
 *
 * The rules live here as a pure reducer so they can be tested without photos. The best game, and
 * the most photos a whole game took all the way and kept, are kept in this browser only, best
 * effort.
 */

import { CONTINENTS, continentOf, type Continent } from "@/lib/continents";
import { countryName } from "@/lib/countries";
import { formatDistance, formatPoints, haversineKm, scoreDistance, type LngLat } from "@/lib/geo";
import type { Units } from "@/lib/units";

import type { GameRecord } from "./deck";
import { atlasP, nameIds } from "./nameCountry";
import type { Regions } from "./regions";
import type { AtlasGuess } from "./types";

export const LUCK_PHOTOS = 5;
/** The pot after a right continent, and after a right country. */
export const CONTINENT_POT = 1000;
export const COUNTRY_POT = 3000;
/** How near a pin must land to keep the pot. */
export const PIN_KM = 1000;
/** The most one photo can pay, and a whole game. */
export const LUCK_PHOTO_MAX = COUNTRY_POT + scoreDistance(0);
export const LUCK_MAX = LUCK_PHOTOS * LUCK_PHOTO_MAX;
export const BEST_LUCK_KEY = "whereabout:push-your-luck-best";
/** The most photos one whole free game took all the way to a pin that paid. */
export const BEST_LUCK_PAID_KEY = "whereabout:push-your-luck-paid";
/** How much of the four names Atlas must give one before it goes on to name it. */
export const ATLAS_GO = 0.6;
/** How much of everything Atlas must give its country before it goes on to pin it. */
export const ATLAS_PIN = 0.5;

/** The steps of a photo: the continent, the country, the pin. */
export type LuckStep = 1 | 2 | 3;

/** How one photo went. */
export interface LuckPlay {
  /** The steps answered: 1 the continent only, 2 the country too, 3 a pin as well. */
  went: LuckStep;
  /** Whether the last step answered was right (for a pin, within `PIN_KM`). */
  right: boolean;
  /** The pin's distance from the real place, when it went all the way; else null. */
  km: number | null;
}

/** What a play pays: nothing for a wrong step, else the pot it stopped at. */
export function luckPoints(play: LuckPlay): number {
  if (!play.right) return 0;
  if (play.went === 1) return CONTINENT_POT;
  if (play.went === 2) return COUNTRY_POT;
  return COUNTRY_POT + scoreDistance(play.km ?? Infinity);
}

/** Whether a play stopped by choice, keeping a pot short of the pin. */
export function banked(play: LuckPlay): boolean {
  return play.right && play.went < 3;
}

/**
 * The photos a game can deal, in deck order: those Name the country could deal (a country the
 * globe draws, on a continent with a game's worth of photos) that Atlas guessed.
 */
export function luckIds(
  records: readonly GameRecord[],
  streakIds: readonly string[],
  regions: Regions,
): string[] {
  const dealable = new Set(nameIds(streakIds, regions));
  return records.flatMap((r) => (r.atlas && dealable.has(r.photo.id) ? [r.photo.id] : []));
}

/**
 * The continents offered at the first step: those a game can deal photos on (`deck.regions`), in
 * table order, so a continent never offered as an answer isn't offered as a guess either.
 */
export function luckContinents(regions: Regions): Continent[] {
  return CONTINENTS.filter((c) => (regions[c]?.length ?? 0) > 0);
}

/** How much Atlas gave each of `continents`, summed over its countries there. */
export function atlasContinents(
  guess: AtlasGuess,
  continents: readonly Continent[],
): { continent: Continent; p: number }[] {
  const by = new Map<Continent, number>(continents.map((c) => [c, 0]));
  const seen = new Set<string>();
  const add = (country: string, p: number) => {
    if (seen.has(country)) return;
    seen.add(country);
    const c = continentOf(country);
    if (c && by.has(c)) by.set(c, by.get(c)! + p);
  };
  for (const [country, p] of Object.entries(guess.belief ?? {})) add(country, p);
  for (const { country, p } of guess.topCountries) add(country, p);
  return continents
    .map((continent, i) => ({ continent, p: by.get(continent)!, i }))
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .map(({ continent, p }) => ({ continent, p }));
}

/** Atlas's run on one photo: its play, and what it said at each step it reached. */
export interface AtlasLuck extends LuckPlay {
  continent: Continent;
  /** The country it named, when it went that far. */
  country: string | null;
  /** Its pin, when it went all the way. */
  at: LngLat | null;
}

/**
 * Atlas's run on a photo taken at `truth` in `country`, with `options` its four country names:
 * it names its top continent; if right, goes on when its top name of the four has `ATLAS_GO` of
 * what it gives them; if right again, pins when it gave that country `ATLAS_PIN` overall.
 */
export function atlasLuck(
  guess: AtlasGuess,
  continents: readonly Continent[],
  options: readonly string[],
  truth: LngLat & { country: string },
): AtlasLuck {
  const [top] = atlasContinents(guess, continents);
  const continent = top!.continent;
  const base = { continent, country: null, at: null, km: null };
  if (continent !== continentOf(truth.country)) return { ...base, went: 1, right: false };

  const shares = options.map((c) => atlasP(guess, c));
  const sum = shares.reduce((a, b) => a + b, 0);
  const lead = shares.indexOf(Math.max(...shares));
  if (sum === 0 || shares[lead]! / sum < ATLAS_GO) return { ...base, went: 1, right: true };
  const country = options[lead]!;
  if (country !== truth.country) return { ...base, country, went: 2, right: false };

  if (atlasP(guess, country) < ATLAS_PIN) return { ...base, country, went: 2, right: true };
  const at = { lng: guess.lng, lat: guess.lat };
  const km = haversineKm(at, truth);
  return { continent, country, at, km, went: 3, right: km <= PIN_KM };
}

/** One photo played. */
export interface LuckResult {
  id: string;
  play: LuckPlay;
  points: number;
  /** Your pin, when you went all the way. */
  at: LngLat | null;
  atlas: AtlasLuck | null;
}

interface Game {
  order: readonly string[];
  index: number;
  results: readonly LuckResult[];
}

export type LuckState =
  | { phase: "idle" }
  /** Nothing to deal. */
  | { phase: "none" }
  /** On a step of the photo: 1 the continent, 2 the country or bank, 3 a pin or bank. */
  | (Game & { phase: "playing"; step: LuckStep; pin: LngLat | null })
  | (Game & { phase: "answered"; result: LuckResult })
  | { phase: "finished"; order: readonly string[]; results: readonly LuckResult[] };

/** What every step that can end a photo carries: Atlas's run on it, worked out by the caller. */
interface Ending {
  atlas: AtlasLuck | null;
}

export type LuckAction =
  /** `from`: photos already played, in order, to pick a game up after them. */
  | { type: "start"; order: readonly string[]; from?: readonly LuckResult[] }
  | ({ type: "continent"; picked: Continent; truth: Continent } & Ending)
  /** Ignored unless `picked` is one of `options`. */
  | ({ type: "country"; picked: string; options: readonly string[]; truth: string } & Ending)
  | ({ type: "bank" } & Ending)
  | { type: "pinned"; pin: LngLat }
  | ({ type: "guess"; truth: LngLat } & Ending)
  | { type: "next" };

export const initialLuck: LuckState = { phase: "idle" };

function end(
  state: Game & { phase: "playing" },
  play: LuckPlay,
  at: LngLat | null,
  atlas: AtlasLuck | null,
): LuckState {
  const result: LuckResult = {
    id: state.order[state.index]!,
    play,
    points: luckPoints(play),
    at,
    atlas,
  };
  const { order, index, results } = state;
  return { phase: "answered", order, index, results: [...results, result], result };
}

export function luckReducer(state: LuckState, action: LuckAction): LuckState {
  switch (action.type) {
    case "start": {
      const { order } = action;
      if (order.length === 0) return { phase: "none" };
      const results = action.from ?? [];
      if (results.length >= order.length) return { phase: "finished", order, results };
      return { phase: "playing", order, index: results.length, results, step: 1, pin: null };
    }
    case "continent": {
      if (state.phase !== "playing" || state.step !== 1) return state;
      if (action.picked !== action.truth) {
        return end(state, { went: 1, right: false, km: null }, null, action.atlas);
      }
      return { ...state, step: 2 };
    }
    case "country": {
      if (state.phase !== "playing" || state.step !== 2) return state;
      if (!action.options.includes(action.picked)) return state;
      if (action.picked !== action.truth) {
        return end(state, { went: 2, right: false, km: null }, null, action.atlas);
      }
      return { ...state, step: 3 };
    }
    case "bank": {
      if (state.phase !== "playing" || state.step === 1) return state;
      const went = (state.step - 1) as LuckStep;
      return end(state, { went, right: true, km: null }, null, action.atlas);
    }
    case "pinned":
      return state.phase === "playing" && state.step === 3 ? { ...state, pin: action.pin } : state;
    case "guess": {
      if (state.phase !== "playing" || state.step !== 3 || !state.pin) return state;
      const km = haversineKm(state.pin, action.truth);
      return end(state, { went: 3, right: km <= PIN_KM, km }, state.pin, action.atlas);
    }
    case "next": {
      if (state.phase !== "answered") return state;
      const { order, index, results } = state;
      return index + 1 >= order.length
        ? { phase: "finished", order, results }
        : { phase: "playing", order, index: index + 1, results, step: 1, pin: null };
    }
  }
}

/** Both sides' points over `results`, and how many photos each took all the way and kept. */
export function luckTotals(results: readonly LuckResult[]) {
  let you = 0;
  let atlas = 0;
  let allTheWay = 0;
  let atlasAllTheWay = 0;
  for (const r of results) {
    you += r.points;
    atlas += r.atlas ? luckPoints(r.atlas) : 0;
    if (r.play.went === 3 && r.play.right) allTheWay++;
    if (r.atlas?.went === 3 && r.atlas.right) atlasAllTheWay++;
  }
  return { you, atlas, allTheWay, atlasAllTheWay };
}

const STEP_NAMES = ["continent", "country", "pin"] as const;

/**
 * The answer's headline for your play: "Banked 3,000", "+6,240: your pin was 210 km away",
 * "Lost the pot: wrong country", "Lost the pot: your pin was 1,450 km away".
 */
export function luckHeadline(play: LuckPlay, units: Units): string {
  if (play.went === 3 && play.km !== null) {
    const away = `your pin was ${formatDistance(play.km, units)} away`;
    return play.right ? `+${formatPoints(luckPoints(play))}: ${away}` : `Lost the pot: ${away}`;
  }
  if (banked(play)) return `Banked ${formatPoints(luckPoints(play))}`;
  return `Lost the pot: wrong ${STEP_NAMES[play.went - 1]}`;
}

/**
 * Atlas's run in a line: "Atlas said Europe, then France, then pinned 120 km away: +7,600.",
 * "Atlas said Asia: wrong, 0.", "Atlas said Europe and banked 1,000."
 */
export function atlasLuckLine(atlas: AtlasLuck | null, units: Units): string {
  if (!atlas) return "Atlas sat this one out.";
  const said = [atlas.continent, ...(atlas.country ? [countryName(atlas.country)] : [])].join(
    ", then ",
  );
  const points = formatPoints(luckPoints(atlas));
  if (atlas.went === 3 && atlas.km !== null) {
    const pinned = `then pinned ${formatDistance(atlas.km, units)} away`;
    return `Atlas said ${said}, ${pinned}: ${atlas.right ? `+${points}` : "lost the pot, 0"}.`;
  }
  if (banked(atlas)) return `Atlas said ${said} and banked ${points}.`;
  return `Atlas said ${said}: wrong, 0.`;
}

/** Who came out ahead over a whole game. */
export function luckVerdict(you: number, atlas: number): string {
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
export function loadBestLuck(): number {
  try {
    const raw = storage()?.getItem(BEST_LUCK_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= LUCK_MAX
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/** Keep a whole game's points if they beat the stored best, and return the best after that. */
export function rememberLuck(points: number): number {
  const best = loadBestLuck();
  if (points <= best) return best;
  try {
    storage()?.setItem(BEST_LUCK_KEY, JSON.stringify(points));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return points;
}

/**
 * The most photos one whole free game has taken all the way to a pin that paid, or 0 when none is
 * stored or it can't be read.
 */
export function loadBestLuckPaid(): number {
  try {
    const raw = storage()?.getItem(BEST_LUCK_PAID_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= LUCK_PHOTOS
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/** Keep a whole game's photos paid all the way if they beat the stored most; return the most. */
export function rememberLuckPaid(paid: number): number {
  const most = loadBestLuckPaid();
  if (!Number.isInteger(paid) || paid <= most || paid > LUCK_PHOTOS) return most;
  try {
    storage()?.setItem(BEST_LUCK_PAID_KEY, JSON.stringify(paid));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return paid;
}
