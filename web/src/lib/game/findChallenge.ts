/**
 * Challenge a friend to Find the country: a link that deals a friend the very same eight rounds,
 * each the same country named over the same four photos in the same places, and the photo the
 * sender tapped in each, shown to the friend once they have tapped their own.
 *
 * The link names each round as its country then its four photos in the order they were shown,
 * five to a round, then the sender's taps as a digit a round, 1 to 4, e.g.
 * `/find-country?challenge=PT.wm077.wm003.wm104.wh012.JP…_31244213`. Which photo was taken in the
 * named country is never carried: it is read back from the catalog's countries, so whether each
 * tap was right is worked out there, and a link can't claim taps it didn't get right. The link
 * names the countries, which the rounds show anyway, but never which photo is which. Nothing is
 * stored: the challenge lives in the address.
 */

import { rowWinner, type HeadToHead } from "@/lib/headToHead";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import {
  FIND_CHOICES,
  FIND_ROUNDS,
  atlasFindScore,
  findScore,
  type FindResult,
  type FindRound,
} from "./findCountry";

export const FIND_CHALLENGE_PARAM = "challenge";

export interface FindChallenge {
  /** The game's eight rounds, in the order the sender played them. */
  rounds: FindRound[];
  /** The photo the sender tapped in each round (0 to 3). */
  picks: number[];
  /** The photo in each round taken in the named country, as the catalog places them (0 to 3). */
  answers: number[];
}

export type FindChallengeParse =
  | { ok: true; challenge: FindChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const COUNTRY = /^[A-Z]{2}$/;
const PICKS = new RegExp(`^[1-${FIND_CHOICES}]{${FIND_ROUNDS}}$`);
/** Tokens a round takes in the link: its country, then its photos. */
const PER_ROUND = 1 + FIND_CHOICES;

export function encodeFindChallenge(c: FindChallenge): string {
  const rounds = c.rounds.map((r) => [r.country.toUpperCase(), ...r.ids].join(".")).join(".");
  return `${rounds}_${c.picks.map((p) => p + 1).join("")}`;
}

/**
 * The photo in `ids` taken in `country` by the catalog's `countries`, or -1 unless exactly one is.
 */
function answerOf(
  country: string,
  ids: readonly string[],
  countries: Readonly<Record<string, string>>,
): number {
  const matches = ids.flatMap((id, i) => (countries[id]?.toUpperCase() === country ? [i] : []));
  return matches.length === 1 ? matches[0]! : -1;
}

/**
 * Read a `?challenge=` value: eight rounds of a country and four photos the game deals, thirty-two
 * different photos in all, and a tap on each round. `countries` is the game's pool (photo id →
 * country). A round whose photos the catalog no longer places one in its country is "missing".
 */
export function parseFindChallenge(
  value: string,
  countries: Readonly<Record<string, string>>,
): FindChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 2 || !PICKS.test(parts[1]!)) return malformed;
  const tokens = parts[0]!.split(".");
  if (tokens.length !== FIND_ROUNDS * PER_ROUND) return malformed;
  const rounds: FindRound[] = [];
  for (let i = 0; i < FIND_ROUNDS; i++) {
    const [country, ...ids] = tokens.slice(i * PER_ROUND, (i + 1) * PER_ROUND);
    if (!COUNTRY.test(country!) || !ids.every((id) => ID.test(id))) return malformed;
    rounds.push({ country: country!, ids });
  }
  const ids = rounds.flatMap((r) => r.ids);
  if (new Set(ids).size !== ids.length) return malformed;
  if (!ids.every((id) => Object.hasOwn(countries, id))) return { ok: false, reason: "missing" };
  const answers = rounds.map((r) => answerOf(r.country, r.ids, countries));
  if (answers.includes(-1)) return { ok: false, reason: "missing" };
  return {
    ok: true,
    challenge: { rounds, picks: [...parts[1]!].map((d) => Number(d) - 1), answers },
  };
}

/** The challenge a whole game makes: its rounds as dealt, and the photo tapped in each. */
export function findChallengeFrom(
  rounds: readonly FindRound[],
  results: readonly FindResult[],
): FindChallenge {
  return {
    rounds: rounds.map((r) => ({ country: r.country, ids: [...r.ids] })),
    picks: results.map((r) => r.pick),
    answers: results.map((r) => r.answer),
  };
}

