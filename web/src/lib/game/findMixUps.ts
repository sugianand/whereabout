/**
 * Who you mistake for whom, for Your map: over every Find the country round, the countries you
 * tapped instead of the one named, most common first, the same for Atlas, and how often each
 * named country was found.
 *
 * Every round is kept once, as it is tapped (`keepFindRound`): free games, friends' challenges
 * and today's game alike, so a reload adds nothing (a round is never tapped twice). A round is
 * kept as the country named, its four photos' countries in the order shown, your tap and Atlas's
 * (null when it sat out) as positions. Only country codes and positions are kept, never a photo,
 * and the newest rounds stay when the log is full, so the lists follow recent play.
 *
 * A round's four photos come from four different countries of one continent, so a wrong tap
 * always names one country taken for another: tapping Spain's photo when Portugal was named is
 * Spain taken for Portugal. Each such mistake is counted out of the rounds that could have led to
 * it (Portugal named with a photo from Spain among the four), so a pair that met once and went
 * wrong once isn't buried under one that met ten times.
 */

import { countryName } from "@/lib/countries";

import { FIND_CHOICES, type FindResult } from "./findCountry";

export const FIND_ROUNDS_KEY = "whereabout:find-country-rounds";

/** How many rounds are kept; the newest stay when it overflows. */
export const MAX_FIND_LOG = 400;
/** How many mistakes Your map lists for each side. */
export const TOP_FIND_MIX_UPS = 5;

/** One tapped round: the country named, the photos' countries in order, and both taps. */
export interface FindRoundLog {
  country: string;
  countries: readonly string[];
  /** Your tap (0 to 3). */
  pick: number;
  /** Atlas's tap, or null when it listed the named country for none of the photos. */
  atlas: number | null;
}

const CODE = /^[A-Z]{2}$/;
const isTap = (v: unknown): v is number =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) < FIND_CHOICES;

function parseRound(value: unknown): FindRoundLog | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const { country, countries, pick, atlas } = value as Record<string, unknown>;
  if (typeof country !== "string" || !CODE.test(country)) return null;
  if (
    !Array.isArray(countries) ||
    countries.length !== FIND_CHOICES ||
    !countries.every((c) => typeof c === "string" && CODE.test(c)) ||
    new Set(countries).size !== FIND_CHOICES ||
    !countries.includes(country)
  ) {
    return null;
  }
  if (!isTap(pick) || (atlas !== null && !isTap(atlas))) return null;
  return { country, countries: [...countries], pick, atlas };
}

/**
 * A judged round as the log keeps it, from the country named and the photos' countries in order.
 * Null when the photos don't come from four different countries (a forged link can deal such a
 * round), so a mistake always names exactly one other country.
 */
export function findRoundLog(
  country: string,
  countries: readonly string[],
  result: FindResult,
): FindRoundLog | null {
  return parseRound({
    country: country.toUpperCase(),
    countries: countries.map((c) => c.toUpperCase()),
    pick: result.pick,
    atlas: result.atlas?.index ?? null,
  });
}

/** The log with one more round, newest last. Pure: returns a new array. */
export function noteFindRound(
  log: readonly FindRoundLog[],
  round: FindRoundLog,
  max = MAX_FIND_LOG,
): FindRoundLog[] {
  const next = [...log, round];
  return next.slice(Math.max(0, next.length - max));
}

