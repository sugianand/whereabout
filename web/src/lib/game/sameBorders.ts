/**
 * Where borders blur, for Your map: over every Same country? pair, how often you and Atlas told
 * the two places apart, split by the kind of pair (one country or two) and by the continent the
 * pair was dealt on.
 *
 * Every pair is counted once, as it is called (`recordSameBorders`): free games, friends'
 * challenges and today's game alike, so a reload adds nothing (a pair is never called twice). Only
 * counts are kept, never a photo or a call. A group keeps how many pairs, your right calls, the
 * pairs Atlas played (it sits out a pair where it named no country for a photo), its right calls,
 * and your right calls over those same pairs, so you and Atlas are set side by side on the pairs
 * you both played rather than on different ones.
 *
 * The kinds say which way a wrong call went: on a one-country pair it took one country for two,
 * and on a two-country pair it took two neighbours for one country.
 */

import { CONTINENTS, continentOf, type Continent } from "@/lib/continents";

import type { SameResult } from "./sameCountry";

export const BORDERS_KEY = "whereabout:same-country-borders";

/** One group's pairs. */
export interface BorderTally {
  pairs: number;
  /** Your right calls. */
  right: number;
  /** Pairs Atlas made a call on, and its right calls there. */
  atlasPlayed: number;
  atlasRight: number;
  /** Your right calls over the pairs Atlas played, to set beside its own. */
  rightWhereAtlas: number;
}

export interface BorderRead {
  /** Pairs of two photos from one country. */
  same: BorderTally;
  /** Pairs of two photos from different countries of one continent. */
  different: BorderTally;
  continents: Partial<Record<Continent, BorderTally>>;
}

export const EMPTY_BORDERS: BorderTally = {
  pairs: 0,
  right: 0,
  atlasPlayed: 0,
  atlasRight: 0,
  rightWhereAtlas: 0,
};

export function emptyBorders(): BorderRead {
  return { same: EMPTY_BORDERS, different: EMPTY_BORDERS, continents: {} };
}

const FIELDS = Object.keys(EMPTY_BORDERS) as (keyof BorderTally)[];

function parseTally(value: unknown): BorderTally | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (!FIELDS.every((f) => Number.isInteger(v[f]) && (v[f] as number) >= 0)) return null;
  const t = Object.fromEntries(FIELDS.map((f) => [f, v[f]])) as unknown as BorderTally;
  // Nobody is right more often than they played, and Atlas plays only pairs that were dealt.
  if (t.right > t.pairs || t.atlasPlayed > t.pairs || t.atlasRight > t.atlasPlayed) return null;
  if (t.rightWhereAtlas > t.right || t.rightWhereAtlas > t.atlasPlayed) return null;
  return t;
}

/** A stored read back only in the shape `recordSameBorders` writes; anything else is empty. */
export function parseBorders(value: unknown): BorderRead {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return emptyBorders();
  const v = value as Record<string, unknown>;
  const same = parseTally(v.same);
  const different = parseTally(v.different);
  if (!same || !different) return emptyBorders();
  const continents: BorderRead["continents"] = {};
  const stored = typeof v.continents === "object" && v.continents !== null ? v.continents : {};
  for (const c of CONTINENTS) {
    const tally = parseTally((stored as Record<string, unknown>)[c]);
    if (tally && tally.pairs > 0) continents[c] = tally;
  }
  const read = { same, different, continents };
  // Every pair is of one kind; the continents hold at most those.
  if (bordersTotal(read).pairs < sum(Object.values(continents)).pairs) return emptyBorders();
  return read;
}

function add(t: BorderTally, r: SameResult): BorderTally {
  const atlasPlayed = r.atlasCorrect !== null;
  return {
    pairs: t.pairs + 1,
    right: t.right + (r.correct ? 1 : 0),
    atlasPlayed: t.atlasPlayed + (atlasPlayed ? 1 : 0),
    atlasRight: t.atlasRight + (r.atlasCorrect ? 1 : 0),
    rightWhereAtlas: t.rightWhereAtlas + (atlasPlayed && r.correct ? 1 : 0),
  };
}

/** The continent a pair was dealt on: both photos' continent, or null when they differ or aren't known. */
export function pairContinent(countries: readonly [string, string]): Continent | null {
  const a = continentOf(countries[0]);
  return a !== null && a === continentOf(countries[1]) ? a : null;
}

