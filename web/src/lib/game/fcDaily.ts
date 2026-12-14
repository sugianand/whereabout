/**
 * Today's Four corners: one run a day that everyone plays on the same photos in the same order,
 * dealt from the UTC date by the free runs' own fair four-sided die (`dealFourCorners` in
 * ./fourCorners.ts), so each photo's quarter is still a fair roll and always calling north-east is
 * still a guess. Today's East or west? (./ewDaily.ts) on one axis instead of two.
 *
 * One try a day: each call is kept the moment it is made (./dailyRuns.ts), so a reload picks up
 * at the next photo and a run that has ended shows the day's result instead of dealing it again.
 * A call is kept as the photo, the quarter picked and the places it was judged on (the spot's and
 * Atlas's pin's); whether you and Atlas were right is judged again from those
 * (`judgeFourCorners`), never read from storage, so a stored day can't claim a streak its calls
 * didn't earn. The page resumes a kept day only while its photos are the day's, in order, every
 * kept place is the page's own and only the last call can be a miss (`fcResume`); anything else
 * starts the day afresh. It never touches the free runs' best, and the share line is counts and
 * squares only, so it names no place or quarter.
 */

import { hashSeed } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay, runSquares, type DailyRun } from "./dailyRuns";
import {
  CORNERS,
  dealFourCorners,
  fourCornersTotals,
  judgeFourCorners,
  type Corner,
  type FourCornersEntry,
  type FourCornersMap,
  type FourCornersResult,
  type LatLng,
} from "./fourCorners";

export const FC_DAILY_KEY = "whereabout:four-corners-daily";

/** More calls than any deal could hold: a stored day longer than this is not one we wrote. */
const MAX_CALLS = 2000;

/** One photo as it was called: enough to judge it again. */
export interface FcDayCall {
  id: string;
  picked: Corner;
  /** The spot, in degrees. */
  lat: number;
  lng: number;
  /** Atlas's pin, or null where it didn't pin one. */
  atlas: LatLng | null;
}

/** One day's run: the photos called so far, in the order dealt. */
export interface FcDay {
  calls: readonly FcDayCall[];
  /** How many photos the day dealt, so a page without the deck can tell a cleared run. */
  dealt?: number;
}

/** The day's seed, apart from the Daily Five's and the other daily games'. */
export function fcDaySeed(day: string): number {
  return hashSeed(`whereabout:four-corners:${day}`);
}

/** The day's photos: the same for everyone on `day` with the same places to deal from. */
export function dailyFcOrder(map: FourCornersMap, day: string): string[] {
  return dealFourCorners(map, fcDaySeed(day));
}

const entryOf = (c: FcDayCall): FourCornersEntry => ({ lat: c.lat, lng: c.lng, atlas: c.atlas });

/** Every kept call of a day, judged again from its own places. */
export function fcDayResults(calls: readonly FcDayCall[]): FourCornersResult[] {
  return calls.map((c) => judgeFourCorners(c.id, c.picked, entryOf(c)));
}

/** The call a photo's entry makes of `picked`. */
export function fcCall(id: string, picked: Corner, entry: FourCornersEntry): FcDayCall {
  return {
    id,
    picked,
    lat: entry.lat,
    lng: entry.lng,
    atlas: entry.atlas === null ? null : { lat: entry.atlas.lat, lng: entry.atlas.lng },
  };
}

const samePin = (a: LatLng | null, b: LatLng | null) =>
  a === null || b === null ? a === b : a.lat === b.lat && a.lng === b.lng;

/**
 * The kept calls a day resumes from: all of them while they are the day's photos in `order`, in
 * order, each kept place is the one `map` has for its photo, and no call but the last is a miss
 * (a run ends at its first); else none.
 */
export function fcResume(
  order: readonly string[],
  kept: readonly FcDayCall[] | undefined,
  map: FourCornersMap,
): FcDayCall[] {
  if (!kept || kept.length > order.length) return [];
  const fits = kept.every((c, i) => {
    const entry = Object.hasOwn(map, c.id) ? map[c.id] : undefined;
    return (
      order[i] === c.id &&
      entry !== undefined &&
      entry.lat === c.lat &&
      entry.lng === c.lng &&
      samePin(entry.atlas, c.atlas)
    );
  });
  if (!fits) return [];
  return fcDayResults(kept)
    .slice(0, -1)
    .every((r) => r.correct)
    ? [...kept]
    : [];
}

