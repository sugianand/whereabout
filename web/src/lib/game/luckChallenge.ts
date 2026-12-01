/**
 * Challenge a friend to Push your luck: a link that deals a friend the very same five photos, in
 * the same order and with the same four country names, with how far the sender went on each and
 * what it paid, shown to the friend once they have finished that photo.
 *
 * The link carries the game's seed (which picks each photo's names), the five photos and the
 * sender's play on each: `1r`/`1w` and `2r`/`2w` for a run that stopped at the continent or the
 * country (right, so banked, or wrong), and `p` with the pin's distance in tenths of a kilometre
 * for a run that went all the way, e.g.
 * `/push-your-luck?challenge=2147483648_wm077.wm003.wm104.wh012.wm150_1r.2w.p1234.2r.p87`. The
 * points to beat are never carried: each photo's are worked out from its play (`luckPoints`), and
 * a pin's rightness from its distance, so a link can't claim a pot its answers didn't win. It
 * names no place and no pin. Nothing is stored: the challenge lives in the address.
 */

import { formatDistance, formatPoints } from "@/lib/geo";
import { rowWinner, type HeadToHead } from "@/lib/headToHead";
import type { Units } from "@/lib/units";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import {
  LUCK_PHOTOS,
  LUCK_PHOTO_MAX,
  PIN_KM,
  luckPoints,
  luckTotals,
  type LuckPlay,
  type LuckResult,
} from "./pushLuck";

export const LUCK_CHALLENGE_PARAM = "challenge";

/** No two places on Earth are more than half its circumference apart, in tenths of a km. */
const MAX_TENTHS = 200_500;

export interface LuckChallenge {
  /** The seed the sender's game was dealt from, which picks each photo's four names. */
  seed: number;
  /** The five photos, in the order the sender was shown them. */
  ids: string[];
  plays: LuckPlay[];
}

export type LuckChallengeParse =
  | { ok: true; challenge: LuckChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const SEED = /^(0|[1-9][0-9]{0,9})$/;
const PLAY = /^([12][rw]|p(0|[1-9][0-9]{0,5}))$/;

function encodePlay(play: LuckPlay): string {
  if (play.went === 3) return `p${Math.min(MAX_TENTHS, Math.round((play.km ?? 0) * 10))}`;
  return `${play.went}${play.right ? "r" : "w"}`;
}

function decodePlay(text: string): LuckPlay | null {
  if (text[0] === "p") {
    const tenths = Number(text.slice(1));
    if (tenths > MAX_TENTHS) return null;
    const km = tenths / 10;
    return { went: 3, right: km <= PIN_KM, km };
  }
  return { went: Number(text[0]) as 1 | 2, right: text[1] === "r", km: null };
}

export function encodeLuckChallenge(c: LuckChallenge): string {
  return [String(c.seed), c.ids.join("."), c.plays.map(encodePlay).join(".")].join("_");
}

/**
 * Read a `?challenge=` value: a seed, five different photos the game deals and a play on each,
 * a pin no further than half the Earth's circumference.
 */
export function parseLuckChallenge(value: string, dealt: readonly string[]): LuckChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 3) return malformed;
  const [seedPart, idsPart, playsPart] = parts as [string, string, string];
  const ids = idsPart.split(".");
  const texts = playsPart.split(".");
  if (
    !SEED.test(seedPart) ||
    Number(seedPart) >= 2 ** 32 ||
    ids.length !== LUCK_PHOTOS ||
    !ids.every((id) => ID.test(id)) ||
    new Set(ids).size !== ids.length ||
    texts.length !== LUCK_PHOTOS ||
    !texts.every((t) => PLAY.test(t))
  ) {
    return malformed;
  }
  const plays = texts.map(decodePlay);
  if (!plays.every((p) => p !== null)) return malformed;
  const deck = new Set(dealt);
  if (!ids.every((id) => deck.has(id))) return { ok: false, reason: "missing" };
  return { ok: true, challenge: { seed: Number(seedPart), ids, plays: plays as LuckPlay[] } };
}

/** The challenge a whole game makes: its seed, photos and each play, pins to a tenth of a km. */
export function luckChallengeFrom(seed: number, results: readonly LuckResult[]): LuckChallenge {
  return {
    seed,
    ids: results.map((r) => r.id),
    plays: results.map((r) => decodePlay(encodePlay(r.play))!),
  };
}

