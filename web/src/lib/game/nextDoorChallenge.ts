/**
 * Challenge a friend to Next door: a link that deals a friend the very same eight rounds, each the
 * same photo over the same three in the same places, and the photo the sender tapped in each,
 * shown to the friend once they have tapped their own.
 *
 * The link names each round as its photo then its three to choose from, in the order they were
 * shown, four to a round, then the sender's taps as a digit a round, 1 to 3, e.g.
 * `/next-door?challenge=wm077.wm003.wm104.wh012.wm021…_31221321`. Which photo is the neighbour is
 * never carried, and the page ships no coordinates to work it out from: every round must be one
 * of the build's own sets (`nextDoorSets`), and whether a sender's tap was right is read from the
 * friend's own judged round (its `answer`, from the records' real places) once the friend has
 * tapped. So a link can't claim taps it didn't get right, and the rounds to beat are counted only
 * over the rounds the friend has played. Ids and digits only, so it spoils nothing; nothing is
 * stored, the challenge lives in the address.
 */

import { rowWinner, type HeadToHead } from "@/lib/headToHead";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import {
  NEXT_DOOR_CHOICES,
  NEXT_DOOR_ROUNDS,
  atlasNextDoorScore,
  nextDoorScore,
  type NextDoorResult,
  type NextDoorRound,
} from "./nextDoor";

export const NEXT_DOOR_CHALLENGE_PARAM = "challenge";

export interface NextDoorChallenge {
  /** The game's eight rounds, in the order the sender played them, photos as they were shown. */
  rounds: NextDoorRound[];
  /** The photo the sender tapped in each round (0 to 2). */
  picks: number[];
}

export type NextDoorChallengeParse =
  | { ok: true; challenge: NextDoorChallenge }
  /** "malformed": not a challenge link at all; "missing": a round the game no longer deals. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const PICKS = new RegExp(`^[1-${NEXT_DOOR_CHOICES}]{${NEXT_DOOR_ROUNDS}}$`);
/** Tokens a round takes in the link: its photo, then the three to choose from. */
const PER_ROUND = 1 + NEXT_DOOR_CHOICES;

export function encodeNextDoorChallenge(c: NextDoorChallenge): string {
  const rounds = c.rounds.map((r) => [r.anchor, ...r.ids].join(".")).join(".");
  return `${rounds}_${c.picks.map((p) => p + 1).join("")}`;
}

/** A set's key: its photo and its three, whatever order they're shown in. */
const setKey = (anchor: string, ids: readonly string[]) => `${anchor}:${[...ids].sort().join(",")}`;

/**
 * Read a `?challenge=` value: eight rounds of a photo and three more, thirty-two different photos
 * in all, and a tap on each round. `sets` are the rounds the game can deal; a round that isn't
 * one of them (a photo dropped from the catalog, or sets remade differently) is "missing".
 */
export function parseNextDoorChallenge(
  value: string,
  sets: readonly NextDoorRound[],
): NextDoorChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 2 || !PICKS.test(parts[1]!)) return malformed;
  const tokens = parts[0]!.split(".");
  if (tokens.length !== NEXT_DOOR_ROUNDS * PER_ROUND) return malformed;
  if (!tokens.every((id) => ID.test(id))) return malformed;
  if (new Set(tokens).size !== tokens.length) return malformed;
  const rounds: NextDoorRound[] = [];
  for (let i = 0; i < NEXT_DOOR_ROUNDS; i++) {
    const [anchor, ...ids] = tokens.slice(i * PER_ROUND, (i + 1) * PER_ROUND);
    rounds.push({ anchor: anchor!, ids });
  }
  const dealable = new Set(sets.map((s) => setKey(s.anchor, s.ids)));
  if (!rounds.every((r) => dealable.has(setKey(r.anchor, r.ids)))) {
    return { ok: false, reason: "missing" };
  }
  return { ok: true, challenge: { rounds, picks: [...parts[1]!].map((d) => Number(d) - 1) } };
}

/** The challenge a whole game makes: its rounds as dealt, and the photo tapped in each. */
export function nextDoorChallengeFrom(
  rounds: readonly NextDoorRound[],
  results: readonly NextDoorResult[],
): NextDoorChallenge {
  return {
    rounds: rounds.map((r) => ({ anchor: r.anchor, ids: [...r.ids] })),
    picks: results.map((r) => r.pick),
  };
}

