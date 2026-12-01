/**
 * When to stop, for Your map: over every Push your luck photo, how often going on paid at each
 * step, yours beside Atlas's, and what banking instead would have scored.
 *
 * Every photo is counted once, as it ends (`recordLuckStop`): free games, friends' challenges and
 * today's game alike, so a reload adds nothing (a photo never ends twice). Only counts and sums are
 * kept, never a photo or a pin. For each side: the photos played and the continents named right;
 * the photos taken on to the country, the countries named right and the points those photos ended
 * with; and the photos taken on to a pin, the pins that kept the pot and the points those ended
 * with. A banked pot is what going on is weighed against: `CONTINENT_POT` a photo at the first
 * step, `COUNTRY_POT` at the second. Atlas's side counts only photos it played.
 */

import { formatPoints } from "@/lib/geo";

import { CONTINENT_POT, COUNTRY_POT, luckPoints, type LuckPlay, type LuckResult } from "./pushLuck";

export const LUCK_STOPS_KEY = "whereabout:push-your-luck-stops";

/** One side's photos, as `addLuckStop` counts them. */
export interface LuckSide {
  photos: number;
  continentRight: number;
  /** Photos taken on past a right continent to the country, the right names, and their points. */
  toCountry: number;
  countryRight: number;
  countryPoints: number;
  /** Photos taken on past a right country to a pin, the pins that kept the pot, and their points. */
  toPin: number;
  pinKept: number;
  pinPoints: number;
}

export interface LuckStops {
  you: LuckSide;
  atlas: LuckSide;
}

export const EMPTY_SIDE: LuckSide = {
  photos: 0,
  continentRight: 0,
  toCountry: 0,
  countryRight: 0,
  countryPoints: 0,
  toPin: 0,
  pinKept: 0,
  pinPoints: 0,
};

export const EMPTY_STOPS: LuckStops = { you: EMPTY_SIDE, atlas: EMPTY_SIDE };

const FIELDS = Object.keys(EMPTY_SIDE) as (keyof LuckSide)[];

function parseSide(value: unknown): LuckSide | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (!FIELDS.every((f) => Number.isInteger(v[f]) && (v[f] as number) >= 0)) return null;
  const s = Object.fromEntries(FIELDS.map((f) => [f, v[f]])) as unknown as LuckSide;
  // Each step is reached only past a right one before it, and pays no more than it can.
  if (s.continentRight > s.photos || s.toCountry > s.continentRight) return null;
  if (s.countryRight > s.toCountry || s.toPin > s.countryRight || s.pinKept > s.toPin) return null;
  if (s.countryPoints > s.toCountry * (COUNTRY_POT + 5000)) return null;
  if (s.pinPoints > s.toPin * (COUNTRY_POT + 5000) || s.pinPoints > s.countryPoints) return null;
  return s;
}

/** A stored tally read back only in the shape `recordLuckStop` writes; anything else is empty. */
export function parseLuckStops(value: unknown): LuckStops {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return EMPTY_STOPS;
  const v = value as Record<string, unknown>;
  const you = parseSide(v.you);
  const atlas = parseSide(v.atlas);
  if (!you || !atlas || atlas.photos > you.photos) return EMPTY_STOPS;
  return { you, atlas };
}

function addPlay(side: LuckSide, play: LuckPlay): LuckSide {
  const points = luckPoints(play);
  const pastContinent = play.went > 1 || play.right;
  const toCountry = play.went >= 2;
  const toPin = play.went === 3;
  return {
    photos: side.photos + 1,
    continentRight: side.continentRight + (pastContinent ? 1 : 0),
    toCountry: side.toCountry + (toCountry ? 1 : 0),
    countryRight: side.countryRight + (toPin || (play.went === 2 && play.right) ? 1 : 0),
    countryPoints: side.countryPoints + (toCountry ? points : 0),
    toPin: side.toPin + (toPin ? 1 : 0),
    pinKept: side.pinKept + (toPin && play.right ? 1 : 0),
    pinPoints: side.pinPoints + (toPin ? points : 0),
  };
}

