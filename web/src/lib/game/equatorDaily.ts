/**
 * Today's How far from the equator?: six photos a day that everyone calls in the same order, dealt
 * from the UTC date by the free game's own even deal (`dealEquator` in ./equator.ts), so each
 * photo's band is still drawn by a fair die and always calling the mid-latitudes is still a guess.
 *
 * One try a day: each call is kept the moment it is made (./dailyRuns.ts), so a reload picks up at
 * the next photo and a day with all six called shows its result instead of dealing it again. A
 * call is kept as the photo, the band picked and the two latitudes it was judged on (the spot's
 * and Atlas's pin's); whether you and Atlas were right is judged again from those
 * (`judgeEquator`), never read from storage, so a stored day can't claim a score its calls didn't
 * earn. The page resumes a kept day only while its photos are the day's, in order, and every kept
 * latitude is the page's own (`equatorResume`); anything else starts the day afresh. It never
 * touches the free game's best, and the share line is a score and squares only, so it names no
 * place, band or latitude.
 */

import { hashSeed } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import {
  EQUATOR_PHOTOS,
  LAT_BANDS,
  dealEquator,
  equatorTotals,
  judgeEquator,
  type EquatorEntry,
  type EquatorMap,
  type EquatorResult,
  type LatBand,
} from "./equator";

export const EQUATOR_DAILY_KEY = "whereabout:equator-daily";

/** One photo as it was called: enough to judge it again. */
export interface EquatorDayCall {
  id: string;
  picked: LatBand;
  /** The spot's latitude, and Atlas's pin's (null where it didn't pin one), in degrees. */
  lat: number;
  atlasLat: number | null;
}

/** One day's game: the photos called so far, in the order dealt. */
export interface EquatorDay {
  calls: readonly EquatorDayCall[];
}

/** The day's seed, apart from the Daily Five's and the other daily games'. */
export function equatorDaySeed(day: string): number {
  return hashSeed(`whereabout:equator:${day}`);
}

/** The day's photos: the same for everyone on `day` with the same latitudes to deal from. */
export function dailyEquatorOrder(map: EquatorMap, day: string): string[] {
  return dealEquator(map, equatorDaySeed(day));
}

/** Every kept call of a day, judged again from its own latitudes. */
export function equatorDayResults(calls: readonly EquatorDayCall[]): EquatorResult[] {
  return calls.map((c) => judgeEquator(c.id, c.picked, { lat: c.lat, atlasLat: c.atlasLat }));
}

/** The call a photo's entry makes of `picked`. */
export function equatorCall(id: string, picked: LatBand, entry: EquatorEntry): EquatorDayCall {
  return { id, picked, lat: entry.lat, atlasLat: entry.atlasLat };
}

/**
 * The kept calls a day resumes from: all of them while they are the day's photos in `order`, in
 * order, and each kept latitude is the one `map` has for its photo; else none.
 */
export function equatorResume(
  order: readonly string[],
  kept: readonly EquatorDayCall[] | undefined,
  map: EquatorMap,
): EquatorDayCall[] {
  if (!kept || kept.length > order.length) return [];
  const fits = kept.every((c, i) => {
    const entry = Object.hasOwn(map, c.id) ? map[c.id] : undefined;
    return order[i] === c.id && entry?.lat === c.lat && entry.atlasLat === c.atlasLat;
  });
  return fits ? [...kept] : [];
}

/** Whether every photo of the day has been called. */
export function equatorDayDone(entry: EquatorDay | null): boolean {
  return entry !== null && entry.calls.length >= EQUATOR_PHOTOS;
}

const isBand = (v: unknown): v is LatBand => LAT_BANDS.includes(v as LatBand);

const latitude = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 90;

function parseCall(value: unknown): EquatorDayCall | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, picked, lat, atlasLat } = value as Record<string, unknown>;
  if (typeof id !== "string" || id === "" || !isBand(picked) || !latitude(lat)) return null;
  if (atlasLat !== null && !latitude(atlasLat)) return null;
  return { id, picked, lat, atlasLat };
}

/** A stored day read back only in the shape `rememberEquatorDay` writes, else null. */
export function parseEquatorDay(value: unknown): EquatorDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { calls: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > EQUATOR_PHOTOS) return null;
  const calls = raw.map(parseCall);
  if (!calls.every((c) => c !== null)) return null;
  // Never a photo twice in one day's game.
  if (new Set(calls.map((c) => c!.id)).size !== calls.length) return null;
  return { calls: calls as EquatorDayCall[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadEquatorDays(): Record<string, EquatorDay> {
  return loadKeptDays(EQUATOR_DAILY_KEY, parseEquatorDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadEquatorDay(day: string): EquatorDay | null {
  return loadEquatorDays()[day] ?? null;
}

/** Keep `calls` as the game for `day`, written in the shape `parseEquatorDay` reads. */
export function rememberEquatorDay(day: string, calls: readonly EquatorDayCall[]): void {
  const entry: EquatorDay = {
    calls: calls.map(({ id, picked, lat, atlasLat }) => ({ id, picked, lat, atlasLat })),
  };
  rememberKeptDay(EQUATOR_DAILY_KEY, day, entry, parseEquatorDay);
}

/** A photo's square for one call: 🟩 right, 🟨 a band off, 🟥 further off, ⬜ no call (no pin). */
export function latSquare(call: LatBand | null, truth: LatBand): string {
  if (call === null) return "⬜";
  const off = Math.abs(LAT_BANDS.indexOf(call) - LAT_BANDS.indexOf(truth));
  return off === 0 ? "🟩" : off === 1 ? "🟨" : "🟥";
}

/**
 * The share line: the day, your right calls, a square a photo for you and a row for Atlas's pins
 * under it, and Atlas's tally on the photos it pinned. Counts and squares only, so it names no
 * place, band or latitude.
 */
export function equatorDailyShare(
  day: string,
  results: readonly EquatorResult[],
  href: string,
): string {
  const { right, atlasRight, atlasPlayed } = equatorTotals(results);
  const lines = [
    `Whereabout · How far from the equator? · ${day}`,
    `☀️ ${right} of ${results.length}`,
    results.map((r) => latSquare(r.picked, r.truth)).join(""),
  ];
  if (atlasPlayed > 0) {
    lines.push(results.map((r) => latSquare(r.atlas, r.truth)).join(""));
    const out = results.length - atlasPlayed;
    lines.push(`Atlas: ${atlasRight} of ${atlasPlayed}${out > 0 ? ` (no pin on ${out})` : ""}`);
  }
  lines.push(dailyRunUrl(href));
  return lines.join("\n");
}
