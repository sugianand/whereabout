/**
 * Your sense of distance, for Your map: over every Next door round, how often you found the photo
 * taken nearest by how far away that neighbour was, beside Atlas, and how often a photo from
 * another continent drew your tap.
 *
 * Every round is kept once, as it is tapped (`keepNextDoorRound`): free games, friends' challenges
 * and today's game alike, so a reload adds nothing (a round is never tapped twice). A round is kept
 * as how far the neighbour was taken from the first photo (whole kilometres), which of the three it
 * was, which of the three came from another continent than the first, your tap and Atlas's (null
 * when it sat out). Never a photo, an id or a place, and the newest rounds stay when the log is
 * full, so the read follows recent play.
 *
 * The bands are the neighbour's own distance: a neighbour under `NEAR_BAND_KM` is a short hop
 * where the photos should look alike, one past `FAR_BAND_KM` is a long way off even as the
 * nearest, where telling it from the decoys is a matter of degree.
 */

import { continentOf } from "@/lib/continents";
import { formatDistance } from "@/lib/geo";
import type { Units } from "@/lib/units";

import { NEXT_DOOR_CHOICES, type NextDoorResult } from "./nextDoor";

export const NEXT_DOOR_ROUNDS_KEY = "whereabout:next-door-rounds";

/** How many rounds are kept; the newest stay when it overflows. */
export const MAX_NEXT_DOOR_LOG = 400;
/** The neighbour's distance bands: under 300 km, 300 to 1,000 km, and further. */
export const NEAR_BAND_KM = 300;
export const FAR_BAND_KM = 1000;

/** One tapped round as Your map keeps it. */
export interface NextDoorRoundLog {
  /** How far the neighbour was taken from the first photo, in whole km. */
  near: number;
  /** Which of the three was the neighbour (0 to 2). */
  answer: number;
  /** For each of the three, whether it came from another continent than the first photo. */
  away: readonly boolean[];
  /** Your tap (0 to 2). */
  pick: number;
  /** Atlas's tap, or null when it sat the round out. */
  atlas: number | null;
}

export type DistanceBand = "near" | "middle" | "far";
export const DISTANCE_BANDS: readonly DistanceBand[] = ["near", "middle", "far"];

export function distanceBand(km: number): DistanceBand {
  return km < NEAR_BAND_KM ? "near" : km < FAR_BAND_KM ? "middle" : "far";
}

const isTap = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) < NEXT_DOOR_CHOICES;

function parseRound(value: unknown): NextDoorRoundLog | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { near, answer, away, pick, atlas } = value as Record<string, unknown>;
  if (!Number.isInteger(near) || (near as number) < 0 || (near as number) > 20_100) return null;
  if (!isTap(answer) || !isTap(pick) || (atlas !== null && !isTap(atlas))) return null;
  if (
    !Array.isArray(away) ||
    away.length !== NEXT_DOOR_CHOICES ||
    !away.every((a) => typeof a === "boolean") ||
    // The neighbour is the answer, so it's never one of the decoys from elsewhere.
    away[answer]
  ) {
    return null;
  }
  return { near: near as number, answer, away: [...away], pick, atlas };
}

/**
 * A judged round as the log keeps it, from the first photo's country and the three photos'
 * countries in order. A photo whose continent isn't known counts as from the same one, so only a
 * decoy known to be from elsewhere is ever called so. Null when the result doesn't fit the round.
 */
export function nextDoorRoundLog(
  anchorCountry: string,
  countries: readonly string[],
  result: NextDoorResult,
): NextDoorRoundLog | null {
  if (countries.length !== result.km.length) return null;
  const home = continentOf(anchorCountry);
  const away = countries.map((c, i) => {
    const there = continentOf(c);
    return i !== result.answer && home !== null && there !== null && there !== home;
  });
  return parseRound({
    near: Math.round(result.km[result.answer]),
    answer: result.answer,
    away,
    pick: result.pick,
    atlas: result.atlas?.index ?? null,
  });
}

