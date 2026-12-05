/**
 * Today's Find the country: eight rounds a day, dealt from the UTC date by the same deal as a free
 * game (`dealFindRounds`) driven by a seeded random of the day's own (apart from the other daily
 * games' seeds), so friends look for the same countries among the same photos.
 *
 * One try a day: each tap is kept the moment it is made (./dailyRuns.ts), so a reload picks up at
 * the next round and a day with all eight tapped shows its result instead of dealing again. It
 * never touches the free game's best, and the share line is counts and a square a round, so it
 * names no place.
 *
 * A tap is kept as the round's country, its four photos, where they were taken, the tap and the
 * weight Atlas gave the named country on each photo; whether you and Atlas were right is never
 * read back but judged again (`judgeFindWeights`), so a stored day can't claim a score its taps
 * didn't earn. A kept day resumes only while its rounds are the ones the day deals, in that order,
 * each photo taken where the catalog says.
 */

import { mulberry32, hashSeed } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import {
  FIND_CHOICES,
  FIND_ROUNDS,
  atlasFindScore,
  dealFindRounds,
  findScore,
  judgeFindWeights,
  type FindResult,
  type FindRound,
} from "./findCountry";

export const FIND_DAILY_KEY = "whereabout:find-country-daily";

/** One round as it was tapped: enough to judge it again. */
export interface FindDayTap {
  /** The country to find (catalog code, upper case). */
  country: string;
  ids: readonly string[];
  /** Where the four photos were taken (catalog codes, upper case), in order. */
  countries: readonly string[];
  /** The photo tapped (0 to 3). */
  pick: number;
  /** The weight Atlas gave the named country on each photo, 0 where it didn't list it. */
  atlas: readonly number[];
}

/** One day's game: the rounds tapped so far, in the order dealt. */
export interface FindDay {
  taps: readonly FindDayTap[];
}

/** The seed of `day`'s game. */
export function dailyFindSeed(day: string): number {
  return hashSeed(`whereabout:find-country:${day}`);
}

/** The day's rounds: the same for everyone on `day` with the same photos to deal. */
export function dailyFindRounds(
  countries: Readonly<Record<string, string>>,
  day: string,
): FindRound[] {
  return dealFindRounds(countries, mulberry32(dailyFindSeed(day)));
}

/** A tap judged again from what was kept; null if it can't be judged. */
export function judgeDayTap(t: FindDayTap): FindResult | null {
  return judgeFindWeights({ country: t.country, ids: t.ids }, t.pick, t.countries, t.atlas);
}

/** Every kept tap of a day, judged again; the day stops at the first that can't be. */
export function findDayResults(taps: readonly FindDayTap[]): FindResult[] {
  const results: FindResult[] = [];
  for (const t of taps) {
    const r = judgeDayTap(t);
    if (!r) break;
    results.push(r);
  }
  return results;
}

const COUNTRY = /^[A-Z]{2}$/;
const code = (v: unknown): v is string => typeof v === "string" && COUNTRY.test(v);
const id = (v: unknown): v is string => typeof v === "string" && v !== "";
const weight = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;

function four<T>(value: unknown, item: (v: unknown) => v is T): T[] | null {
  if (!Array.isArray(value) || value.length !== FIND_CHOICES) return null;
  return value.every(item) ? (value as T[]) : null;
}

function parseTap(value: unknown): FindDayTap | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const ids = four(v.ids, id);
  const countries = four(v.countries, code);
  const atlas = four(v.atlas, weight);
  if (!code(v.country) || !ids || new Set(ids).size !== ids.length || !countries || !atlas) {
    return null;
  }
  if (typeof v.pick !== "number" || !Number.isInteger(v.pick)) return null;
  const tap: FindDayTap = { country: v.country, ids, countries, pick: v.pick, atlas };
  // Only a round that holds exactly one photo of its country, tapped on one of its photos.
  return judgeDayTap(tap) ? tap : null;
}

/** A stored day read back only in the shape `rememberFindDay` writes, else null. */
export function parseFindDay(value: unknown): FindDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { taps: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > FIND_ROUNDS) return null;
  const taps = raw.map(parseTap);
  if (!taps.every((t) => t !== null)) return null;
  // Never a photo twice in one day's game.
  const ids = taps.flatMap((t) => t!.ids);
  if (new Set(ids).size !== ids.length) return null;
  return { taps: taps as FindDayTap[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadFindDays(): Record<string, FindDay> {
  return loadKeptDays(FIND_DAILY_KEY, parseFindDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadFindDay(day: string): FindDay | null {
  return loadFindDays()[day] ?? null;
}

/** Keep `taps` as the game for `day`, written in the shape `parseFindDay` reads. */
export function rememberFindDay(day: string, taps: readonly FindDayTap[]): void {
  const entry: FindDay = {
    taps: taps.map((t) => ({
      country: t.country,
      ids: [...t.ids],
      countries: [...t.countries],
      pick: t.pick,
      atlas: [...t.atlas],
    })),
  };
  rememberKeptDay(FIND_DAILY_KEY, day, entry, parseFindDay);
}

/**
 * The kept taps a day resumes from: all of them while they are the day's rounds in order, each
 * photo taken where `countries` (the catalog) says, else none.
 */
export function findResume(
  rounds: readonly FindRound[],
  kept: readonly FindDayTap[] | undefined,
  countries: Readonly<Record<string, string>>,
): FindDayTap[] {
  if (!kept || kept.length > rounds.length) return [];
  const fits = kept.every(
    (t, i) =>
      t.country === rounds[i].country &&
      t.ids.length === rounds[i].ids.length &&
      t.ids.every(
        (photo, j) =>
          photo === rounds[i].ids[j] && t.countries[j] === countries[photo]?.toUpperCase(),
      ),
  );
  return fits ? [...kept] : [];
}

/** Whether every round of the day has been tapped. */
export function findDayDone(entry: FindDay | null): boolean {
  return entry !== null && entry.taps.length >= FIND_ROUNDS;
}

/** A round's square for one side: 🟩 found, 🟥 missed, ⬜ sat out (Atlas listed none). */
export function findSquare(correct: boolean | null): string {
  if (correct === null) return "⬜";
  return correct ? "🟩" : "🟥";
}

/**
 * The share line: the day, the countries you found, a square a round for you and a row for Atlas
 * under it, and Atlas's tally on the rounds it played. Counts and squares only, so it names no
 * place.
 */
export function findDailyShare(day: string, results: readonly FindResult[], href: string): string {
  const atlas = atlasFindScore(results);
  const lines = [
    `Whereabout · Find the country · ${day}`,
    `🔎 ${findScore(results)} of ${results.length}`,
    results.map((r) => findSquare(r.correct)).join(""),
  ];
  if (atlas.played > 0) {
    lines.push(results.map((r) => findSquare(r.atlasCorrect)).join(""));
    const out = results.length - atlas.played;
    lines.push(`Atlas: ${atlas.right} of ${atlas.played}${out > 0 ? ` (sat out ${out})` : ""}`);
  }
  lines.push(dailyRunUrl(href));
  return lines.join("\n");
}