/** The page's address with only the challenge in its query. */
export function nextDoorChallengeUrl(href: string, c: NextDoorChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${NEXT_DOOR_CHALLENGE_PARAM}=${encodeNextDoorChallenge(c)}`;
}

/**
 * The sender's tap in a round the friend has played, and whether it was right by that round's
 * judged answer; null for a round not played yet.
 */
export function nextDoorFriendTap(
  c: NextDoorChallenge,
  results: readonly NextDoorResult[],
  i: number,
): { pick: number; correct: boolean } | null {
  const pick = c.picks[i];
  const result = results[i];
  if (pick === undefined || result === undefined) return null;
  return { pick, correct: pick === result.answer };
}

/** The sender's right taps over the rounds the friend has played so far. */
export function nextDoorChallengeScore(
  c: NextDoorChallenge,
  results: readonly NextDoorResult[],
): number {
  return results.filter((_, i) => nextDoorFriendTap(c, results, i)?.correct).length;
}

/** "tapped photo 3: right", the sender's tap in one round in a few words. */
export function nextDoorFriendWords(friend: { pick: number; correct: boolean }): string {
  return `tapped photo ${friend.pick + 1}: ${friend.correct ? "right" : "wrong"}`;
}

/** How a whole game did against the challenge it answered. */
export function nextDoorChallengeOutcome(
  results: readonly NextDoorResult[],
  c: NextDoorChallenge,
): ChallengeOutcome {
  return challengeOutcome(nextDoorScore(results), nextDoorChallengeScore(c, results));
}

/**
 * The message that goes with the link: the rounds found, Atlas's, and when the game was itself a
 * challenge, how it went against the friend's. Counts only, so it gives no photo away.
 */
export function nextDoorChallengeText(
  rounds: readonly NextDoorRound[],
  results: readonly NextDoorResult[],
  href: string,
  answering?: NextDoorChallenge,
): string {
  const right = nextDoorScore(results);
  const atlas = atlasNextDoorScore(results);
  const atlasPart =
    atlas.played > 0 ? ` Atlas found ${atlas.right} of the ${atlas.played} it played.` : "";
  const lines = [
    `Whereabout · Next door: ${right} of ${results.length} neighbours found.${atlasPart}`,
  ];
  if (answering) {
    const theirs = nextDoorChallengeScore(answering, results);
    const outcome = nextDoorChallengeOutcome(results, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to find them.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same eight photos, three more each: which was taken nearest?");
  }
  lines.push(nextDoorChallengeUrl(href, nextDoorChallengeFrom(rounds, results)));
  return lines.join("\n");
}

/** "You beat your friend's 5 by 2.", from the finished game and the challenge. */
export function nextDoorChallengeLine(
  results: readonly NextDoorResult[],
  c: NextDoorChallenge,
): string {
  const you = nextDoorScore(results);
  const theirs = nextDoorChallengeScore(c, results);
  const outcome = challengeOutcome(you, theirs);
  if (outcome === "won") return `You beat your friend's ${theirs} by ${you - theirs}.`;
  if (outcome === "lost") return `Your friend's ${theirs} wins, by ${theirs - you}.`;
  return `A dead heat: you both found ${you}.`;
}

/** "✓ photo 2", "✗ photo 3": a row's tap and whether it was right. */
function tapCell(pick: number, correct: boolean): string {
  return `${correct ? "✓" : "✗"} photo ${pick + 1}`;
}

/**
 * The head-to-head of a Next door challenge: each side's tap in each round and whether it was
 * right. A right tap takes a round; more right taps, the game.
 */
export function nextDoorHeadToHead(
  results: readonly NextDoorResult[],
  c: NextDoorChallenge,
  url: string,
): HeadToHead {
  const you = nextDoorScore(results);
  const theirs = nextDoorChallengeScore(c, results);
  return {
    game: "Next door",
    youTotal: `${you} found`,
    friendTotal: `${theirs} found`,
    outcome: challengeOutcome(you, theirs),
    rows: results.map((r, i) => {
      const them = nextDoorFriendTap(c, results, i)!;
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
