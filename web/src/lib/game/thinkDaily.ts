/**
 * Today's Think like Atlas: five photos a day, dealt from the UTC date by the seeded shuffle the
 * Daily Five uses (its own seed, apart from the other daily games'), so friends read Atlas on the
 * same photos.
 *
 * One try a day: the pins are kept after every photo (./dailyRuns.ts), so a reload picks up at the
 * next photo not pinned and a day with all five pinned shows its result instead of dealing again.
 * It never touches the free games' best, and the share line is points and a square a photo, so it
 * names no place.
 *
 * Points are not read back: each is worked out again from the distances kept by the main game's
 * own curve (`scoreDistance`), so a stored day can't claim points its pins didn't earn.
 */

import { formatPoints, scoreDistance, type LngLat } from "@/lib/geo";

import { hashSeed, seededShuffle } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import {
  THINK_PHOTOS,
  THINK_PHOTO_POINTS,
  thinkReads,
  thinkTotals,
  type ThinkRound,
} from "./thinkAtlas";

export const THINK_DAILY_KEY = "whereabout:think-like-atlas-daily";

/** One day's game: the photos pinned so far, in the order dealt. */
export interface ThinkDay {
  results: readonly ThinkRound[];
}

/** The day's photos: the same for everyone on `day` with the same photos to deal. */
export function dailyThinkOrder(ids: readonly string[], day: string): string[] {
  return seededShuffle(ids, hashSeed(`whereabout:think-like-atlas:${day}`)).slice(0, THINK_PHOTOS);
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

function parseRound(value: unknown): ThinkRound | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, at: rawAt, atlas: rawAtlas, km, missKm } = value as Record<string, unknown>;
  if (typeof id !== "string" || id === "") return null;
  const at = parsePoint(rawAt);
  const atlas = parsePoint(rawAtlas);
  if (!at || !atlas || !distance(km) || !distance(missKm)) return null;
  return {
    id,
    at,
    atlas,
    km,
    score: scoreDistance(km),
    missKm,
    answerScore: scoreDistance(missKm),
  };
}

/** A stored day read back only in the shape `rememberThinkDay` writes, else null. */
export function parseThinkDay(value: unknown): ThinkDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { results: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > THINK_PHOTOS) return null;
  const results = raw.map(parseRound);
  if (!results.every((r) => r !== null)) return null;
  if (new Set(results.map((r) => r!.id)).size !== results.length) return null;
  return { results: results as ThinkRound[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadThinkDays(): Record<string, ThinkDay> {
  return loadKeptDays(THINK_DAILY_KEY, parseThinkDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadThinkDay(day: string): ThinkDay | null {
  return loadThinkDays()[day] ?? null;
}

/** Keep `results` as the game for `day`, written in the shape `parseThinkDay` reads. */
export function rememberThinkDay(day: string, results: readonly ThinkRound[]): void {
  // The points ride along but are never read back: `parseThinkDay` works them out again.
  const entry: ThinkDay = { results: results.map((r) => ({ ...r })) };
  rememberKeptDay(THINK_DAILY_KEY, day, entry, parseThinkDay);
}

/** Whether every photo of the day has been pinned. */
export function thinkDayDone(entry: ThinkDay | null): boolean {
  return entry !== null && entry.results.length >= THINK_PHOTOS;
}

/**
 * A photo in the share, by how near the pin landed to Atlas's: 🟩 4,000 points or more (about
 * 340 km), 🟨 2,500 (about 1,040 km), 🟧 1,000 (about 2,400 km), 🟥 less.
 */
export function thinkSquare(r: ThinkRound): string {
  if (r.score >= 4000) return "🟩";
  if (r.score >= 2500) return "🟨";
  if (r.score >= 1000) return "🟧";
  return "🟥";
}

/**
 * The share line: the day, your points beside the right answer's on the same photos, how many
 * you read nearer Atlas than the truth, and a square a photo. Points and squares only, so it
 * never names a place or says where Atlas guessed.
 */
export function thinkDailyShare(day: string, results: readonly ThinkRound[], href: string): string {
  const { total, answer } = thinkTotals(results);
  return [
    `Whereabout · Think like Atlas · ${day}`,
    `🧠 ${formatPoints(total)} of ${formatPoints(results.length * THINK_PHOTO_POINTS)} · read Atlas on ${thinkReads(results)} of ${results.length}`,
    results.map(thinkSquare).join(""),
    `Right answer: ${formatPoints(answer)}`,
    dailyRunUrl(href),
  ].join("\n");
}
