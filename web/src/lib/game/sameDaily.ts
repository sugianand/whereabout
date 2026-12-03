/**
 * Today's Same country?: eight pairs a day, dealt from the UTC date by the same deal as a free
 * game (`dealSamePairs`) driven by a seeded random of the day's own (apart from the other daily
 * games' seeds), so friends make the same calls on the same pairs.
 *
 * One try a day: each call is kept the moment it is made (./dailyRuns.ts), so a reload picks up
 * at the next pair and a day with all eight called shows its result instead of dealing again. It
 * never touches the free game's best, and the share line is counts and a square a pair, so it
 * names no place.
 *
 * A call is kept as the pair's photos, where they were taken, the call and Atlas's country picks;
 * whether you and Atlas were right is never read back but judged again (`judgeSame`), so a stored
 * day can't claim a score its calls didn't earn. A kept day resumes only while its pairs are the
 * ones the day deals, in that order, taken where the catalog says.
 */

import { mulberry32, hashSeed } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import {
  SAME_PAIRS,
  atlasSameScore,
  dealSamePairs,
  judgeSame,
  sameScore,
  type SameCall,
  type SamePair,
  type SameResult,
} from "./sameCountry";

export const SAME_DAILY_KEY = "whereabout:same-country-daily";

/** One pair as it was called: enough to judge it again. */
export interface SameDayCall {
  ids: readonly [string, string];
  /** Where the two photos were taken (catalog country codes). */
  countries: readonly [string, string];
  call: SameCall;
  /** The countries Atlas picked for the two photos, or null where it named none. */
  atlas: readonly [string | null, string | null];
}

/** One day's game: the pairs called so far, in the order dealt. */
export interface SameDay {
  calls: readonly SameDayCall[];
}

/** The seed of `day`'s game. */
export function dailySameSeed(day: string): number {
  return hashSeed(`whereabout:same-country:${day}`);
}

/** The day's pairs: the same for everyone on `day` with the same photos to deal. */
export function dailySamePairs(
  countries: Readonly<Record<string, string>>,
  day: string,
): SamePair[] {
  return dealSamePairs(countries, mulberry32(dailySameSeed(day)));
}

/** A call judged again from what was kept. */
export function judgeDayCall(c: SameDayCall): SameResult {
  return judgeSame(c.call, c.countries, c.atlas);
}

/** Every kept call of a day, judged again. */
export function sameDayResults(calls: readonly SameDayCall[]): SameResult[] {
  return calls.map(judgeDayCall);
}

const COUNTRY = /^[A-Z]{2}$/;
const code = (v: unknown): v is string => typeof v === "string" && COUNTRY.test(v);
const id = (v: unknown): v is string => typeof v === "string" && v !== "";

function two<T>(value: unknown, item: (v: unknown) => v is T): readonly [T, T] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [a, b] = value as unknown[];
  return item(a) && item(b) ? [a, b] : null;
}

function parseCall(value: unknown): SameDayCall | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const ids = two(v.ids, id);
  const countries = two(v.countries, code);
  const atlas = two(v.atlas, (x): x is string | null => x === null || code(x));
  if (!ids || ids[0] === ids[1] || !countries || !atlas || typeof v.call !== "boolean") {
    return null;
  }
  return { ids, countries, call: v.call, atlas };
}

/** A stored day read back only in the shape `rememberSameDay` writes, else null. */
export function parseSameDay(value: unknown): SameDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { calls: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > SAME_PAIRS) return null;
  const calls = raw.map(parseCall);
  if (!calls.every((c) => c !== null)) return null;
  // Never a photo twice in one day's game.
  const ids = calls.flatMap((c) => c!.ids);
  if (new Set(ids).size !== ids.length) return null;
  return { calls: calls as SameDayCall[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadSameDays(): Record<string, SameDay> {
  return loadKeptDays(SAME_DAILY_KEY, parseSameDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadSameDay(day: string): SameDay | null {
  return loadSameDays()[day] ?? null;
}

/** Keep `calls` as the game for `day`, written in the shape `parseSameDay` reads. */
export function rememberSameDay(day: string, calls: readonly SameDayCall[]): void {
  const entry: SameDay = {
    calls: calls.map((c) => ({
      ids: [...c.ids],
      countries: [...c.countries],
      call: c.call,
      atlas: [...c.atlas],
    })),
  };
  rememberKeptDay(SAME_DAILY_KEY, day, entry, parseSameDay);
}

/**
 * The kept calls a day resumes from: all of them while they are the day's pairs in order, each
 * taken where `countries` (the catalog) says, else none.
 */
export function sameResume(
  pairs: readonly SamePair[],
  kept: readonly SameDayCall[] | undefined,
  countries: Readonly<Record<string, string>>,
): SameDayCall[] {
  if (!kept || kept.length > pairs.length) return [];
  const fits = kept.every(
    (c, i) =>
      c.ids[0] === pairs[i].ids[0] &&
      c.ids[1] === pairs[i].ids[1] &&
      c.countries[0] === countries[c.ids[0]]?.toUpperCase() &&
      c.countries[1] === countries[c.ids[1]]?.toUpperCase(),
  );
  return fits ? [...kept] : [];
}

/** Whether every pair of the day has been called. */
export function sameDayDone(entry: SameDay | null): boolean {
  return entry !== null && entry.calls.length >= SAME_PAIRS;
}

/** A pair's square for one side: 🟩 right, 🟥 wrong, ⬜ sat out (Atlas named no country). */
export function sameSquare(correct: boolean | null): string {
  if (correct === null) return "⬜";
  return correct ? "🟩" : "🟥";
}

/**
 * The share line: the day, your right calls, a square a pair for you and a row for Atlas under
 * it, and Atlas's tally on the pairs it played. Counts and squares only, so it names no place.
 */
export function sameDailyShare(day: string, results: readonly SameResult[], href: string): string {
  const atlas = atlasSameScore(results);
  const lines = [
    `Whereabout · Same country? · ${day}`,
    `🛂 ${sameScore(results)} of ${results.length}`,
    results.map((r) => sameSquare(r.correct)).join(""),
  ];
  if (atlas.played > 0) {
    lines.push(results.map((r) => sameSquare(r.atlasCorrect)).join(""));
    const out = results.length - atlas.played;
    lines.push(
      `Atlas: ${atlas.right} of ${atlas.played}${out > 0 ? ` (sat out ${out})` : ""}`,
    );
  }
  lines.push(dailyRunUrl(href));
  return lines.join("\n");
}