/** The page's address with only the challenge in its query. */
export function findChallengeUrl(href: string, c: FindChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${FIND_CHALLENGE_PARAM}=${encodeFindChallenge(c)}`;
}

/** The sender's tap in the round at `i` and whether it was right, or null. */
export function findFriendTap(
  c: FindChallenge,
  i: number,
): { pick: number; correct: boolean } | null {
  const pick = c.picks[i];
  const answer = c.answers[i];
  if (pick === undefined || answer === undefined) return null;
  return { pick, correct: pick === answer };
}

/** The sender's right taps over the rounds before `upTo` (all eight by default). */
export function findChallengeScore(c: FindChallenge, upTo = c.picks.length): number {
  let right = 0;
  for (let i = 0; i < Math.min(upTo, c.picks.length); i++) {
    if (findFriendTap(c, i)!.correct) right += 1;
  }
  return right;
}

/** "tapped photo 3: right", the sender's tap in one round in a few words. */
export function findFriendWords(friend: { pick: number; correct: boolean }): string {
  return `tapped photo ${friend.pick + 1}: ${friend.correct ? "right" : "wrong"}`;
}

/** How a whole game did against the challenge it answered. */
export function findChallengeOutcome(
  results: readonly FindResult[],
  c: FindChallenge,
): ChallengeOutcome {
  return challengeOutcome(findScore(results), findChallengeScore(c));
}

/**
 * The message that goes with the link: the rounds found, Atlas's, and when the game was itself a
 * challenge, how it went against the friend's. Counts only, so it gives no photo away.
 */
export function findChallengeText(
  rounds: readonly FindRound[],
  results: readonly FindResult[],
  href: string,
  answering?: FindChallenge,
): string {
  const right = findScore(results);
  const atlas = atlasFindScore(results);
  const atlasPart =
    atlas.played > 0 ? ` Atlas found ${atlas.right} of the ${atlas.played} it played.` : "";
  const lines = [`Whereabout · Find the country: ${right} of ${results.length} found.${atlasPart}`];
  if (answering) {
    const theirs = findChallengeScore(answering);
    const outcome = findChallengeOutcome(results, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to find them.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same eight countries, four photos each: which one was taken there?");
  }
  lines.push(findChallengeUrl(href, findChallengeFrom(rounds, results)));
  return lines.join("\n");
}

/** "You beat your friend's 5 by 2.", from the finished game and the challenge. */
export function findChallengeLine(results: readonly FindResult[], c: FindChallenge): string {
  const you = findScore(results);
  const theirs = findChallengeScore(c);
  const outcome = challengeOutcome(you, theirs);
  if (outcome === "won") return `You beat your friend's ${theirs} by ${you - theirs}.`;
  if (outcome === "lost") return `Your friend's ${theirs} wins, by ${theirs - you}.`;
  return `A dead heat: you both found ${you}.`;
}

/** "✓ photo 2", "✗ photo 4": a row's tap and whether it was right. */
function tapCell(pick: number, correct: boolean): string {
  return `${correct ? "✓" : "✗"} photo ${pick + 1}`;
}

/**
 * The head-to-head of a Find the country challenge: each side's tap in each round and whether it
 * was right. A right tap takes a round; more right taps, the game.
 */
export function findHeadToHead(
  results: readonly FindResult[],
  c: FindChallenge,
  url: string,
): HeadToHead {
  const you = findScore(results);
  const theirs = findChallengeScore(c);
  return {
    game: "Find the country",
    youTotal: `${you} found`,
    friendTotal: `${theirs} found`,
    outcome: challengeOutcome(you, theirs),
    rows: results.map((r, i) => {
      const them = findFriendTap(c, i)!;
      return {
        label: `Round ${i + 1}`,
        you: tapCell(r.pick, r.correct),
        friend: tapCell(them.pick, them.correct),
        winner: rowWinner(Number(r.correct), Number(them.correct)),
      };
    }),
    url,
  };
}
