/**
 * Today's Next door: eight rounds a day, dealt from the UTC date by the same deal as a free game
 * (`dealNextDoor`) over the build's sets, driven by a seeded random of the day's own (apart from
 * the other daily games' seeds), so friends measure from the same photos.
 *
 * One try a day: each tap is kept the moment it is made (./dailyRuns.ts), so a reload picks up at
 * the next round and a day with all eight tapped shows its result instead of dealing again. It
 * never touches the free game's best, and the share line is counts and a square a round, so it
 * names no place.
 *
 * A tap is kept as the round's photos, where each was taken, the tap and Atlas's pins for them;
 * whether you and Atlas were right is never read back but judged again (`judgeNextDoor`), so a
 * stored day can't claim a score its taps didn't earn. The page carries no coordinates, so a kept
 * day resumes only while its rounds are the ones the day deals, in that order, and (once their
 * records are fetched) each photo and each of Atlas's pins is where the records say.
 */

import type { LngLat } from "@/lib/geo";

import { hashSeed, mulberry32 } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import type { GameRecord } from "./deck";
import {
  NEXT_DOOR_CHOICES,
  NEXT_DOOR_ROUNDS,
  atlasNextDoorScore,
  dealNextDoor,
  judgeNextDoor,
  nextDoorScore,
  type NextDoorResult,
  type NextDoorRound,
} from "./nextDoor";

export const NEXT_DOOR_DAILY_KEY = "whereabout:next-door-daily";

/** One round as it was tapped: enough to judge it again. */
export interface NextDoorDayTap {
  /** The photo to measure from, and the three to choose from, in the order shown. */
  anchor: string;
  ids: readonly string[];
  /** Where the first photo was taken, and the three, in order. */
  at: LngLat;
  places: readonly LngLat[];
  /** The photo tapped (0 to 2). */
  pick: number;
  /** Atlas's pins: for the first photo, then the three in order; null where it didn't pin one. */
  atlas: readonly (LngLat | null)[];
}

/** One day's game: the rounds tapped so far, in the order dealt. */
export interface NextDoorDay {
  taps: readonly NextDoorDayTap[];
}

/** The seed of `day`'s game. */
export function dailyNextDoorSeed(day: string): number {
  return hashSeed(`whereabout:next-door:${day}`);
}

/** The day's rounds: the same for everyone on `day` with the same sets to deal from. */
export function dailyNextDoorRounds(sets: readonly NextDoorRound[], day: string): NextDoorRound[] {
  return dealNextDoor(sets, mulberry32(dailyNextDoorSeed(day)));
}

/** A tap judged again from what was kept; null if it can't be judged. */
export function judgeNextDoorTap(t: NextDoorDayTap): NextDoorResult | null {
  return judgeNextDoor(
    { anchor: t.anchor, ids: t.ids },
    t.pick,
    t.at,
    t.places,
    t.atlas[0],
    t.atlas.slice(1),
  );
}

/** Every kept tap of a day, judged again; the day stops at the first that can't be. */
export function nextDoorDayResults(taps: readonly NextDoorDayTap[]): NextDoorResult[] {
  const results: NextDoorResult[] = [];
  for (const t of taps) {
    const r = judgeNextDoorTap(t);
    if (!r) break;
    results.push(r);
  }
  return results;
}

const id = (v: unknown): v is string => typeof v === "string" && v !== "";

function lngLat(v: unknown): v is LngLat {
  if (typeof v !== "object" || v === null) return false;
  const { lng, lat } = v as Record<string, unknown>;
  return (
    typeof lng === "number" &&
    typeof lat === "number" &&
    Math.abs(lng) <= 180 &&
    Math.abs(lat) <= 90
  );
}

const pin = (v: unknown): v is LngLat | null => v === null || lngLat(v);
const copy = (p: LngLat): LngLat => ({ lng: p.lng, lat: p.lat });

function ofLength<T>(value: unknown, n: number, item: (v: unknown) => v is T): T[] | null {
  if (!Array.isArray(value) || value.length !== n) return null;
  return value.every(item) ? (value as T[]) : null;
}

function parseTap(value: unknown): NextDoorDayTap | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  const ids = ofLength(v.ids, NEXT_DOOR_CHOICES, id);
  const places = ofLength(v.places, NEXT_DOOR_CHOICES, lngLat);
  const atlas = ofLength(v.atlas, NEXT_DOOR_CHOICES + 1, pin);
  if (!id(v.anchor) || !ids || !lngLat(v.at) || !places || !atlas) return null;
  if (new Set([v.anchor, ...ids]).size !== NEXT_DOOR_CHOICES + 1) return null;
  if (typeof v.pick !== "number" || !Number.isInteger(v.pick)) return null;
  const tap: NextDoorDayTap = {
    anchor: v.anchor,
    ids,
    at: copy(v.at),
    places: places.map(copy),
    pick: v.pick,
    atlas: atlas.map((p) => (p ? copy(p) : null)),
  };
  // Only a round with one photo clearly nearest, tapped on one of its photos.
  return judgeNextDoorTap(tap) ? tap : null;
}

