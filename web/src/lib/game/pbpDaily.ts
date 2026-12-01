/**
 * Today's Photo by photo: five countries a day, each with four of its photos in one order, dealt
 * from the UTC date by the same deal as the free game (`dealPbp`) with a seed of its own, so
 * friends name the same countries from the same photos in the same order, among the same names.
 *
 * One try a day: each country is kept as it is named (./dailyRuns.ts), so a reload picks up at
 * the next country and a day with all five named shows its result instead of dealing again. It
 * never touches the free game's best, and the share line is points and a square a country, so it
 * names no country and no place.
 *
 * Points are not read back: each side's are worked out again from what it named and after how
 * many photos (`pbpPoints`), so a stored day can't claim points its names didn't earn. A kept day
 * resumes only while its countries are the ones the day deals, in that order (`pbpResume`).
 */

import { hashSeed } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import {
  PBP_COUNTRIES,
  PBP_PHOTOS,
  dealPbp,
  pbpPoints,
  pbpTotals,
  type AtlasPbp,
  type PbpResult,
  type PbpRound,
} from "./photoByPhoto";

export const PBP_DAILY_KEY = "whereabout:photo-by-photo-daily";

/** One day's game: the countries named so far, in the order dealt. */
export interface PbpDay {
  results: readonly PbpResult[];
}

/** The seed of `day`'s game, which also picks each country's four names. */
export function dailyPbpSeed(day: string): number {
  return hashSeed(`whereabout:photo-by-photo:${day}`);
}

/** The day's countries and photos: the same for everyone on `day` with the same catalog. */
export function dailyPbpRounds(
  countries: Record<string, readonly string[]>,
  day: string,
): PbpRound[] {
  return dealPbp(countries, dailyPbpSeed(day));
}

const code = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{2}$/.test(v);
const shownCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= PBP_PHOTOS;

function parseAtlas(value: unknown, truth: string): AtlasPbp | null | undefined {
  if (value === null) return null;
  if (typeof value !== "object") return undefined;
  const { picked, shown, p } = value as Record<string, unknown>;
  if (!code(picked) || !shownCount(shown)) return undefined;
  if (typeof p !== "number" || !Number.isFinite(p) || p <= 0 || p > 1) return undefined;
  const correct = picked === truth;
  return { picked, shown, p, correct, points: pbpPoints(shown, correct) };
}

function parseResult(value: unknown): PbpResult | null {
  if (typeof value !== "object" || value === null) return null;
  const { country, picked, shown, atlas: rawAtlas } = value as Record<string, unknown>;
  if (!code(country) || !code(picked) || !shownCount(shown)) return null;
  const atlas = parseAtlas(rawAtlas, country);
  if (atlas === undefined) return null;
  return { country, picked, shown, points: pbpPoints(shown, picked === country), atlas };
}

/** A stored day read back only in the shape `rememberPbpDay` writes, else null. */
export function parsePbpDay(value: unknown): PbpDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { results: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > PBP_COUNTRIES) return null;
  const results = raw.map(parseResult);
  if (!results.every((r) => r !== null)) return null;
  if (new Set(results.map((r) => r!.country)).size !== results.length) return null;
  return { results: results as PbpResult[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadPbpDays(): Record<string, PbpDay> {
  return loadKeptDays(PBP_DAILY_KEY, parsePbpDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadPbpDay(day: string): PbpDay | null {
  return loadPbpDays()[day] ?? null;
}

/** Keep `results` as the game for `day`, written in the shape `parsePbpDay` reads. */
export function rememberPbpDay(day: string, results: readonly PbpResult[]): void {
  // The points ride along but are never read back: `parsePbpDay` works them out again.
  const entry: PbpDay = {
    results: results.map((r) => ({ ...r, atlas: r.atlas ? { ...r.atlas } : null })),
  };
  rememberKeptDay(PBP_DAILY_KEY, day, entry, parsePbpDay);
}

/**
 * The kept countries a day resumes from: all of them when they are the day's countries in the
 * order dealt, else none, so a day kept against another catalog is dealt afresh.
 */
export function pbpResume(
  rounds: readonly PbpRound[],
  kept: readonly PbpResult[] | undefined,
): PbpResult[] {
  if (!kept || kept.length > rounds.length) return [];
  return kept.every((r, i) => r.country === rounds[i]!.country) ? [...kept] : [];
}

/** Whether every country of the day has been named. */
export function pbpDayDone(entry: PbpDay | null): boolean {
  return entry !== null && entry.results.length >= PBP_COUNTRIES;
}

/**
 * A country in the share, by the points its name scored: 🟩 4 (right on the first photo),
 * 🟨 3, 🟧 2 or 1, 🟥 a wrong name.
 */
export function pbpSquare(r: PbpResult): string {
  if (r.points >= 4) return "🟩";
  if (r.points === 3) return "🟨";
  if (r.points > 0) return "🟧";
  return "🟥";
}

/**
 * The share line: the day, your points beside Atlas's, how many countries you named and after how
 * many photos in all, and a square a country. Counts and squares only, so it names no country.
 */
export function pbpDailyShare(day: string, results: readonly PbpResult[], href: string): string {
  const { you, atlas, right } = pbpTotals(results);
  const photos = results.reduce((sum, r) => sum + r.shown, 0);
  return [
    `Whereabout · Photo by photo · ${day}`,
    `📷 ${you} of ${results.length * PBP_PHOTOS} · Atlas ${atlas}`,
    `${right} of ${results.length} named from ${photos} photo${photos === 1 ? "" : "s"}`,
    results.map(pbpSquare).join(""),
    dailyRunUrl(href),
  ].join("\n");
}
