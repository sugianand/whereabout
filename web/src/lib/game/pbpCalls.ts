/**
 * How early you call it, for Your map: over every Photo by photo country, how many photos you
 * took before naming it and how often you were right at each count, beside Atlas's pooled calls
 * on the same countries, by the continent each country is on.
 *
 * Every country is counted once, as it is named (`recordPbpCall`): free games, friends'
 * challenges and today's game alike, so a reload adds nothing (a country is never named twice).
 * Only counts are kept, never a country or a photo: for each side, how many names were given after
 * one, two, three and four photos, and how many of those were right. Averages, rates and points
 * follow from those. Atlas's side counts only countries it played; it sits out one it guessed
 * none of the photos of.
 */

import { CONTINENTS, continentOf, type Continent } from "@/lib/continents";

import { PBP_PHOTOS, pbpPoints, type PbpResult } from "./photoByPhoto";

export const PBP_CALLS_KEY = "whereabout:photo-by-photo-calls";

/** One side's calls: `calls[k]` names given after k + 1 photos, `right[k]` of them right. */
export interface PbpSide {
  calls: number[];
  right: number[];
}

/** One continent's countries, for you and for Atlas. */
export interface PbpCallTally {
  you: PbpSide;
  atlas: PbpSide;
}

export type PbpCalls = Partial<Record<Continent, PbpCallTally>>;

const zeros = () => Array.from({ length: PBP_PHOTOS }, () => 0);
const emptySide = (): PbpSide => ({ calls: zeros(), right: zeros() });

function parseSide(value: unknown): PbpSide | null {
  if (typeof value !== "object" || value === null) return null;
  const { calls, right } = value as Record<string, unknown>;
  const counts = (v: unknown): v is number[] =>
    Array.isArray(v) &&
    v.length === PBP_PHOTOS &&
    v.every((n) => Number.isInteger(n) && (n as number) >= 0);
  if (!counts(calls) || !counts(right)) return null;
  if (right.some((r, k) => r > calls[k]!)) return null;
  return { calls: [...calls], right: [...right] };
}

function parseTally(value: unknown): PbpCallTally | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const you = parseSide(v.you);
  const atlas = parseSide(v.atlas);
  if (!you || !atlas) return null;
  const countries = sideCalls(you);
  // Atlas plays no country you didn't, and a continent kept has at least one.
  if (countries === 0 || sideCalls(atlas) > countries) return null;
  return { you, atlas };
}

/** A stored tally read back only in the shape `recordPbpCall` writes; a broken continent is dropped. */
export function parsePbpCalls(value: unknown): PbpCalls {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const calls: PbpCalls = {};
  for (const c of CONTINENTS) {
    const tally = parseTally((value as Record<string, unknown>)[c]);
    if (tally) calls[c] = tally;
  }
  return calls;
}

function addTo(side: PbpSide, shown: number, right: boolean): PbpSide {
  const k = shown - 1;
  return {
    calls: side.calls.map((n, i) => (i === k ? n + 1 : n)),
    right: side.right.map((n, i) => (i === k && right ? n + 1 : n)),
  };
}