/** A stored day read back only in the shape `rememberNextDoorDay` writes, else null. */
export function parseNextDoorDay(value: unknown): NextDoorDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { taps: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > NEXT_DOOR_ROUNDS) return null;
  const taps = raw.map(parseTap);
  if (!taps.every((t) => t !== null)) return null;
  // Never a photo twice in one day's game.
  const ids = taps.flatMap((t) => [t!.anchor, ...t!.ids]);
  if (new Set(ids).size !== ids.length) return null;
  return { taps: taps as NextDoorDayTap[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadNextDoorDays(): Record<string, NextDoorDay> {
  return loadKeptDays(NEXT_DOOR_DAILY_KEY, parseNextDoorDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadNextDoorDay(day: string): NextDoorDay | null {
  return loadNextDoorDays()[day] ?? null;
}

/** Keep `taps` as the game for `day`, written in the shape `parseNextDoorDay` reads. */
export function rememberNextDoorDay(day: string, taps: readonly NextDoorDayTap[]): void {
  const entry: NextDoorDay = {
    taps: taps.map((t) => ({
      anchor: t.anchor,
      ids: [...t.ids],
      at: copy(t.at),
      places: t.places.map(copy),
      pick: t.pick,
      atlas: t.atlas.map((p) => (p ? copy(p) : null)),
    })),
  };
  rememberKeptDay(NEXT_DOOR_DAILY_KEY, day, entry, parseNextDoorDay);
}

/** The tap a round's records make of `pick`: where each photo was taken and Atlas's pins. */
export function nextDoorTap(
  round: NextDoorRound,
  pick: number,
  anchor: GameRecord,
  shown: readonly GameRecord[],
): NextDoorDayTap {
  const where = (r: GameRecord): LngLat => ({ lng: r.photo.lng, lat: r.photo.lat });
  const atlas = (r: GameRecord): LngLat | null =>
    r.atlas ? { lng: r.atlas.lng, lat: r.atlas.lat } : null;
  return {
    anchor: round.anchor,
    ids: [...round.ids],
    at: where(anchor),
    places: shown.map(where),
    pick,
    atlas: [anchor, ...shown].map(atlas),
  };
}

/**
 * The kept taps whose rounds are the day's, in order: the ones a day can resume from before their
 * records are fetched to check them (`nextDoorResume`). None when any is not the day's.
 */
export function nextDoorKept(
  rounds: readonly NextDoorRound[],
  kept: readonly NextDoorDayTap[] | undefined,
): NextDoorDayTap[] {
  if (!kept || kept.length > rounds.length) return [];
  const fits = kept.every(
    (t, i) =>
      t.anchor === rounds[i].anchor &&
      t.ids.length === rounds[i].ids.length &&
      t.ids.every((photo, j) => photo === rounds[i].ids[j]),
  );
  return fits ? [...kept] : [];
}

const same = (a: LngLat | null, b: LngLat | null) =>
  a === null || b === null ? a === b : a.lng === b.lng && a.lat === b.lat;

/**
 * The kept taps a day resumes from: all of them while they are the day's rounds in order and the
 * records say each photo was taken, and Atlas pinned it, where the tap says; else none.
 */
export function nextDoorResume(
  rounds: readonly NextDoorRound[],
  kept: readonly NextDoorDayTap[] | undefined,
  records: ReadonlyMap<string, GameRecord>,
): NextDoorDayTap[] {
  const taps = nextDoorKept(rounds, kept);
  const fits = taps.every((t, i) => {
    const anchor = records.get(t.anchor);
    const shown = t.ids.map((photo) => records.get(photo));
    if (!anchor || shown.some((r) => !r)) return false;
    const truth = nextDoorTap(rounds[i], t.pick, anchor, shown as GameRecord[]);
    return (
      same(truth.at, t.at) &&
      truth.places.every((p, j) => same(p, t.places[j])) &&
      truth.atlas.every((p, j) => same(p, t.atlas[j]))
    );
  });
  return fits ? taps : [];
}

/** Whether every round of the day has been tapped. */
export function nextDoorDayDone(entry: NextDoorDay | null): boolean {
  return entry !== null && entry.taps.length >= NEXT_DOOR_ROUNDS;
}

/** A round's square for one side: 🟩 right, 🟥 wrong, ⬜ sat out (Atlas didn't pin all four). */
export function nextDoorSquare(correct: boolean | null): string {
  if (correct === null) return "⬜";
  return correct ? "🟩" : "🟥";
}

/**
 * The share line: the day, your right taps, a square a round for you and a row for Atlas under
 * it, and Atlas's tally on the rounds it played. Counts and squares only, so it names no place.
 */
export function nextDoorDailyShare(
  day: string,
  results: readonly NextDoorResult[],
  href: string,
): string {
  const atlas = atlasNextDoorScore(results);
  const lines = [
    `Whereabout · Next door · ${day}`,
    `🏘️ ${nextDoorScore(results)} of ${results.length}`,
    results.map((r) => nextDoorSquare(r.correct)).join(""),
  ];
  if (atlas.played > 0) {
    lines.push(results.map((r) => nextDoorSquare(r.atlasCorrect)).join(""));
    const out = results.length - atlas.played;
    lines.push(`Atlas: ${atlas.right} of ${atlas.played}${out > 0 ? ` (sat out ${out})` : ""}`);
  }
  lines.push(dailyRunUrl(href));
  return lines.join("\n");
}
