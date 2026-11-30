/**
 * How you read Atlas, for Your map: over every Think like Atlas photo, how far your pins landed
 * from Atlas's beside how far Atlas's landed from the truth, by the continent each photo was
 * taken on.
 *
 * Every guess is counted once, as it is made (`recordThinkRead`): free games, friends' challenges
 * and today's game alike, so a reload adds nothing (a guess is never made twice). Only counts and
 * sums are kept, never a photo or a pin: a continent keeps how many photos, the kilometres your
 * pins were from Atlas's and Atlas's from the truth, summed, and how many photos your pin was the
 * nearer of the two. Averages follow from those.
 *
 * The gap between the two averages is the game's whole question: when your pins land nearer
 * Atlas's guesses than the real places are, you are reading where the model goes wrong, not only
 * where the photos were.
 */

import { CONTINENTS, continentOf, type Continent } from "@/lib/continents";
import { formatDistance } from "@/lib/geo";
import type { Units } from "@/lib/units";

import type { ThinkRound } from "./thinkAtlas";

export const THINK_READ_KEY = "whereabout:think-like-atlas-read";

/** One continent's photos: how many, both sums of kilometres and the photos you read nearer. */
export interface ThinkTally {
  photos: number;
  /** Your pins' distance from Atlas's, summed. */
  youKm: number;
  /** Atlas's pin's distance from the truth, summed. */
  missKm: number;
  /** Photos where your pin was nearer Atlas's than the real place was. */
  nearer: number;
}

export type ThinkRead = Partial<Record<Continent, ThinkTally>>;

/** No two places on Earth are more than half its circumference apart. */
const MAX_KM = 20_050;

const EMPTY: ThinkTally = { photos: 0, youKm: 0, missKm: 0, nearer: 0 };

function parseTally(value: unknown): ThinkTally | null {
  if (typeof value !== "object" || value === null) return null;
  const { photos, youKm, missKm, nearer } = value as Record<string, unknown>;
  const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
  const sum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
  if (!count(photos) || photos === 0 || !count(nearer) || nearer > photos) return null;
  if (!sum(youKm) || !sum(missKm) || youKm > photos * MAX_KM || missKm > photos * MAX_KM) {
    return null;
  }
  return { photos, youKm, missKm, nearer };
}

/** A stored read back only in the shape `recordThinkRead` writes; a broken continent is dropped. */
export function parseThinkRead(value: unknown): ThinkRead {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const read: ThinkRead = {};
  for (const c of CONTINENTS) {
    const tally = parseTally((value as Record<string, unknown>)[c]);
    if (tally) read[c] = tally;
  }
  return read;
}

/** `read` with one guess on a photo taken in `country` added; unchanged for an unknown country. */
export function addThinkRead(read: ThinkRead, round: ThinkRound, country: string): ThinkRead {
  const continent = continentOf(country);
  if (!continent) return read;
  const t = read[continent] ?? EMPTY;
  return {
    ...read,
    [continent]: {
      photos: t.photos + 1,
      youKm: t.youKm + round.km,
      missKm: t.missKm + round.missKm,
      nearer: t.nearer + (round.km < round.missKm ? 1 : 0),
    },
  };
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** What this browser has kept; empty when nothing is or it can't be read. */
export function loadThinkRead(): ThinkRead {
  try {
    const raw = storage()?.getItem(THINK_READ_KEY);
    return raw ? parseThinkRead(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

/** Count one guess. Best effort: storage that refuses it changes nothing. */
export function recordThinkRead(round: ThinkRound, country: string): void {
  try {
    const next = addThinkRead(loadThinkRead(), round, country);
    storage()?.setItem(THINK_READ_KEY, JSON.stringify(next));
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/** Every continent's tally added up. */
export function thinkReadTotal(read: ThinkRead): ThinkTally {
  return CONTINENTS.reduce((sum, c) => {
    const t = read[c];
    return t
      ? {
          photos: sum.photos + t.photos,
          youKm: sum.youKm + t.youKm,
          missKm: sum.missKm + t.missKm,
          nearer: sum.nearer + t.nearer,
        }
      : sum;
  }, EMPTY);
}

/** The continents played, in the game's continent order, with their tallies. */
export function thinkReadRows(read: ThinkRead): { continent: Continent; tally: ThinkTally }[] {
  return CONTINENTS.flatMap((continent) => {
    const tally = read[continent];
    return tally ? [{ continent, tally }] : [];
  });
}

/** The average of a tally's pins from Atlas's, and of Atlas's miss, in kilometres. */
export function thinkAverages(t: ThinkTally): { you: number; miss: number } {
  return t.photos === 0
    ? { you: 0, miss: 0 }
    : { you: t.youKm / t.photos, miss: t.missKm / t.photos };
}

const photos = (n: number) => `${n.toLocaleString("en-US")} photo${n === 1 ? "" : "s"}`;

/**
 * The headline: "Over 12 photos your pins landed 640 km from Atlas's on average; Atlas's were
 * 2,100 km from the real places. You read it nearer than the truth on 9."
 */
export function thinkReadLine(t: ThinkTally, units: Units): string {
  const { you, miss } = thinkAverages(t);
  return `Over ${photos(t.photos)} your pins landed ${formatDistance(you, units)} from Atlas's on average; Atlas's were ${formatDistance(miss, units)} from the real places. You read it nearer than the truth on ${t.nearer.toLocaleString("en-US")}.`;
}

/** What the headline adds up to: whether your pins sit nearer Atlas's guesses than the truth. */
export function thinkReadVerdict(t: ThinkTally): string {
  const { you, miss } = thinkAverages(t);
  if (you < miss) return "You read Atlas better than the right answer does.";
  if (you > miss) return "The right answer still sits nearer Atlas's guesses than your pins.";
  return "Your pins and the right answer sit as near Atlas's guesses.";
}