/** `calls` with one named country added; unchanged for a country on no continent the game knows. */
export function addPbpCall(calls: PbpCalls, result: PbpResult): PbpCalls {
  const continent = continentOf(result.country);
  if (!continent || result.shown < 1 || result.shown > PBP_PHOTOS) return calls;
  const t = calls[continent] ?? { you: emptySide(), atlas: emptySide() };
  const atlas = result.atlas;
  return {
    ...calls,
    [continent]: {
      you: addTo(t.you, result.shown, result.picked === result.country),
      atlas:
        atlas && atlas.shown >= 1 && atlas.shown <= PBP_PHOTOS
          ? addTo(t.atlas, atlas.shown, atlas.correct)
          : t.atlas,
    },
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
export function loadPbpCalls(): PbpCalls {
  try {
    const raw = storage()?.getItem(PBP_CALLS_KEY);
    return raw ? parsePbpCalls(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

/** Count one named country. Best effort: storage that refuses it changes nothing. */
export function recordPbpCall(result: PbpResult): void {
  try {
    const next = addPbpCall(loadPbpCalls(), result);
    storage()?.setItem(PBP_CALLS_KEY, JSON.stringify(next));
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

const addSides = (a: PbpSide, b: PbpSide): PbpSide => ({
  calls: a.calls.map((n, i) => n + b.calls[i]!),
  right: a.right.map((n, i) => n + b.right[i]!),
});

/** Every continent's tally added up. */
export function pbpCallsTotal(calls: PbpCalls): PbpCallTally {
  return CONTINENTS.reduce<PbpCallTally>(
    (sum, c) => {
      const t = calls[c];
      return t ? { you: addSides(sum.you, t.you), atlas: addSides(sum.atlas, t.atlas) } : sum;
    },
    { you: emptySide(), atlas: emptySide() },
  );
}

/** The continents played, in the game's continent order, with their tallies. */
export function pbpCallsRows(calls: PbpCalls): { continent: Continent; tally: PbpCallTally }[] {
  return CONTINENTS.flatMap((continent) => {
    const tally = calls[continent];
    return tally ? [{ continent, tally }] : [];
  });
}

/** How many names a side gave. */
export function sideCalls(side: PbpSide): number {
  return side.calls.reduce((a, b) => a + b, 0);
}

/** How many of them were right. */
export function sideRight(side: PbpSide): number {
  return side.right.reduce((a, b) => a + b, 0);
}

/** The photos a side took before naming a country, on average; 0 with no names. */
export function sideAveragePhotos(side: PbpSide): number {
  const n = sideCalls(side);
  return n === 0 ? 0 : side.calls.reduce((sum, c, k) => sum + c * (k + 1), 0) / n;
}

/** The points a side's names scored, by the game's rule. */
export function sidePoints(side: PbpSide): number {
  return side.right.reduce((sum, r, k) => sum + r * pbpPoints(k + 1, true), 0);
}

/** A whole percentage of `part` in `of`, or null when there is nothing to divide. */
export function percent(part: number, of: number): number | null {
  return of === 0 ? null : Math.round((part / of) * 100);
}

const countries = (n: number) => `${n.toLocaleString("en-US")} countr${n === 1 ? "y" : "ies"}`;
/** "1 photo", "1.8 photos": an average to one decimal place. */
const photos = (x: number) => {
  const r = Math.round(x * 10) / 10;
  return `${r.toLocaleString("en-US")} photo${r === 1 ? "" : "s"}`;
};

/**
 * The headline: "Over 12 countries you named them after 1.8 photos on average and were right on
 * 9 (75%); Atlas, pooling its reads, named 11 after 2.1 and was right on 10 (91%)."
 */
export function pbpCallsLine(t: PbpCallTally): string {
  const n = sideCalls(t.you);
  const right = sideRight(t.you);
  const head = `Over ${countries(n)} you named them after ${photos(sideAveragePhotos(t.you))} on average and were right on ${right} (${percent(right, n)}%)`;
  const a = sideCalls(t.atlas);
  if (a === 0) return `${head}; Atlas sat every one of them out.`;
  const aRight = sideRight(t.atlas);
  return `${head}; Atlas, pooling its reads, named ${a} after ${photos(sideAveragePhotos(t.atlas))} and was right on ${aRight} (${percent(aRight, a)}%).`;
}

/** What it adds up to: who scores more a country, calling early against calling right. */
export function pbpCallsVerdict(t: PbpCallTally): string {
  const n = sideCalls(t.you);
  const a = sideCalls(t.atlas);
  if (n === 0 || a === 0) return "";
  const you = sidePoints(t.you) / n;
  const atlas = sidePoints(t.atlas) / a;
  if (Math.abs(you - atlas) < 0.05) return "You and Atlas score about the same a country.";
  return you > atlas
    ? "You score more a country than Atlas's pooled calls."
    : "Atlas's pooled calls score more a country than yours.";
}
