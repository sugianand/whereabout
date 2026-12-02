/**
 * When to overrule, for Your map: over every Second opinion photo, how often moving Atlas's pin
 * helped, split by how sure Atlas was of its country and by the continent the photo was taken on,
 * beside what keeping every one of its pins would have scored.
 *
 * Every photo is counted once, as it is answered (`recordSecondOverrule`): free games, friends'
 * challenges and today's game alike, so a reload adds nothing (a photo is never answered twice).
 * Only counts and sums are kept, never a photo or a pin. A group keeps how many photos, the pins
 * you moved and how many of those landed nearer or further than Atlas's (by `LEVEL_KM`, as in the
 * game), Atlas's points over every photo, which is what keeping every pin scores, and both sides'
 * points over the moved photos alone. Your points follow from those: a kept pin scores exactly
 * what Atlas's does, so only the moved photos can differ.
 *
 * Sureness uses the bands of Your map's trust (`SURENESS` in `trustRead.ts`), read from the
 * country Atlas picked (`atlasPick`), so the two sections speak of Atlas's sureness the same way.
 */

import { CONTINENTS, continentOf, type Continent } from "@/lib/continents";
import { formatPoints } from "@/lib/geo";

import { SECOND_PHOTO_POINTS, helped, hurt, type SecondRound } from "./secondOpinion";
import { SURENESS, bandOf } from "./trustRead";

export const OVERRULE_KEY = "whereabout:second-opinion-overrule";

/** One group's photos. */
export interface OverruleTally {
  photos: number;
  /** Pins you moved, and of those the ones that landed nearer or further than Atlas's. */
  moved: number;
  helped: number;
  hurt: number;
  /** Atlas's points over every photo: what keeping every pin would have scored. */
  keepPoints: number;
  /** Over the moved photos only: your points, and Atlas's on the same photos. */
  movedPoints: number;
  movedAtlasPoints: number;
}

export interface OverruleRead {
  /** One tally per band, in `SURENESS` order. */
  bands: OverruleTally[];
  continents: Partial<Record<Continent, OverruleTally>>;
}

export const EMPTY_TALLY: OverruleTally = {
  photos: 0,
  moved: 0,
  helped: 0,
  hurt: 0,
  keepPoints: 0,
  movedPoints: 0,
  movedAtlasPoints: 0,
};

export function emptyOverrule(): OverruleRead {
  return { bands: SURENESS.map(() => EMPTY_TALLY), continents: {} };
}

const FIELDS = Object.keys(EMPTY_TALLY) as (keyof OverruleTally)[];

function parseTally(value: unknown): OverruleTally | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (!FIELDS.every((f) => Number.isInteger(v[f]) && (v[f] as number) >= 0)) return null;
  const t = Object.fromEntries(FIELDS.map((f) => [f, v[f]])) as unknown as OverruleTally;
  // Only a moved pin can land nearer or further, and no photo scores more than a perfect pin.
  if (t.moved > t.photos || t.helped + t.hurt > t.moved) return null;
  if (t.keepPoints > t.photos * SECOND_PHOTO_POINTS) return null;
  if (t.movedPoints > t.moved * SECOND_PHOTO_POINTS) return null;
  if (t.movedAtlasPoints > t.moved * SECOND_PHOTO_POINTS || t.movedAtlasPoints > t.keepPoints) {
    return null;
  }
  return t;
}

/** A stored read back only in the shape `recordSecondOverrule` writes; anything else is empty. */
export function parseOverrule(value: unknown): OverruleRead {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return emptyOverrule();
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.bands) || v.bands.length !== SURENESS.length) return emptyOverrule();
  const bands = v.bands.map(parseTally);
  if (bands.some((b) => b === null)) return emptyOverrule();
  const continents: OverruleRead["continents"] = {};
  const stored = typeof v.continents === "object" && v.continents !== null ? v.continents : {};
  for (const c of CONTINENTS) {
    const tally = parseTally((stored as Record<string, unknown>)[c]);
    if (tally && tally.photos > 0) continents[c] = tally;
  }
  const read = { bands: bands as OverruleTally[], continents };
  // Every photo is in a band; the continents hold at most those (an unknown country is in none).
  if (overruleTotal(read).photos < sum(Object.values(continents)).photos) return emptyOverrule();
  return read;
}

function add(t: OverruleTally, r: SecondRound): OverruleTally {
  return {
    photos: t.photos + 1,
    moved: t.moved + (r.kept ? 0 : 1),
    helped: t.helped + (helped(r) ? 1 : 0),
    hurt: t.hurt + (hurt(r) ? 1 : 0),
    keepPoints: t.keepPoints + r.atlasScore,
    movedPoints: t.movedPoints + (r.kept ? 0 : r.score),
    movedAtlasPoints: t.movedAtlasPoints + (r.kept ? 0 : r.atlasScore),
  };
}