/**
 * A kept day's calls as its run counts them, judged again from the places kept: up to and with
 * its first miss, never a call kept after one.
 */
export function fcDayCounted(day: FcDay): FourCornersResult[] {
  const judged = fcDayResults(day.calls);
  const miss = judged.findIndex((r) => !r.correct);
  return miss === -1 ? judged : judged.slice(0, miss + 1);
}

/** How a day's run ended: at a miss, by calling every photo dealt, or not yet (null). */
export function fcDayEnded(
  calls: readonly FcDayCall[],
  order: readonly string[],
): "miss" | "cleared" | null {
  const last = fcDayResults(calls).at(-1);
  if (last && !last.correct) return "miss";
  return order.length > 0 && calls.length >= order.length ? "cleared" : null;
}

/**
 * How a kept day's run stands, from the kept day alone: its tally and how it ended. A run ends at
 * its first miss, so any calls kept after one are not counted.
 */
export function fcDayRun(day: FcDay): DailyRun {
  const results = fcDayCounted(day);
  const { streak, atlasRight, atlasPlayed } = fourCornersTotals(results);
  const ended =
    results.length > 0 && !results.at(-1)!.correct
      ? "miss"
      : day.dealt !== undefined && day.calls.length >= day.dealt
        ? "cleared"
        : null;
  return { streak, atlasRight, atlasPlayed, ended };
}

const isCorner = (v: unknown): v is Corner => CORNERS.includes(v as Corner);

const degrees = (v: unknown, lim: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= lim;

function parsePin(value: unknown): LatLng | null | undefined {
  if (value === null) return null;
  if (typeof value !== "object") return undefined;
  const { lat, lng } = value as Record<string, unknown>;
  return degrees(lat, 90) && degrees(lng, 180) ? { lat, lng } : undefined;
}

function parseCall(value: unknown): FcDayCall | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, picked, lat, lng, atlas } = value as Record<string, unknown>;
  if (typeof id !== "string" || id === "" || !isCorner(picked)) return null;
  if (!degrees(lat, 90) || !degrees(lng, 180)) return null;
  const pin = parsePin(atlas);
  if (pin === undefined) return null;
  return { id, picked, lat, lng, atlas: pin };
}

/** A stored day read back only in the shape `rememberFcDay` writes, else null. */
export function parseFcDay(value: unknown): FcDay | null {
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
  const day: FcDay = { calls: calls as FcDayCall[] };
  if (dealt !== undefined) day.dealt = dealt as number;
  return day;
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadFcDays(): Record<string, FcDay> {
  return loadKeptDays(FC_DAILY_KEY, parseFcDay);
}

/** The run kept for `day`, or null when it hasn't been started in this browser. */
export function loadFcDay(day: string): FcDay | null {
  return loadFcDays()[day] ?? null;
}

/**
 * Keep `calls` as the run for `day`, written in the shape `parseFcDay` reads, with how many
 * photos the day dealt when that is known.
 */
export function rememberFcDay(day: string, calls: readonly FcDayCall[], dealt?: number): void {
  const entry: FcDay = { calls: calls.map((c) => fcCall(c.id, c.picked, entryOf(c))) };
  if (dealt !== undefined) entry.dealt = dealt;
  rememberKeptDay(FC_DAILY_KEY, day, entry, parseFcDay);
}

/**
 * The share line: the day, the run as one green square a right call (and a red one for the miss,
 * or a flag when every photo was called), and Atlas's tally on the same photos. Counts only, so
 * it names no place or quarter.
 */
export function fcDailyShare(
  day: string,
  results: readonly FourCornersResult[],
  ended: "miss" | "cleared" | null,
  href: string,
): string {
  const { streak, atlasRight, atlasPlayed } = fourCornersTotals(results);
  const photos = `${streak} photo${streak === 1 ? "" : "s"} in a row`;
  const lines = [
    `Whereabout · Four corners · ${day}`,
    `🧭 ${photos}${ended === "cleared" ? ", every photo" : ""}`,
    runSquares({ streak, atlasRight, atlasPlayed, ended }),
  ];
  if (atlasPlayed > 0) lines.push(`Atlas: ${atlasRight} of ${atlasPlayed}`);
  lines.push(dailyRunUrl(href));
  return lines.join("\n");
}
