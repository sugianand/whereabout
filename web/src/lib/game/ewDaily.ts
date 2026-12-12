/**
 * Today's East or west?: one run a day that everyone plays on the same photos in the same
 * order, dealt from the UTC date by the free runs' own fair-coin deal (`dealEastWest` in
 * ./eastWest.ts), so each photo's side is still a coin flip and always calling east is still a
 * guess. Today's North or south? (./hemiDaily.ts) along the other axis.
 *
 * One try a day: each call is kept the moment it is made (./dailyRuns.ts), so a reload picks up
 * at the next photo and a run that has ended shows the day's result instead of dealing it again.
 * A call is kept as the photo, the side picked and the two longitudes it was judged on (the
 * spot's and Atlas's pin's); whether you and Atlas were right is judged again from those
 * (`judgeEastWest`), never read from storage, so a stored day can't claim a streak its calls
 * didn't earn. The page resumes a kept day only while its photos are the day's, in order, every
 * kept longitude is the page's own and only the last call can be a miss (`ewResume`); anything
 * else starts the day afresh. It never touches the free runs' best, and the share line is counts
 * and squares only, so it names no place, side or longitude.
 */

import { hashSeed } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay, runSquares, type DailyRun } from "./dailyRuns";
import {
  MERIDIAN_SIDES,
  dealEastWest,
  eastWestTotals,
  judgeEastWest,
  type MeridianSide,
  type EastWestEntry,
  type EastWestMap,
  type EastWestResult,
} from "./eastWest";

export const EW_DAILY_KEY = "whereabout:east-west-daily";

/** More calls than any deal could hold: a stored day longer than this is not one we wrote. */
const MAX_CALLS = 2000;

/** One photo as it was called: enough to judge it again. */
export interface EwDayCall {
  id: string;
  picked: MeridianSide;
  /** The spot's longitude, and Atlas's pin's (null where it didn't pin one), in degrees. */
  lng: number;
  atlasLng: number | null;
}

/** One day's run: the photos called so far, in the order dealt. */
export interface EwDay {
  calls: readonly EwDayCall[];
  /**
   * How many photos the day dealt, so a page without the deck (Today) can tell a run that called
   * every one from one still going. Absent on days kept before it was written.
   */
  dealt?: number;
}

/** The day's seed, apart from the Daily Five's and the other daily games'. */
export function ewDaySeed(day: string): number {
  return hashSeed(`whereabout:east-west:${day}`);
}

/** The day's photos: the same for everyone on `day` with the same longitudes to deal from. */
export function dailyEwOrder(map: EastWestMap, day: string): string[] {
  return dealEastWest(map, ewDaySeed(day));
}

/** Every kept call of a day, judged again from its own longitudes. */
export function ewDayResults(calls: readonly EwDayCall[]): EastWestResult[] {
  return calls.map((c) => judgeEastWest(c.id, c.picked, { lng: c.lng, atlasLng: c.atlasLng }));
}

/** The call a photo's entry makes of `picked`. */
export function ewCall(id: string, picked: MeridianSide, entry: EastWestEntry): EwDayCall {
  return { id, picked, lng: entry.lng, atlasLng: entry.atlasLng };
}

/**
 * The kept calls a day resumes from: all of them while they are the day's photos in `order`, in
 * order, each kept longitude is the one `map` has for its photo, and no call but the last is a
 * miss (a run ends at its first); else none.
 */
export function ewResume(
  order: readonly string[],
  kept: readonly EwDayCall[] | undefined,
  map: EastWestMap,
): EwDayCall[] {
  if (!kept || kept.length > order.length) return [];
  const fits = kept.every((c, i) => {
    const entry = Object.hasOwn(map, c.id) ? map[c.id] : undefined;
    return order[i] === c.id && entry?.lng === c.lng && entry.atlasLng === c.atlasLng;
  });
  if (!fits) return [];
  const results = ewDayResults(kept);
  return results.slice(0, -1).every((r) => r.correct) ? [...kept] : [];
}

/** How a day's run ended: at a miss, by calling every photo dealt, or not yet (null). */
export function ewDayEnded(
  calls: readonly EwDayCall[],
  order: readonly string[],
): "miss" | "cleared" | null {
  const last = ewDayResults(calls).at(-1);
  if (last && !last.correct) return "miss";
  return order.length > 0 && calls.length >= order.length ? "cleared" : null;
}

const isSide = (v: unknown): v is MeridianSide => MERIDIAN_SIDES.includes(v as MeridianSide);

const longitude = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 180;

/**
 * How a kept day's run stands, from the kept day alone: its tally and how it ended. A run ends at
 * its first miss, so any calls kept after one are not counted.
 */
export function ewDayRun(day: EwDay): DailyRun {
  const judged = ewDayResults(day.calls);
  const miss = judged.findIndex((r) => !r.correct);
  const results = miss === -1 ? judged : judged.slice(0, miss + 1);
  const { streak, atlasRight, atlasPlayed } = eastWestTotals(results);
  const ended =
    miss !== -1
      ? "miss"
      : day.dealt !== undefined && day.calls.length >= day.dealt
        ? "cleared"
        : null;
  return { streak, atlasRight, atlasPlayed, ended };
}

function parseCall(value: unknown): EwDayCall | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, picked, lng, atlasLng } = value as Record<string, unknown>;
  if (typeof id !== "string" || id === "" || !isSide(picked) || !longitude(lng)) return null;
  if (atlasLng !== null && !longitude(atlasLng)) return null;
  return { id, picked, lng, atlasLng };
}

/** A stored day read back only in the shape `rememberEwDay` writes, else null. */
export function parseEwDay(value: unknown): EwDay | null {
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
  const day: EwDay = { calls: calls as EwDayCall[] };
  if (dealt !== undefined) day.dealt = dealt as number;
  return day;
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadEwDays(): Record<string, EwDay> {
  return loadKeptDays(EW_DAILY_KEY, parseEwDay);
}

/** The run kept for `day`, or null when it hasn't been started in this browser. */
export function loadEwDay(day: string): EwDay | null {
  return loadEwDays()[day] ?? null;
}

/**
 * Keep `calls` as the run for `day`, written in the shape `parseEwDay` reads, with how many
 * photos the day dealt when that is known.
 */
export function rememberEwDay(day: string, calls: readonly EwDayCall[], dealt?: number): void {
  const entry: EwDay = {
    calls: calls.map(({ id, picked, lng, atlasLng }) => ({ id, picked, lng, atlasLng })),
  };
  if (dealt !== undefined) entry.dealt = dealt;
  rememberKeptDay(EW_DAILY_KEY, day, entry, parseEwDay);
}

/**
 * The share line: the day, the run as one green square a right call (and a red one for the miss,
 * or a flag when every photo was called), and Atlas's tally on the same photos. Counts only, so
 * it names no place, side or longitude.
 */
export function ewDailyShare(
  day: string,
  results: readonly EastWestResult[],
  ended: "miss" | "cleared" | null,
  href: string,
): string {
  const { streak, atlasRight, atlasPlayed } = eastWestTotals(results);
  const photos = `${streak} photo${streak === 1 ? "" : "s"} in a row`;
  const lines = [
    `Whereabout · East or west? · ${day}`,
    `🧭 ${photos}${ended === "cleared" ? ", every photo" : ""}`,
    runSquares({ streak, atlasRight, atlasPlayed, ended }),
  ];
  if (atlasPlayed > 0) lines.push(`Atlas: ${atlasRight} of ${atlasPlayed}`);
  lines.push(dailyRunUrl(href));
  return lines.join("\n");
}