/**
 * `read` with one answered photo added: to the band of `sureness` (the probability Atlas gave the
 * country it picked) and to the continent of `country`, when that is known.
 */
export function addOverrule(
  read: OverruleRead,
  round: SecondRound,
  country: string,
  sureness: number,
): OverruleRead {
  const band = bandOf(sureness);
  const continent = continentOf(country);
  return {
    bands: read.bands.map((t, i) => (i === band ? add(t, round) : t)),
    continents: continent
      ? { ...read.continents, [continent]: add(read.continents[continent] ?? EMPTY_TALLY, round) }
      : read.continents,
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
export function loadOverrule(): OverruleRead {
  try {
    const raw = storage()?.getItem(OVERRULE_KEY);
    return raw ? parseOverrule(JSON.parse(raw)) : emptyOverrule();
  } catch {
    return emptyOverrule();
  }
}

/** Count one answered photo. Best effort: storage that refuses it changes nothing. */
export function recordSecondOverrule(round: SecondRound, country: string, sureness: number): void {
  try {
    const next = addOverrule(loadOverrule(), round, country, sureness);
    storage()?.setItem(OVERRULE_KEY, JSON.stringify(next));
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

function sum(tallies: readonly OverruleTally[]): OverruleTally {
  return tallies.reduce(
    (s, t) => Object.fromEntries(FIELDS.map((f) => [f, s[f] + t[f]])) as unknown as OverruleTally,
    EMPTY_TALLY,
  );
}

/** Every photo counted: the bands added up. */
export function overruleTotal(read: OverruleRead): OverruleTally {
  return sum(read.bands);
}

/** Your points over a group's photos: Atlas's on the kept ones, yours on the moved. */
export function yourPoints(t: OverruleTally): number {
  return t.keepPoints - t.movedAtlasPoints + t.movedPoints;
}

/** What moving pins gained (or, below zero, cost) against keeping every one of Atlas's. */
export function overruleGain(t: OverruleTally): number {
  return t.movedPoints - t.movedAtlasPoints;
}

/** The sureness bands played, least sure first, with their tallies. */
export function overruleBands(read: OverruleRead) {
  return SURENESS.flatMap((band, i) => {
    const tally = read.bands[i]!;
    return tally.photos > 0 ? [{ band, tally }] : [];
  });
}

/** The continents played, in the game's continent order, with their tallies. */
export function overruleContinents(read: OverruleRead) {
  return CONTINENTS.flatMap((continent) => {
    const tally = read.continents[continent];
    return tally ? [{ continent, tally }] : [];
  });
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/**
 * The headline: "Over 12 photos you moved Atlas's pin 7 times and scored 41,200 points; keeping
 * every one of its pins would have scored 38,900."
 */
export function overruleLine(t: OverruleTally): string {
  const over = `Over ${count(t.photos, "photo")}`;
  if (t.moved === 0) {
    return `${over} you kept every one of Atlas's pins: ${formatPoints(t.keepPoints)} points.`;
  }
  return `${over} you moved Atlas's pin ${t.moved === 1 ? "once" : count(t.moved, "time")} and scored ${formatPoints(yourPoints(t))} points; keeping every one of its pins would have scored ${formatPoints(t.keepPoints)}.`;
}

/** What the headline adds up to, or null before any pin was moved. */
export function overruleVerdict(t: OverruleTally): string | null {
  if (t.moved === 0) return null;
  const gain = overruleGain(t);
  if (gain > 0) return `Overruling Atlas has paid: ${formatPoints(gain)} points up on keeping.`;
  if (gain < 0)
    return `Overruling Atlas has cost you ${formatPoints(-gain)} points against keeping.`;
  return "Overruling Atlas has come out level with keeping.";
}

/**
 * One group in words: "Moved 3 of 5: 2 nearer, 1 further, +1,240 points on keeping." or
 * "Kept all 4."
 */
export function overruleGroupLine(t: OverruleTally): string {
  if (t.moved === 0) return t.photos === 1 ? "Kept it." : `Kept all ${t.photos}.`;
  const gain = overruleGain(t);
  const level = t.moved - t.helped - t.hurt;
  const parts = [`${t.helped} nearer`, `${t.hurt} further`];
  if (level > 0) parts.push(`${level} level`);
  const sign = gain > 0 ? "+" : gain < 0 ? "−" : "±";
  return `Moved ${t.moved} of ${t.photos}: ${parts.join(", ")}, ${sign}${formatPoints(Math.abs(gain))} points on keeping.`;
}

/** Whether moving pins paid in a group: true, false, or null when none was moved or it's level. */
export function overrulePaid(t: OverruleTally): boolean | null {
  const gain = overruleGain(t);
  return t.moved === 0 || gain === 0 ? null : gain > 0;
}
