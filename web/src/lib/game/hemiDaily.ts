/**
 * Today's North or south?: one run a day that everyone plays on the same photos in the same
 * order, dealt from the UTC date by the free runs' own fair-coin deal (`dealHemisphere` in
 * ./hemisphere.ts), so each photo's side is still a coin flip and always calling north is still a
 * guess.
 *
 * One try a day: each call is kept the moment it is made (./dailyRuns.ts), so a reload picks up
 * at the next photo and a run that has ended shows the day's result instead of dealing it again.
 * A call is kept as the photo, the side picked and the two latitudes it was judged on (the
 * spot's and Atlas's pin's); whether you and Atlas were right is judged again from those
 * (`judgeHemisphere`), never read from storage, so a stored day can't claim a streak its calls
 * didn't earn. The page resumes a kept day only while its photos are the day's, in order, every
 * kept latitude is the page's own and only the last call can be a miss (`hemiResume`); anything
 * else starts the day afresh. It never touches the free runs' best, and the share line is counts
 * and squares only, so it names no place, side or latitude.
 */

import { hashSeed } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay, runSquares, type DailyRun } from "./dailyRuns";
import {
  HEMISPHERES,
  dealHemisphere,
  hemisphereTotals,
  judgeHemisphere,
  type Hemisphere,
  type HemisphereEntry,
  type HemisphereMap,
  type HemisphereResult,
} from "./hemisphere";

export const HEMI_DAILY_KEY = "whereabout:hemisphere-daily";

/** More calls than any deal could hold: a stored day longer than this is not one we wrote. */
const MAX_CALLS = 2000;

/** One photo as it was called: enough to judge it again. */
export interface HemiDayCall {
  id: string;
  picked: Hemisphere;
  /** The spot's latitude, and Atlas's pin's (null where it didn't pin one), in degrees. */
  lat: number;
  atlasLat: number | null;
}

/** One day's run: the photos called so far, in the order dealt. */
export interface HemiDay {
  calls: readonly HemiDayCall[];
  /**
   * How many photos the day dealt, so a page without the deck (Today) can tell a run that called
   * every one from one still going. Absent on days kept before it was written.
   */
  dealt?: number;
}

/** The day's seed, apart from the Daily Five's and the other daily games'. */
export function hemiDaySeed(day: string): number {
  return hashSeed(`whereabout:hemisphere:${day}`);
}

/** The day's photos: the same for everyone on `day` with the same latitudes to deal from. */
export function dailyHemiOrder(map: HemisphereMap, day: string): string[] {
  return dealHemisphere(map, hemiDaySeed(day));
}

/** Every kept call of a day, judged again from its own latitudes. */
export function hemiDayResults(calls: readonly HemiDayCall[]): HemisphereResult[] {
  return calls.map((c) => judgeHemisphere(c.id, c.picked, { lat: c.lat, atlasLat: c.atlasLat }));
}

/** The call a photo's entry makes of `picked`. */
export function hemiCall(id: string, picked: Hemisphere, entry: HemisphereEntry): HemiDayCall {
  return { id, picked, lat: entry.lat, atlasLat: entry.atlasLat };
}

/**
 * The kept calls a day resumes from: all of them while they are the day's photos in `order`, in
 * order, each kept latitude is the one `map` has for its photo, and no call but the last is a
 * miss (a run ends at its first); else none.
 */
export function hemiResume(
  order: readonly string[],
  kept: readonly HemiDayCall[] | undefined,
  map: HemisphereMap,
): HemiDayCall[] {
  if (!kept || kept.length > order.length) return [];
  const fits = kept.every((c, i) => {
    const entry = Object.hasOwn(map, c.id) ? map[c.id] : undefined;
    return order[i] === c.id && entry?.lat === c.lat && entry.atlasLat === c.atlasLat;
  });
  if (!fits) return [];
  const results = hemiDayResults(kept);
  return results.slice(0, -1).every((r) => r.correct) ? [...kept] : [];
}

