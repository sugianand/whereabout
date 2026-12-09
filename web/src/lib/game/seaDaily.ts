/**
 * Today's How far to the sea?: six photos a day that everyone calls in the same order, dealt from
 * the UTC date by the free game's own even deal (`dealSea` in ./toTheSea.ts), so each photo's band
 * is still drawn by a fair die and always calling the coast is still a guess.
 *
 * One try a day: each call is kept the moment it is made (./dailyRuns.ts), so a reload picks up at
 * the next photo and a day with all six called shows its result instead of dealing it again. A
 * call is kept as the photo, the band picked and the two distances it was judged on (the spot's
 * and Atlas's pin's); whether you and Atlas were right is judged again from those (`judgeSea`),
 * never read from storage, so a stored day can't claim a score its calls didn't earn. The game
 * page resumes a kept day only while its photos are the day's, in order, and every kept distance
 * is the page's own (`seaResume`); anything else starts the day afresh. It never touches the free
 * game's best, and the share line is a score and squares only, so it names no place or distance.
 */

import { hashSeed } from "./daily";
import { dailyRunUrl, loadKeptDays, rememberKeptDay } from "./dailyRuns";
import {
  SEA_BANDS,
  SEA_PHOTOS,
  bandsOff,
  dealSea,
  judgeSea,
  seaTotals,
  type SeaBand,
  type SeaEntry,
  type SeaMap,
  type SeaResult,
} from "./toTheSea";

export const SEA_DAILY_KEY = "whereabout:to-the-sea-daily";

/** One photo as it was called: enough to judge it again. */
export interface SeaDayCall {
  id: string;
  picked: SeaBand;
  /** How far the spot is from the sea, and Atlas's pin (null where it didn't pin one), in km. */
  km: number;
  atlasKm: number | null;
}

/** One day's game: the photos called so far, in the order dealt. */
export interface SeaDay {
  calls: readonly SeaDayCall[];
}

/** The day's seed, apart from the Daily Five's and the other daily games'. */
export function seaDaySeed(day: string): number {
  return hashSeed(`whereabout:to-the-sea:${day}`);
}

/** The day's photos: the same for everyone on `day` with the same distances to deal from. */
export function dailySeaOrder(sea: SeaMap, day: string): string[] {
  return dealSea(sea, seaDaySeed(day));
}

/** A kept call judged again from its own distances. */
export function judgeSeaCall(c: SeaDayCall): SeaResult {
  return judgeSea(c.id, c.picked, { km: c.km, atlasKm: c.atlasKm });
}

/** Every kept call of a day, judged again. */
export function seaDayResults(calls: readonly SeaDayCall[]): SeaResult[] {
  return calls.map(judgeSeaCall);
}

/** The call a photo's entry makes of `picked`. */
export function seaCall(id: string, picked: SeaBand, entry: SeaEntry): SeaDayCall {
  return { id, picked, km: entry.km, atlasKm: entry.atlasKm };
}

/**
 * The kept calls a day resumes from: all of them while they are the day's photos in `order`, in
 * order, and each kept distance is the one `sea` has for its photo; else none.
 */
export function seaResume(
  order: readonly string[],
  kept: readonly SeaDayCall[] | undefined,
  sea: SeaMap,
): SeaDayCall[] {
  if (!kept || kept.length > order.length) return [];
  const fits = kept.every((c, i) => {
    const entry = Object.hasOwn(sea, c.id) ? sea[c.id] : undefined;
    return order[i] === c.id && entry?.km === c.km && entry.atlasKm === c.atlasKm;
  });
  return fits ? [...kept] : [];
}

/** Whether every photo of the day has been called. */
export function seaDayDone(entry: SeaDay | null): boolean {
  return entry !== null && entry.calls.length >= SEA_PHOTOS;
}

const isBand = (v: unknown): v is SeaBand => SEA_BANDS.includes(v as SeaBand);

const distance = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

function parseCall(value: unknown): SeaDayCall | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, picked, km, atlasKm } = value as Record<string, unknown>;
  if (typeof id !== "string" || id === "" || !isBand(picked) || !distance(km)) return null;
  if (atlasKm !== null && !distance(atlasKm)) return null;
  return { id, picked, km, atlasKm };
}

/** A stored day read back only in the shape `rememberSeaDay` writes, else null. */
export function parseSeaDay(value: unknown): SeaDay | null {
  if (typeof value !== "object" || value === null) return null;
  const { calls: raw } = value as Record<string, unknown>;
  if (!Array.isArray(raw) || raw.length > SEA_PHOTOS) return null;
  const calls = raw.map(parseCall);
  if (!calls.every((c) => c !== null)) return null;
  // Never a photo twice in one day's game.
  if (new Set(calls.map((c) => c!.id)).size !== calls.length) return null;
  return { calls: calls as SeaDayCall[] };
}

/** Every day kept in this browser, by day; anything malformed is skipped. */
export function loadSeaDays(): Record<string, SeaDay> {
  return loadKeptDays(SEA_DAILY_KEY, parseSeaDay);
}

/** The game kept for `day`, or null when it hasn't been started in this browser. */
export function loadSeaDay(day: string): SeaDay | null {
  return loadSeaDays()[day] ?? null;
}

/** Keep `calls` as the game for `day`, written in the shape `parseSeaDay` reads. */
export function rememberSeaDay(day: string, calls: readonly SeaDayCall[]): void {
  const entry: SeaDay = {
    calls: calls.map(({ id, picked, km, atlasKm }) => ({ id, picked, km, atlasKm })),
  };
  rememberKeptDay(SEA_DAILY_KEY, day, entry, parseSeaDay);
}

/** A photo's square for one call: 🟩 right, 🟨 a band off, 🟥 further off, ⬜ no call (no pin). */
export function seaSquare(call: SeaBand | null, truth: SeaBand): string {
  if (call === null) return "⬜";
  const off = bandsOff(call, truth);
  return off === 0 ? "🟩" : off === 1 ? "🟨" : "🟥";
}

/**
 * The share line: the day, your right calls, a square a photo for you and a row for Atlas's pins
 * under it, and Atlas's tally on the photos it pinned. Counts and squares only, so it names no
 * place, band or distance.
 */
export function seaDailyShare(day: string, results: readonly SeaResult[], href: string): string {
  const { right, atlasRight, atlasPlayed } = seaTotals(results);
  const lines = [
    `Whereabout · How far to the sea? · ${day}`,
    `🌊 ${right} of ${results.length}`,
    results.map((r) => seaSquare(r.picked, r.truth)).join(""),
  ];
  if (atlasPlayed > 0) {
    lines.push(results.map((r) => seaSquare(r.atlas, r.truth)).join(""));
    const out = results.length - atlasPlayed;
    lines.push(`Atlas: ${atlasRight} of ${atlasPlayed}${out > 0 ? ` (no pin on ${out})` : ""}`);
  }
  lines.push(dailyRunUrl(href));
  return lines.join("\n");
}
