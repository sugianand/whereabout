/**
 * Challenge a friend to Think like Atlas: a link that deals a friend the very same five photos,
 * in the same order, with how far the sender's pin landed from Atlas's on each, shown to the
 * friend once they have guessed that photo.
 *
 * The link names the five photos and each pin's distance from Atlas's pin in tenths of a
 * kilometre, rounded to the nearest, e.g.
 * `/think-like-atlas?challenge=wm077.wm003.wm104.wh012.wm150_3201.88.17304.0.44102`. Tenths keep
 * the points the friend sees within a point of the sender's own. The points to beat are never
 * carried: each photo's are worked out from its distance on the main game's curve
 * (`scoreDistance`), so a link can't claim points its pins didn't earn. The link names no place
 * and no pin, only distances, so the friend learns how close the sender read Atlas but not where
 * Atlas or the sender guessed. Nothing is stored: the challenge lives in the address.
 */

import { formatDistance, formatPoints, scoreDistance } from "@/lib/geo";
import { rowWinner, type HeadToHead } from "@/lib/headToHead";
import type { Units } from "@/lib/units";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import { THINK_PHOTOS, thinkTotals, type ThinkRound } from "./thinkAtlas";

export const THINK_CHALLENGE_PARAM = "challenge";

/** No two places on Earth are more than half its circumference apart, in tenths of a km. */
const MAX_TENTHS = 200_500;

export interface ThinkChallenge {
  /** The game's five photos, in the order the sender was shown them. */
  ids: string[];
  /** How far the sender's pin landed from Atlas's on each, in tenths of a kilometre. */
  tenths: number[];
}

export type ThinkChallengeParse =
  | { ok: true; challenge: ThinkChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const TENTHS = /^(0|[1-9][0-9]{0,5})$/;

export function encodeThinkChallenge(c: ThinkChallenge): string {
  return `${c.ids.join(".")}_${c.tenths.join(".")}`;
}

/**
 * Read a `?challenge=` value: five different photos the game deals and a whole number of tenths
 * of a kilometre for each, no more than half the Earth's circumference.
 */
export function parseThinkChallenge(value: string, dealt: readonly string[]): ThinkChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 2) return malformed;
  const ids = parts[0]!.split(".");
  const tenths = parts[1]!.split(".");
  if (
    ids.length !== THINK_PHOTOS ||
    !ids.every((id) => ID.test(id)) ||
    new Set(ids).size !== ids.length ||
    tenths.length !== THINK_PHOTOS ||
    !tenths.every((t) => TENTHS.test(t) && Number(t) <= MAX_TENTHS)
  ) {
    return malformed;
  }
  const deck = new Set(dealt);
  if (!ids.every((id) => deck.has(id))) return { ok: false, reason: "missing" };
  return { ok: true, challenge: { ids, tenths: tenths.map(Number) } };
}

/** The challenge a whole game makes: its photos and how far each pin was from Atlas's. */
export function thinkChallengeFrom(results: readonly ThinkRound[]): ThinkChallenge {
  return {
    ids: results.map((r) => r.id),
    tenths: results.map((r) => Math.min(MAX_TENTHS, Math.round(r.km * 10))),
  };
}

/** The page's address with only the challenge in its query. */
export function thinkChallengeUrl(href: string, c: ThinkChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${THINK_CHALLENGE_PARAM}=${encodeThinkChallenge(c)}`;
}

/** The sender's pin on the photo at `i`: its distance from Atlas's and its points, or null. */
export function thinkFriendPin(c: ThinkChallenge, i: number): { km: number; score: number } | null {
  const tenths = c.tenths[i];
  if (tenths === undefined) return null;
  const km = tenths / 10;
  return { km, score: scoreDistance(km) };
}

/** The sender's points over the photos before `upTo` (all five by default). */
export function thinkChallengeScore(c: ThinkChallenge, upTo = c.ids.length): number {
  return c.ids.slice(0, upTo).reduce((sum, _, i) => sum + thinkFriendPin(c, i)!.score, 0);
}

/** How a whole game did against the challenge it answered. */
export function thinkChallengeOutcome(
  results: readonly ThinkRound[],
  c: ThinkChallenge,
): ChallengeOutcome {
  return challengeOutcome(thinkTotals(results).total, thinkChallengeScore(c));
}

/**
 * The message that goes with the link: the points, and when the game was itself a challenge, how
 * it went against the friend's. Numbers only, so it names no place.
 */
export function thinkChallengeText(
  results: readonly ThinkRound[],
  href: string,
  answering?: ThinkChallenge,
): string {
  const lines = [
    `Whereabout · Think like Atlas: ${formatPoints(thinkTotals(results).total)} points reading where Atlas went wrong.`,
  ];
  if (answering) {
    const theirs = formatPoints(thinkChallengeScore(answering));
    const outcome = thinkChallengeOutcome(results, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to read it.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same five photos Atlas got wrong: can you tell where it guessed?");
  }
  lines.push(thinkChallengeUrl(href, thinkChallengeFrom(results)));
  return lines.join("\n");
}

/** "You beat your friend's 17,500 by 250.", from the finished game and the challenge. */
export function thinkChallengeLine(results: readonly ThinkRound[], c: ThinkChallenge): string {
  const you = thinkTotals(results).total;
  const theirs = thinkChallengeScore(c);
  const outcome = challengeOutcome(you, theirs);
  if (outcome === "won") {
    return `You beat your friend's ${formatPoints(theirs)} by ${formatPoints(you - theirs)}.`;
  }
  if (outcome === "lost") {
    return `Your friend's ${formatPoints(theirs)} wins, by ${formatPoints(theirs - you)}.`;
  }
  return `A dead heat: you both scored ${formatPoints(you)}.`;
}

/** "4,040 · 320 km": a row's points and how far the pin was from Atlas's. */
function pinCell(score: number, km: number, units: Units): string {
  return `${formatPoints(score)} · ${formatDistance(km, units)}`;
}

/**
 * The head-to-head of a Think like Atlas challenge: each side's points on each photo and how far
 * their pin landed from Atlas's, never the photo, its place or a pin. More points take a photo,
 * and the game, as the end screen says.
 */
export function thinkHeadToHead(
  results: readonly ThinkRound[],
  c: ThinkChallenge,
  url: string,
  units: Units = "km",
): HeadToHead {
  const you = thinkTotals(results).total;
  const theirs = thinkChallengeScore(c);
  return {
    game: "Think like Atlas",
    youTotal: `${formatPoints(you)} pts`,
    friendTotal: `${formatPoints(theirs)} pts`,
    outcome: challengeOutcome(you, theirs),
    rows: results.map((r, i) => {
      const them = thinkFriendPin(c, i)!;
      return {
        label: `Photo ${i + 1}`,
        you: pinCell(r.score, r.km, units),
        friend: pinCell(them.score, them.km, units),
        winner: rowWinner(r.score, them.score),
      };
    }),
    url,
  };
}