/** `stops` with one finished photo added, Atlas's side only when it played it. */
export function addLuckStop(stops: LuckStops, result: LuckResult): LuckStops {
  return {
    you: addPlay(stops.you, result.play),
    atlas: result.atlas ? addPlay(stops.atlas, result.atlas) : stops.atlas,
  };
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** What this browser has kept; empty when nothing is or it can't be read. */
export function loadLuckStops(): LuckStops {
  try {
    const raw = storage()?.getItem(LUCK_STOPS_KEY);
    return raw ? parseLuckStops(JSON.parse(raw)) : EMPTY_STOPS;
  } catch {
    return EMPTY_STOPS;
  }
}

/** Count one finished photo. Best effort: storage that refuses it changes nothing. */
export function recordLuckStop(result: LuckResult): void {
  try {
    const next = addLuckStop(loadLuckStops(), result);
    storage()?.setItem(LUCK_STOPS_KEY, JSON.stringify(next));
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/** One step's going on, for a side: how often, how often it paid, and against banking. */
export interface LuckStepRead {
  /** Photos that could have banked here (a right answer at the step before). */
  could: number;
  /** Photos taken on, and of those the right answers at this step. */
  went: number;
  right: number;
  /** Points the photos taken on ended with, and what banking all of them would have paid. */
  points: number;
  banking: number;
}

/** A side's two decisions: on past the continent, and on past the country. */
export function luckSteps(side: LuckSide): { country: LuckStepRead; pin: LuckStepRead } {
  return {
    country: {
      could: side.continentRight,
      went: side.toCountry,
      right: side.countryRight,
      points: side.countryPoints,
      banking: side.toCountry * CONTINENT_POT,
    },
    pin: {
      could: side.countryRight,
      went: side.toPin,
      right: side.pinKept,
      points: side.pinPoints,
      banking: side.toPin * COUNTRY_POT,
    },
  };
}

/** A whole percentage of `part` in `of`, or null when there is nothing to divide. */
export function percent(part: number, of: number): number | null {
  return of === 0 ? null : Math.round((part / of) * 100);
}

const photos = (n: number) => `${n.toLocaleString("en-US")} photo${n === 1 ? "" : "s"}`;

/**
 * One step in words: "Went on 4 of 6 times, right on 3 (75%): 9,000 points where banking would
 * have paid 4,000." Or "Never went on (2 chances)." Or null with no chance yet.
 */
export function luckStepLine(step: LuckStepRead): string | null {
  if (step.could === 0) return null;
  if (step.went === 0) {
    return `Always banked (${step.could} chance${step.could === 1 ? "" : "s"}).`;
  }
  return `Went on ${step.went} of ${step.could} times, right on ${step.right} (${percent(step.right, step.went)}%): ${formatPoints(step.points)} points where banking would have paid ${formatPoints(step.banking)}.`;
}

/** The headline: "Over 12 photos you kept 27,000 points; Atlas kept 21,000 over 12 photos." */
export function luckStopsLine(stops: LuckStops): string {
  const { you, atlas } = stops;
  const head = `Over ${photos(you.photos)} you kept ${formatPoints(bankedTotal(you))} points`;
  if (atlas.photos === 0) return `${head}; Atlas sat every one of them out.`;
  return `${head}; Atlas kept ${formatPoints(bankedTotal(atlas))} over ${photos(atlas.photos)}.`;
}

/** Everything a side kept: banked continents, banked countries and pins that paid. */
export function bankedTotal(s: LuckSide): number {
  const bankedContinents = s.continentRight - s.toCountry;
  // Photos taken on to the country ended with `countryPoints`, pins included.
  return bankedContinents * CONTINENT_POT + s.countryPoints;
}

/** Whether going on paid at a step: more points than banking would have, or null with none. */
export function wentOnPaid(step: LuckStepRead): boolean | null {
  return step.went === 0 ? null : step.points > step.banking;
}