/** `read` with one called pair added, by its kind and by the continent of `countries`. */
export function addBorders(
  read: BorderRead,
  result: SameResult,
  countries: readonly [string, string],
): BorderRead {
  const continent = pairContinent(countries);
  return {
    same: result.same ? add(read.same, result) : read.same,
    different: result.same ? read.different : add(read.different, result),
    continents: continent
      ? {
          ...read.continents,
          [continent]: add(read.continents[continent] ?? EMPTY_BORDERS, result),
        }
      : read.continents,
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
export function loadBorders(): BorderRead {
  try {
    const raw = storage()?.getItem(BORDERS_KEY);
    return raw ? parseBorders(JSON.parse(raw)) : emptyBorders();
  } catch {
    return emptyBorders();
  }
}

/** Count one called pair. Best effort: storage that refuses it changes nothing. */
export function recordSameBorders(result: SameResult, countries: readonly [string, string]): void {
  try {
    const next = addBorders(loadBorders(), result, countries);
    storage()?.setItem(BORDERS_KEY, JSON.stringify(next));
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

function sum(tallies: readonly BorderTally[]): BorderTally {
  return tallies.reduce(
    (s, t) => Object.fromEntries(FIELDS.map((f) => [f, s[f] + t[f]])) as unknown as BorderTally,
    EMPTY_BORDERS,
  );
}

/** Every pair counted: both kinds added up. */
export function bordersTotal(read: BorderRead): BorderTally {
  return sum([read.same, read.different]);
}

/** The continents played, in the game's continent order, with their tallies. */
export function bordersContinents(read: BorderRead) {
  return CONTINENTS.flatMap((continent) => {
    const tally = read.continents[continent];
    return tally ? [{ continent, tally }] : [];
  });
}

/**
 * Who tells a group's places apart better over the pairs you both played: "you", "atlas",
 * "level", or null when Atlas played none of them.
 */
export function bordersLead(t: BorderTally): "you" | "atlas" | "level" | null {
  if (t.atlasPlayed === 0) return null;
  if (t.rightWhereAtlas === t.atlasRight) return "level";
  return t.rightWhereAtlas > t.atlasRight ? "you" : "atlas";
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

const pct = (right: number, of: number) => `${Math.round((right / of) * 100)}%`;

/** "Atlas called 10 of the 15 it played right", or how it sat out. */
function atlasPart(t: BorderTally): string {
  if (t.atlasPlayed === 0) return t.pairs === 1 ? "Atlas sat it out" : "Atlas sat them all out";
  if (t.atlasPlayed === t.pairs) {
    return `Atlas called ${t.atlasRight} right (${pct(t.atlasRight, t.atlasPlayed)})`;
  }
  return `Atlas called ${t.atlasRight} of the ${t.atlasPlayed} it played right (${pct(t.atlasRight, t.atlasPlayed)})`;
}

/**
 * The headline: "Over 16 pairs you called 12 right (75%); Atlas called 10 of the 15 it played
 * right (67%)."
 */
export function bordersLine(t: BorderTally): string {
  return `Over ${count(t.pairs, "pair")} you called ${t.right} right (${pct(t.right, t.pairs)}); ${atlasPart(t)}.`;
}

/** What the headline adds up to, over the pairs you both played, or null when Atlas played none. */
export function bordersVerdict(t: BorderTally): string | null {
  const lead = bordersLead(t);
  if (lead === null) return null;
  const over =
    t.atlasPlayed === t.pairs
      ? "Over the same pairs"
      : `On the ${count(t.atlasPlayed, "pair")} you both played`;
  const score = `you called ${t.rightWhereAtlas} right to Atlas's ${t.atlasRight}`;
  if (lead === "you") return `${over} ${score}: you see borders Atlas misses.`;
  if (lead === "atlas") return `${over} ${score}: Atlas still reads borders better.`;
  return `${over} ${score}: level with Atlas.`;
}

/** One group in words: "You 5 of 6 right, Atlas 4 of 6." */
export function bordersGroupLine(t: BorderTally): string {
  const you = `You ${t.right} of ${t.pairs} right`;
  if (t.atlasPlayed === 0) return `${you}; Atlas sat ${t.pairs === 1 ? "it" : "them all"} out.`;
  return `${you}, Atlas ${t.atlasRight} of ${t.atlasPlayed}.`;
}

/**
 * Which way the wrong calls went on one kind of pair: one country taken for two, or two
 * neighbours taken for one. Null when neither side got one wrong.
 */
export function bordersSlipLine(t: BorderTally, same: boolean): string | null {
  const yours = t.pairs - t.right;
  const atlas = t.atlasPlayed - t.atlasRight;
  if (yours === 0 && atlas === 0) return null;
  const times = (n: number) => (n === 0 ? "never" : n === 1 ? "once" : `${n} times`);
  const what = same ? "Took one country for two" : "Took two neighbours for one country";
  return `${what}: you ${times(yours)}, Atlas ${times(atlas)}.`;
}