/** How a day's run ended: at a miss, by calling every photo dealt, or not yet (null). */
export function hemiDayEnded(
  calls: readonly HemiDayCall[],
  order: readonly string[],
): "miss" | "cleared" | null {
  const last = hemiDayResults(calls).at(-1);
  if (last && !last.correct) return "miss";
  return order.length > 0 && calls.length >= order.length ? "cleared" : null;
}

const isSide = (v: unknown): v is Hemisphere => HEMISPHERES.includes(v as Hemisphere);

const latitude = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 90;

/**
 * How a kept day's run stands, from the kept day alone: its tally and how it ended. A run ends at
 * its first miss, so any calls kept after one are not counted.
 */
export function hemiDayRun(day: HemiDay): DailyRun {
  const judged = hemiDayResults(day.calls);
  const miss = judged.findIndex((r) => !r.correct);
  const results = miss === -1 ? judged : judged.slice(0, miss + 1);
  const { streak, atlasRight, atlasPlayed } = hemisphereTotals(results);
  const ended =
    miss !== -1
      ? "miss"
      : day.dealt !== undefined && day.calls.length >= day.dealt
        ? "cleared"
        : null;
  return { streak, atlasRight, atlasPlayed, ended };
}

function parseCall(value: unknown): HemiDayCall | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, picked, lat, atlasLat } = value as Record<string, unknown>;
  if (typeof id !== "string" || id === "" || !isSide(picked) || !latitude(lat)) return null;
  if (atlasLat !== null && !latitude(atlasLat)) return null;
  return { id, picked, lat, atlasLat };
}

/** A stored day read back only in the shape `rememberHemiDay` writes, else null. */
export function parseHemiDay(value: unknown): HemiDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { calls: raw, dealt } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > MAX_CALLS) return null;
  if (
    dealt !== undefined &&
    !(typeof dealt === "number" && Number.isInteger(dealt) && dealt >= raw.length && dealt > 0)
  )
    return null;
  const calls = raw.map(parseCall);
  if (!calls.every((c) => c !== null)) return null;
  // Never a photo twice in one day's run.
  if (new Set(calls.map((c) => c!.id)).size !== calls.length) return null;
  const day: HemiDay = { calls: calls as HemiDayCall[] };
  if (dealt !== undefined) day.dealt = dealt as number;
  return day;
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadHemiDays(): Record<string, HemiDay> {
  return loadKeptDays(HEMI_DAILY_KEY, parseHemiDay);
}

/** The run kept for `day`, or null when it hasn't been started in this browser. */
export function loadHemiDay(day: string): HemiDay | null {
  return loadHemiDays()[day] ?? null;
}

/**
 * Keep `calls` as the run for `day`, written in the shape `parseHemiDay` reads, with how many
 * photos the day dealt when that is known.
 */
export function rememberHemiDay(day: string, calls: readonly HemiDayCall[], dealt?: number): void {
  const entry: HemiDay = {
    calls: calls.map(({ id, picked, lat, atlasLat }) => ({ id, picked, lat, atlasLat })),
  };
  if (dealt !== undefined) entry.dealt = dealt;
  rememberKeptDay(HEMI_DAILY_KEY, day, entry, parseHemiDay);
}

/**
 * The share line: the day, the run as one green square a right call (and a red one for the miss,
 * or a flag when every photo was called), and Atlas's tally on the same photos. Counts only, so
 * it names no place, side or latitude.
 */
export function hemiDailyShare(
  day: string,
  results: readonly HemisphereResult[],
  ended: "miss" | "cleared" | null,
  href: string,
): string {
  const { streak, atlasRight, atlasPlayed } = hemisphereTotals(results);
  const photos = `${streak} photo${streak === 1 ? "" : "s"} in a row`;
  const lines = [
    `Whereabout · North or south? · ${day}`,
    `🌐 ${photos}${ended === "cleared" ? ", every photo" : ""}`,
    runSquares({ streak, atlasRight, atlasPlayed, ended }),
  ];
  if (atlasPlayed > 0) lines.push(`Atlas: ${atlasRight} of ${atlasPlayed}`);
  lines.push(dailyRunUrl(href));
  return lines.join("\n");
}
