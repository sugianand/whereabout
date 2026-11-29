/**
 * Challenge a friend to Match up: a link that deals a friend the very same three boards, the same
 * five photos on each in the same order, with how the sender paired them, shown to the friend on
 * each board once they have locked their own pairs in.
 *
 * A pair is a photo and the place of another photo on its board (or its own), so the link carries
 * the sender's pairing as photo positions, never a place or a letter: each board is its five photo
 * ids and then, for each photo in order, the position on the board of the photo whose place it was
 * paired with (`0` to `4`), e.g. `/match-up?challenge=wm077.wm003.wm104.wh012.wm020.10234_…_…`.
 * The letters A to E follow the places' names on the friend's screen, so they come out the same.
 *
 * Whether a pair is right follows from the pairs alone (a photo paired with its own place), so
 * nothing the sender scored is carried and a link can't claim pairs it didn't get. Atlas's pairs
 * are worked out from its pins on the friend's screen, as in every game. The link names no place
 * and no country, and nothing is stored: the challenge lives in the address.
 */

import { continentOf, type Continent } from "@/lib/continents";
import { rowWinner, type HeadToHead } from "@/lib/headToHead";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import { BOARD, BOARDS, pairsWord, rightPairs, type MatchBoard, type Pairs } from "./matchUp";

export const MATCH_CHALLENGE_PARAM = "challenge";

/** One of the sender's boards: its photos in the order shown and how they were paired. */
export interface MatchChallengeBoard {
  ids: string[];
  pairs: Pairs;
}

export interface MatchChallenge {
  boards: MatchChallengeBoard[];
}

export type MatchChallengeParse =
  | { ok: true; challenge: MatchChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const PAIRING = new RegExp(`^[0-${BOARD - 1}]{${BOARD}}$`);

/** "wm077.wm003.wm104.wh012.wm020.10234": a board's photos, then each one's place by position. */
function encodeBoard(b: MatchChallengeBoard): string {
  const pairing = b.ids.map((id) => b.ids.indexOf(b.pairs[id] ?? id)).join("");
  return `${b.ids.join(".")}.${pairing}`;
}

export function encodeMatchChallenge(c: MatchChallenge): string {
  return c.boards.map(encodeBoard).join("_");
}

/**
 * Read a `?challenge=` value: three boards of five different photos Match up deals, no photo on
 * two boards, each with a whole pairing (every place given to exactly one photo).
 */
export function parseMatchChallenge(
  value: string,
  pool: Readonly<Record<string, string>>,
): MatchChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== BOARDS) return malformed;
  const boards: MatchChallengeBoard[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const fields = part.split(".");
    if (fields.length !== BOARD + 1) return malformed;
    const ids = fields.slice(0, BOARD);
    const pairing = fields[BOARD]!;
    if (!ids.every((id) => ID.test(id)) || !PAIRING.test(pairing)) return malformed;
    const positions = [...pairing].map(Number);
    if (new Set(positions).size !== BOARD) return malformed;
    for (const id of ids) {
      if (seen.has(id)) return malformed;
      seen.add(id);
    }
    boards.push({
      ids,
      pairs: Object.fromEntries(ids.map((id, i) => [id, ids[positions[i]!]!])),
    });
  }
  if (![...seen].every((id) => Object.hasOwn(pool, id))) return { ok: false, reason: "missing" };
  return { ok: true, challenge: { boards } };
}

/** The challenge a whole game makes: each board's photos and your pairs on it. */
export function matchChallengeFrom(
  locked: readonly { ids: readonly string[]; pairs: Pairs }[],
): MatchChallenge {
  return { boards: locked.map((b) => ({ ids: [...b.ids], pairs: { ...b.pairs } })) };
}

/**
 * The boards a challenge deals, each labelled with its continent when all five of its photos are
 * from one (as the free game deals them), from the countries the game can deal.
 */