/** What storage held, keeping the well-formed rounds (the newest, up to the cap). */
export function parseFindRounds(value: unknown): FindRoundLog[] {
  if (!Array.isArray(value)) return [];
  const log = value.map(parseRound).filter((r): r is FindRoundLog => r !== null);
  return log.slice(Math.max(0, log.length - MAX_FIND_LOG));
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The rounds kept in this browser, oldest first. */
export function loadFindRounds(): FindRoundLog[] {
  try {
    const raw = storage()?.getItem(FIND_ROUNDS_KEY);
    return raw ? parseFindRounds(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** Keep one tapped round. Best effort: a round that can't be read, or storage that refuses it, changes nothing. */
export function keepFindRound(
  country: string,
  countries: readonly string[],
  result: FindResult,
): void {
  const entry = findRoundLog(country, countries, result);
  if (!entry) return;
  try {
    storage()?.setItem(FIND_ROUNDS_KEY, JSON.stringify(noteFindRound(loadFindRounds(), entry)));
  } catch {
    // Blocked or full storage: the game goes on without it.
  }
}

/** One country taken for another: how often it could have been, and how often each side did. */
export interface FindMixUp {
  /** The country named, and the one whose photo was tapped instead. */
  named: string;
  tapped: string;
  /** Rounds that named `named` with a photo from `tapped` among the four. */
  rounds: number;
  /** Of those, the ones you tapped `tapped` on, the ones Atlas played, and Atlas's taps of it. */
  you: number;
  atlasPlayed: number;
  atlas: number;
}

function mixUpsBy(log: readonly FindRoundLog[]): FindMixUp[] {
  const by = new Map<string, FindMixUp>();
  for (const { country, countries, pick, atlas } of log) {
    countries.forEach((tapped, i) => {
      if (tapped === country) return;
      const key = `${country}|${tapped}`;
      const entry =
        by.get(key) ??
        by
          .set(key, { named: country, tapped, rounds: 0, you: 0, atlasPlayed: 0, atlas: 0 })
          .get(key)!;
      entry.rounds += 1;
      if (pick === i) entry.you += 1;
      if (atlas !== null) entry.atlasPlayed += 1;
      if (atlas === i) entry.atlas += 1;
    });
  }
  return [...by.values()];
}

/**
 * The countries one side tapped instead of the one named, most often first; on a tie the higher
 * share of the rounds that could have led to it, then the fewer times the other side made the
 * same mistake (one that fools only this side first), then by code, so the list reads the same
 * every time. Only mistakes made at least once; at most `top`.
 */
export function findMixUps(
  log: readonly FindRoundLog[],
  who: "you" | "atlas",
  top = TOP_FIND_MIX_UPS,
): FindMixUp[] {
  const mine = (m: FindMixUp) => (who === "you" ? m.you : m.atlas);
  const of = (m: FindMixUp) => (who === "you" ? m.rounds : m.atlasPlayed);
  const theirs = (m: FindMixUp) => (who === "you" ? m.atlas : m.you);
  return mixUpsBy(log)
    .filter((m) => mine(m) > 0)
    .sort(
      (x, y) =>
        mine(y) - mine(x) ||
        mine(y) / of(y) - mine(x) / of(x) ||
        theirs(x) - theirs(y) ||
        x.named.localeCompare(y.named) ||
        x.tapped.localeCompare(y.tapped),
    )
    .slice(0, top);
}

/** How a named country was found: rounds, your finds, the rounds Atlas played and its finds. */
export interface FindTally {
  rounds: number;
  found: number;
  atlasPlayed: number;
  atlasFound: number;
  /** Your finds over the rounds Atlas played, to set beside its own. */
  foundWhereAtlas: number;
}

const EMPTY: FindTally = { rounds: 0, found: 0, atlasPlayed: 0, atlasFound: 0, foundWhereAtlas: 0 };

function add(t: FindTally, r: FindRoundLog): FindTally {
  const answer = r.countries.indexOf(r.country);
  const found = r.pick === answer;
  return {
    rounds: t.rounds + 1,
    found: t.found + (found ? 1 : 0),
    atlasPlayed: t.atlasPlayed + (r.atlas !== null ? 1 : 0),
    atlasFound: t.atlasFound + (r.atlas === answer ? 1 : 0),
    foundWhereAtlas: t.foundWhereAtlas + (r.atlas !== null && found ? 1 : 0),
  };
}

/** Every round added up. */
export function findLogTotals(log: readonly FindRoundLog[]): FindTally {
  return log.reduce(add, EMPTY);
}

/**
 * Each country named, with how often it was found; hardest for you first (the lowest share
 * found), then the most rounds, then by code.
 */
export function findCountryTallies(
  log: readonly FindRoundLog[],
): { country: string; tally: FindTally }[] {
  const by = new Map<string, FindTally>();
  for (const r of log) by.set(r.country, add(by.get(r.country) ?? EMPTY, r));
  return [...by.entries()]
    .map(([country, tally]) => ({ country, tally }))
    .sort(
      (x, y) =>
        x.tally.found / x.tally.rounds - y.tally.found / y.tally.rounds ||
        y.tally.rounds - x.tally.rounds ||
        x.country.localeCompare(y.country),
    );
}

const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const pct = (n: number, of: number) => `${Math.round((n / of) * 100)}%`;
const times = (n: number) => (n === 0 ? "never" : n === 1 ? "once" : `${n} times`);

/** "Spain for Portugal", by the browser's own names. */
export function findMixUpNames(m: FindMixUp): string {
  return `${countryName(m.tapped)} for ${countryName(m.named)}`;
}

/**
 * One of your mistakes in words: "Of 5 rounds asking for Portugal with a photo from Spain, you
 * tapped Spain on 3; Atlas once."
 */
export function findMixUpLine(m: FindMixUp, who: "you" | "atlas"): string {
  const named = countryName(m.named);
  const tapped = countryName(m.tapped);
  if (who === "you") {
    const atlas =
      m.atlasPlayed === 0
        ? `Atlas sat ${m.rounds === 1 ? "it" : "them"} out`
        : `Atlas ${times(m.atlas)}`;
    return `Of ${count(m.rounds, "round")} asking for ${named} with a photo from ${tapped}, you tapped ${tapped} on ${m.you}; ${atlas}.`;
  }
  return `Of the ${count(m.atlasPlayed, "round")} it played asking for ${named} with a photo from ${tapped}, Atlas tapped ${tapped} on ${m.atlas}; you ${times(m.you)}.`;
}

/** "Over 16 rounds you found 12 (75%); Atlas found 10 of the 15 it played (67%)." */
export function findLogLine(t: FindTally): string {
  const you = `Over ${count(t.rounds, "round")} you found ${t.found} (${pct(t.found, t.rounds)})`;
  if (t.atlasPlayed === 0) return `${you}; Atlas sat ${t.rounds === 1 ? "it" : "them all"} out.`;
  if (t.atlasPlayed === t.rounds) {
    return `${you}; Atlas found ${t.atlasFound} (${pct(t.atlasFound, t.atlasPlayed)}).`;
  }
  return `${you}; Atlas found ${t.atlasFound} of the ${t.atlasPlayed} it played (${pct(t.atlasFound, t.atlasPlayed)}).`;
}

/** One country's finds in words: "You 3 of 4, Atlas 2 of 3." */
export function findTallyLine(t: FindTally): string {
  const you = `You ${t.found} of ${t.rounds}`;
  if (t.atlasPlayed === 0) return `${you}; Atlas sat ${t.rounds === 1 ? "it" : "them all"} out.`;
  return `${you}, Atlas ${t.atlasFound} of ${t.atlasPlayed}.`;
}

/**
 * Who finds countries better over the rounds you both played: "On the same rounds you found 12
 * to Atlas's 10: you know these places better." Null when Atlas played none of them.
 */
export function findVerdict(t: FindTally): string | null {
  if (t.atlasPlayed === 0) return null;
  const over =
    t.atlasPlayed === t.rounds
      ? "On the same rounds"
      : `On the ${count(t.atlasPlayed, "round")} you both played`;
  const score = `you found ${t.foundWhereAtlas} to Atlas's ${t.atlasFound}`;
  if (t.foundWhereAtlas > t.atlasFound) return `${over} ${score}: you know these places better.`;
  if (t.foundWhereAtlas < t.atlasFound) return `${over} ${score}: Atlas still finds them better.`;
  return `${over} ${score}: level with Atlas.`;
}