/** The log with one more round, newest last. Pure: returns a new array. */
export function noteNextDoorRound(
  log: readonly NextDoorRoundLog[],
  round: NextDoorRoundLog,
  max = MAX_NEXT_DOOR_LOG,
): NextDoorRoundLog[] {
  const next = [...log, round];
  return next.slice(Math.max(0, next.length - max));
}

/** What storage held, keeping the well-formed rounds (the newest, up to the cap). */
export function parseNextDoorRounds(value: unknown): NextDoorRoundLog[] {
  if (!Array.isArray(value)) return [];
  const log = value.map(parseRound).filter((r): r is NextDoorRoundLog => r !== null);
  return log.slice(Math.max(0, log.length - MAX_NEXT_DOOR_LOG));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The rounds kept in this browser, oldest first. */
export function loadNextDoorRounds(): NextDoorRoundLog[] {
  try {
    const raw = storage()?.getItem(NEXT_DOOR_ROUNDS_KEY);
    return raw ? parseNextDoorRounds(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Keep one tapped round. Best effort: a round that can't be read, or storage that refuses it, changes nothing. */
export function keepNextDoorRound(
  anchorCountry: string,
  countries: readonly string[],
  result: NextDoorResult,
): void {
  const entry = nextDoorRoundLog(anchorCountry, countries, result);
  if (!entry) return;
  try {
    storage()?.setItem(
      NEXT_DOOR_ROUNDS_KEY,
      JSON.stringify(noteNextDoorRound(loadNextDoorRounds(), entry)),
    );
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/** Rounds, your finds, the rounds Atlas played, its finds, and your finds on those rounds. */
export interface NextDoorTally {
  rounds: number;
  found: number;
  atlasPlayed: number;
  atlasFound: number;
  foundWhereAtlas: number;
}

const EMPTY: NextDoorTally = {
  rounds: 0,
  found: 0,
  atlasPlayed: 0,
  atlasFound: 0,
  foundWhereAtlas: 0,
};

function add(t: NextDoorTally, r: NextDoorRoundLog): NextDoorTally {
  const found = r.pick === r.answer;
  return {
    rounds: t.rounds + 1,
    found: t.found + (found ? 1 : 0),
    atlasPlayed: t.atlasPlayed + (r.atlas !== null ? 1 : 0),
    atlasFound: t.atlasFound + (r.atlas === r.answer ? 1 : 0),
    foundWhereAtlas: t.foundWhereAtlas + (r.atlas !== null && found ? 1 : 0),
  };
}

/** Every round added up. */
export function nextDoorTotals(log: readonly NextDoorRoundLog[]): NextDoorTally {
  return log.reduce(add, EMPTY);
}

/** Each distance band with its rounds, nearest first; a band with no rounds yet is left out. */
export function nextDoorBands(
  log: readonly NextDoorRoundLog[],
): { band: DistanceBand; tally: NextDoorTally }[] {
  return DISTANCE_BANDS.map((band) => ({
    band,
    tally: nextDoorTotals(log.filter((r) => distanceBand(r.near) === band)),
  })).filter(({ tally }) => tally.rounds > 0);
}

/** How the decoys from another continent fared: the rounds with one, and the taps each drew. */
export interface AwayDecoys {
  rounds: number;
  you: number;
  atlasPlayed: number;
  atlas: number;
}

export function awayDecoys(log: readonly NextDoorRoundLog[]): AwayDecoys {
  const out: AwayDecoys = { rounds: 0, you: 0, atlasPlayed: 0, atlas: 0 };
  for (const r of log) {
    if (!r.away.some(Boolean)) continue;
    out.rounds += 1;
    if (r.away[r.pick]) out.you += 1;
    if (r.atlas !== null) {
      out.atlasPlayed += 1;
      if (r.away[r.atlas]) out.atlas += 1;
    }
  }
  return out;
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const pct = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;

/**
 * A band's name in the player's units: "Under 300 km", "300 to 1,000 km", "Over 1,000 km", or
 * "Under 186 mi", "186 to 621 mi", "Over 621 mi".
 */
export function bandLabel(band: DistanceBand, units: Units = "km"): string {
  const lo = formatDistance(NEAR_BAND_KM, units);
  const hi = formatDistance(FAR_BAND_KM, units);
  if (band === "near") return `Under ${lo}`;
  if (band === "middle") return `${lo.replace(/ \w+$/, "")} to ${hi}`;
  return `Over ${hi}`;
}

/**
 * "Over 16 rounds you found the neighbour 12 times (75%); Atlas found it 10 of the 15 it played
 * (67%)."
 */
export function nextDoorSenseLine(t: NextDoorTally): string {
  const you = `Over ${count(t.rounds, "round")} you found the neighbour ${t.found} ${t.found === 1 ? "time" : "times"} (${pct(t.found, t.rounds)})`;
  if (t.atlasPlayed === 0) return `${you}; Atlas sat ${t.rounds === 1 ? "it" : "them all"} out.`;
  if (t.atlasPlayed === t.rounds) {
    return `${you}; Atlas found it ${t.atlasFound} (${pct(t.atlasFound, t.atlasPlayed)}).`;
  }
  return `${you}; Atlas found it ${t.atlasFound} of the ${t.atlasPlayed} it played (${pct(t.atlasFound, t.atlasPlayed)}).`;
}

/** One band in words: "You 3 of 4 (75%), Atlas 2 of 3 (67%)." */
export function bandTallyLine(t: NextDoorTally): string {
  const you = `You ${t.found} of ${t.rounds} (${pct(t.found, t.rounds)})`;
  if (t.atlasPlayed === 0) return `${you}; Atlas sat ${t.rounds === 1 ? "it" : "them all"} out.`;
  return `${you}, Atlas ${t.atlasFound} of ${t.atlasPlayed} (${pct(t.atlasFound, t.atlasPlayed)}).`;
}

/**
 * Who reads distance better over the rounds you both played. Null when Atlas played none of them.
 */
export function nextDoorVerdict(t: NextDoorTally): string | null {
  if (t.atlasPlayed === 0) return null;
  const over =
    t.atlasPlayed === t.rounds
      ? "On the same rounds"
      : `On the ${count(t.atlasPlayed, "round")} you both played`;
  const score = `you found ${t.foundWhereAtlas} to Atlas's ${t.atlasFound}`;
  if (t.foundWhereAtlas > t.atlasFound) return `${over} ${score}: you read distance better.`;
  if (t.foundWhereAtlas < t.atlasFound) return `${over} ${score}: Atlas still reads it better.`;
  return `${over} ${score}: level with Atlas.`;
}

/**
 * The decoys from another continent in words, or null when no round has had one: "In 5 rounds
 * with a photo from another continent, it drew your tap 2 times; it drew Atlas's tap once of the
 * 4 it played."
 */
export function awayDecoyLine(a: AwayDecoys): string | null {
  if (a.rounds === 0) return null;
  const times = (n: number) => (n === 1 ? "once" : `${n} times`);
  const drew = (n: number, whose: string) =>
    n === 0 ? `it never drew ${whose} tap` : `it drew ${whose} tap ${times(n)}`;
  const head = `In ${count(a.rounds, "round")} with a photo from another continent, ${drew(a.you, "your")}`;
  if (a.atlasPlayed === 0) return `${head}; Atlas sat ${a.rounds === 1 ? "it" : "them all"} out.`;
  const of = a.atlasPlayed === a.rounds ? "" : ` of the ${a.atlasPlayed} it played`;
  return `${head}; ${drew(a.atlas, "Atlas's")}${of}.`;
}