export function matchChallengeBoards(
  c: MatchChallenge,
  pool: Readonly<Record<string, string>>,
): MatchBoard[] {
  return c.boards.map((b) => {
    const continents = new Set<Continent | null>(b.ids.map((id) => continentOf(pool[id])));
    const [only] = continents;
    return { continent: continents.size === 1 ? (only ?? null) : null, ids: [...b.ids] };
  });
}

/** The page's address with only the challenge in its query. */
export function matchChallengeUrl(href: string, c: MatchChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${MATCH_CHALLENGE_PARAM}=${encodeMatchChallenge(c)}`;
}

/** The friend's right pairs on each board. */
export function friendScores(c: MatchChallenge): number[] {
  return c.boards.map((b) => rightPairs(b.pairs));
}

/** The friend's right pairs over the first `upTo` boards (all of them by default). */
export function friendTotal(c: MatchChallenge, upTo = c.boards.length): number {
  return friendScores(c)
    .slice(0, upTo)
    .reduce((a, n) => a + n, 0);
}

const sum = (scores: readonly number[]) => scores.reduce((a, n) => a + n, 0);

/** How a whole game did against the friend's pairs. */
export function matchChallengeOutcome(
  yours: readonly number[],
  c: MatchChallenge,
): ChallengeOutcome {
  return challengeOutcome(sum(yours), friendTotal(c));
}

/** "You beat your friend's 7 pairs by 2.", from your right pairs on each board. */
export function matchChallengeLine(yours: readonly number[], c: MatchChallenge): string {
  const you = sum(yours);
  const them = friendTotal(c);
  const outcome = challengeOutcome(you, them);
  if (outcome === "won") return `You beat your friend's ${pairsWord(them)} by ${you - them}.`;
  if (outcome === "lost") return `Your friend's ${pairsWord(them)} wins, by ${them - you}.`;
  return `A dead heat: you both paired ${you} right.`;
}

/**
 * The message that goes with the link: the pairs beside Atlas's, and when the game was itself a
 * challenge, how it went against the friend's. Counts only, so it names no place.
 */
export function matchChallengeText(
  locked: readonly { ids: readonly string[]; pairs: Pairs; atlas: Pairs }[],
  href: string,
  answering?: MatchChallenge,
): string {
  const yours = locked.map((b) => rightPairs(b.pairs));
  const of = locked.length * BOARD;
  const atlas = sum(locked.map((b) => rightPairs(b.atlas)));
  const lines = [
    `Whereabout · Match up: ${sum(yours)} of ${of} pairs. Atlas paired ${atlas} of ${of}.`,
  ];
  if (answering) {
    const theirs = pairsWord(friendTotal(answering));
    const outcome = matchChallengeOutcome(yours, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to match them.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same three boards, same five places on each: can you pair more of them?");
  }
  lines.push(matchChallengeUrl(href, matchChallengeFrom(locked)));
  return lines.join("\n");
}

/** The answer's line on the friend's pair for one photo: "Your friend got it", "…said C". */
export function friendPairLine(
  c: MatchChallenge,
  board: number,
  photo: string,
  letterOf: (place: string) => string | undefined,
): string | null {
  const place = c.boards[board]?.pairs[photo];
  if (place === undefined) return null;
  if (place === photo) return "Your friend got it";
  const letter = letterOf(place);
  return letter ? `Your friend said ${letter}` : null;
}

/**
 * The head-to-head of a Match up challenge: each side's right pairs on each board, never a photo
 * or a place. More pairs take a board and the game.
 */
export function matchHeadToHead(
  yours: readonly number[],
  c: MatchChallenge,
  url: string,
): HeadToHead {
  const theirs = friendScores(c);
  const you = sum(yours);
  const them = sum(theirs);
  return {
    game: "Match up",
    youTotal: pairsWord(you),
    friendTotal: pairsWord(them),
    outcome: challengeOutcome(you, them),
    rows: yours.map((n, i) => ({
      label: `Board ${i + 1}`,
      you: `${n} of ${BOARD}`,
      friend: `${theirs[i] ?? 0} of ${BOARD}`,
      winner: rowWinner(n, theirs[i] ?? 0),
    })),
    url,
  };
}