/** The page's address with only the challenge in its query. */
export function luckChallengeUrl(href: string, c: LuckChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${LUCK_CHALLENGE_PARAM}=${encodeLuckChallenge(c)}`;
}

/** The sender's points over the photos before `upTo` (all five by default). */
export function luckChallengeScore(c: LuckChallenge, upTo = c.plays.length): number {
  return c.plays.slice(0, upTo).reduce((sum, p) => sum + luckPoints(p), 0);
}

/**
 * The sender's run on one photo, in a few words: "banked 1,000", "lost the pot at the country",
 * "pinned 120 km away, +7,600", "pinned 1,450 km away, lost the pot".
 */
export function luckFriendWords(play: LuckPlay, units: Units): string {
  if (play.went === 3 && play.km !== null) {
    const pinned = `pinned ${formatDistance(play.km, units)} away`;
    return play.right ? `${pinned}, +${formatPoints(luckPoints(play))}` : `${pinned}, lost the pot`;
  }
  if (play.right) return `banked ${formatPoints(luckPoints(play))}`;
  return `lost the pot at the ${play.went === 1 ? "continent" : "country"}`;
}

/** How a whole game did against the challenge it answered. */
export function luckChallengeOutcome(
  results: readonly LuckResult[],
  c: LuckChallenge,
): ChallengeOutcome {
  return challengeOutcome(luckTotals(results).you, luckChallengeScore(c));
}

/**
 * The message that goes with the link: the points, and when the game was itself a challenge, how
 * it went against the friend's. Numbers only, so it names no place.
 */
export function luckChallengeText(
  seed: number,
  results: readonly LuckResult[],
  href: string,
  answering?: LuckChallenge,
): string {
  const lines = [
    `Whereabout · Push your luck: ${formatPoints(luckTotals(results).you)} of ${formatPoints(results.length * LUCK_PHOTO_MAX)} points, banking or going on.`,
  ];
  if (answering) {
    const theirs = formatPoints(luckChallengeScore(answering));
    const outcome = luckChallengeOutcome(results, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to push it.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same five photos: how far will you push your luck?");
  }
  lines.push(luckChallengeUrl(href, luckChallengeFrom(seed, results)));
  return lines.join("\n");
}

/** "You beat your friend's 12,000 by 1,500.", from the finished game and the challenge. */
export function luckChallengeLine(results: readonly LuckResult[], c: LuckChallenge): string {
  const you = luckTotals(results).you;
  const theirs = luckChallengeScore(c);
  const outcome = challengeOutcome(you, theirs);
  if (outcome === "won") {
    return `You beat your friend's ${formatPoints(theirs)} by ${formatPoints(you - theirs)}.`;
  }
  if (outcome === "lost") {
    return `Your friend's ${formatPoints(theirs)} wins, by ${formatPoints(theirs - you)}.`;
  }
  return `A dead heat: you both scored ${formatPoints(you)}.`;
}

/** "3,000 · banked", "0 · lost", "7,600 · pin": a row's points and how far it went. */
function playCell(play: LuckPlay): string {
  const how = !play.right ? "lost" : play.went === 3 ? "pin" : "banked";
  return `${formatPoints(luckPoints(play))} · ${how}`;
}

/**
 * The head-to-head of a Push your luck challenge: each side's points on each photo and how far it
 * went, never the photo, its place or a pin. More points take a photo, and the game.
 */
export function luckHeadToHead(
  results: readonly LuckResult[],
  c: LuckChallenge,
  url: string,
): HeadToHead {
  const you = luckTotals(results).you;
  const theirs = luckChallengeScore(c);
  return {
    game: "Push your luck",
    youTotal: `${formatPoints(you)} pts`,
    friendTotal: `${formatPoints(theirs)} pts`,
    outcome: challengeOutcome(you, theirs),
    rows: results.map((r, i) => {
      const them = c.plays[i]!;
      return {
        label: `Photo ${i + 1}`,
        you: playCell(r.play),
        friend: playCell(them),
        winner: rowWinner(r.points, luckPoints(them)),
      };
    }),
    url,
  };
}
