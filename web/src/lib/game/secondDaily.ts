/**
 * Today's Second opinion: five photos a day that Atlas pinned, dealt from the UTC date by the
 * seeded shuffle the other daily games use (its own seed, apart from theirs), so friends weigh up
 * the same pins of Atlas's.
 *
 * One try a day: each photo is kept as it ends (./dailyRuns.ts), so a reload picks up at the next
 * photo and a day with all five played shows its result instead of dealing again. It never
 * touches the free game's best, and the share line is points and a square a photo by what you did
 * with Atlas's pin, so it names no place.
 *
 * Points are not read back: each side's are worked out again from its pin's distance
 * (`scoreDistance`), and a kept pin must be Atlas's own, at Atlas's distance, so a stored day
 * can't claim a score its pins didn't earn. A kept day resumes only while its photos are the ones
 * the day deals, in that order.
 */

import { formatPoints, scoreDistance, type LngLat } from "@/lib/geo";

import { hashSeed, seededShuffle } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import {
  SECOND_PHOTOS,
  SECOND_PHOTO_POINTS,
  helped,
  hurt,
  secondTotals,
  type SecondRound,
} from "./secondOpinion";

export const SECOND_DAILY_KEY = "whereabout:second-opinion-daily";

/** One day's game: the photos played so far, in the order dealt. */
export interface SecondDay {
  results: readonly SecondRound[];
}

/** The seed of `day`'s game. */
export function dailySecondSeed(day: string): number {
  return hashSeed(`whereabout:second-opinion:${day}`);
}

/** The day's photos: the same for everyone on `day` with the same photos to deal. */
export function dailySecondOrder(ids: readonly string[], day: string): string[] {
  return seededShuffle([...ids], dailySecondSeed(day)).slice(0, SECOND_PHOTOS);
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
// No two places on Earth are more than half its circumference apart.
const distance = (v: unknown): v is number => finite(v) && v >= 0 && v <= 20_050;

function parsePoint(value: unknown): LngLat | null {
  if (typeof value !== "object" || value === null) return null;
  const { lng, lat } = value as Record<string, unknown>;
  if (!finite(lng) || !finite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 540) return null;
  return { lng, lat };
}

function parseRound(value: unknown): SecondRound | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || v.id === "") return null;
  if (typeof v.kept !== "boolean" || !distance(v.km) || !distance(v.atlasKm)) return null;
  const at = parsePoint(v.at);
  const atlas = parsePoint(v.atlas);
  if (!at || !atlas) return null;
  // A kept pin is Atlas's own: the same place, the same distance.
  if (v.kept && (at.lng !== atlas.lng || at.lat !== atlas.lat || v.km !== v.atlasKm)) return null;
  return {
    id: v.id,
    at,
    atlas,
    kept: v.kept,
    km: v.km,
    score: scoreDistance(v.km),
    atlasKm: v.atlasKm,
    atlasScore: scoreDistance(v.atlasKm),
  };
}

/** A stored day read back only in the shape `rememberSecondDay` writes, else null. */
export function parseSecondDay(value: unknown): SecondDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { results: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > SECOND_PHOTOS) return null;
  const results = raw.map(parseRound);
  if (!results.every((r) => r !== null)) return null;
  if (new Set(results.map((r) => r!.id)).size !== results.length) return null;
  return { results: results as SecondRound[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadSecondDays(): Record<string, SecondDay> {
  return loadKeptDays(SECOND_DAILY_KEY, parseSecondDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadSecondDay(day: string): SecondDay | null {
  return loadSecondDays()[day] ?? null;
}

/** Keep `results` as the game for `day`, written in the shape `parseSecondDay` reads. */
export function rememberSecondDay(day: string, results: readonly SecondRound[]): void {
  // The scores ride along but are never read back: `parseSecondDay` works them out again.
  const entry: SecondDay = { results: results.map((r) => ({ ...r })) };
  rememberKeptDay(SECOND_DAILY_KEY, day, entry, parseSecondDay);
}

/** The kept photos a day resumes from: all of them while they are the day's in order, else none. */
export function secondResume(
  order: readonly string[],
  kept: readonly SecondRound[] | undefined,
): SecondRound[] {
  if (!kept || kept.length > order.length) return [];
  return kept.every((r, i) => r.id === order[i]) ? [...kept] : [];
}

/** Whether every photo of the day has been played. */
export function secondDayDone(entry: SecondDay | null): boolean {
  return entry !== null && entry.results.length >= SECOND_PHOTOS;
}

/**
 * A photo in the share, by what you did with Atlas's pin: 🟦 kept it, 🟩 moved it nearer, 🟥
 * moved it further, 🟨 moved it but landed level.
 */
export function secondSquare(r: SecondRound): string {
  if (r.kept) return "🟦";
  if (helped(r)) return "🟩";
  return hurt(r) ? "🟥" : "🟨";
}

/**
 * The share line: the day, your points beside Atlas's, the pins moved and how many helped, and a
 * square a photo. Points and squares only, so it names no place.
 */
export function secondDailyShare(
  day: string,
  results: readonly SecondRound[],
  href: string,
): string {
  const { you, atlas, moved, helped: nearer } = secondTotals(results);
  return [
    `Whereabout · Second opinion · ${day}`,
    `🤝 ${formatPoints(you)} of ${formatPoints(results.length * SECOND_PHOTO_POINTS)} · Atlas ${formatPoints(atlas)}`,
    `Moved ${moved} of ${results.length}, ${nearer} nearer`,
    results.map(secondSquare).join(""),
    dailyRunUrl(href),
  ].join("\n");
}
