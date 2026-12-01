/**
 * Today's Push your luck: five photos a day, dealt from the UTC date by the seeded shuffle the
 * other daily games use (its own seed, apart from theirs), with each photo's four country names
 * picked from the same seed, so friends run the same photos against the same names.
 *
 * One try a day: each photo is kept as it ends (./dailyRuns.ts), so a reload picks up at the next
 * photo and a day with all five played shows its result instead of dealing again. It never
 * touches the free game's best, and the share line is points and a square a photo by how far it
 * went, so it names no place.
 *
 * Points are not read back: each side's are worked out again from its play (`luckPoints`), and a
 * pin's rightness from its distance, so a stored day can't claim a pot its answers didn't win. A
 * kept day resumes only while its photos are the ones the day deals, in that order.
 */

import { CONTINENTS, type Continent } from "@/lib/continents";
import { formatPoints } from "@/lib/geo";

import { hashSeed, seededShuffle } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import {
  LUCK_PHOTOS,
  LUCK_PHOTO_MAX,
  PIN_KM,
  luckPoints,
  luckTotals,
  type AtlasLuck,
  type LuckPlay,
  type LuckResult,
} from "./pushLuck";

export const LUCK_DAILY_KEY = "whereabout:push-your-luck-daily";

/** One day's game: the photos played so far, in the order dealt. */
export interface LuckDay {
  results: readonly LuckResult[];
}

/** The seed of `day`'s game, which also picks each photo's four names. */
export function dailyLuckSeed(day: string): number {
  return hashSeed(`whereabout:push-your-luck:${day}`);
}

/** The day's photos: the same for everyone on `day` with the same photos to deal. */
export function dailyLuckOrder(ids: readonly string[], day: string): string[] {
  return seededShuffle([...ids], dailyLuckSeed(day)).slice(0, LUCK_PHOTOS);
}

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
// No two places on Earth are more than half its circumference apart.
const distance = (v: unknown): v is number => finite(v) && v >= 0 && v <= 20_050;
const code = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{2}$/.test(v);

function parsePoint(value: unknown) {
  if (typeof value !== "object" || value === null) return null;
  const { lng, lat } = value as Record<string, unknown>;
  if (!finite(lng) || !finite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 540) return null;
  return { lng, lat };
}

/** A play read back, its pin's rightness worked out from the distance; null when malformed. */
function parsePlay(v: Record<string, unknown>): LuckPlay | null {
  const { went, right, km } = v;
  if (went !== 1 && went !== 2 && went !== 3) return null;
  if (went === 3) return distance(km) ? { went, right: km <= PIN_KM, km } : null;
  if (typeof right !== "boolean" || km !== null) return null;
  return { went, right, km: null };
}

function parseAtlas(value: unknown): AtlasLuck | null | undefined {
  if (value === null) return null;
  if (typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const play = parsePlay(v);
  if (!play) return undefined;
  if (!CONTINENTS.includes(v.continent as Continent)) return undefined;
  const country = v.country === null ? null : code(v.country) ? v.country : undefined;
  if (country === undefined || (play.went > 1 && country === null)) return undefined;
  const at = v.at === null ? null : parsePoint(v.at);
  if ((play.went === 3) !== (at !== null)) return undefined;
  return { ...play, continent: v.continent as Continent, country, at };
}

function parseResult(value: unknown): LuckResult | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || v.id === "") return null;
  const raw = v.play;
  if (typeof raw !== "object" || raw === null) return null;
  const play = parsePlay(raw as Record<string, unknown>);
  if (!play) return null;
  const at = v.at === null ? null : parsePoint(v.at);
  if ((play.went === 3) !== (at !== null)) return null;
  const atlas = parseAtlas(v.atlas);
  if (atlas === undefined) return null;
  return { id: v.id, play, points: luckPoints(play), at, atlas };
}

/** A stored day read back only in the shape `rememberLuckDay` writes, else null. */
export function parseLuckDay(value: unknown): LuckDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { results: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > LUCK_PHOTOS) return null;
  const results = raw.map(parseResult);
  if (!results.every((r) => r !== null)) return null;
  if (new Set(results.map((r) => r!.id)).size !== results.length) return null;
  return { results: results as LuckResult[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadLuckDays(): Record<string, LuckDay> {
  return loadKeptDays(LUCK_DAILY_KEY, parseLuckDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadLuckDay(day: string): LuckDay | null {
  return loadLuckDays()[day] ?? null;
}

/** Keep `results` as the game for `day`, written in the shape `parseLuckDay` reads. */
export function rememberLuckDay(day: string, results: readonly LuckResult[]): void {
  // The points ride along but are never read back: `parseLuckDay` works them out again.
  const entry: LuckDay = { results: results.map((r) => ({ ...r })) };
  rememberKeptDay(LUCK_DAILY_KEY, day, entry, parseLuckDay);
}

/** The kept photos a day resumes from: all of them while they are the day's in order, else none. */
export function luckResume(
  order: readonly string[],
  kept: readonly LuckResult[] | undefined,
): LuckResult[] {
  if (!kept || kept.length > order.length) return [];
  return kept.every((r, i) => r.id === order[i]) ? [...kept] : [];
}

/** Whether every photo of the day has been played. */
export function luckDayDone(entry: LuckDay | null): boolean {
  return entry !== null && entry.results.length >= LUCK_PHOTOS;
}

/**
 * A photo in the share, by how far it went: 🟩 a pin that paid, 🟨 the country banked, 🟧 the
 * continent banked, 🟥 a lost pot.
 */
export function luckSquare(r: LuckResult): string {
  if (!r.play.right) return "🟥";
  if (r.play.went === 3) return "🟩";
  return r.play.went === 2 ? "🟨" : "🟧";
}

/**
 * The share line: the day, your points beside Atlas's, the photos taken all the way, and a square
 * a photo. Points and squares only, so it names no place.
 */
export function luckDailyShare(day: string, results: readonly LuckResult[], href: string): string {
  const { you, atlas, allTheWay } = luckTotals(results);
  return [
    `Whereabout · Push your luck · ${day}`,
    `🎰 ${formatPoints(you)} of ${formatPoints(results.length * LUCK_PHOTO_MAX)} · Atlas ${formatPoints(atlas)}`,
    `All the way on ${allTheWay} of ${results.length}`,
    results.map(luckSquare).join(""),
    dailyRunUrl(href),
  ].join("\n");
}
