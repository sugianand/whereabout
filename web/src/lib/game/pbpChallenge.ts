/**
 * Challenge a friend to Photo by photo: a link that deals a friend the very same five countries,
 * each with the same four photos in the same order and the same four names, with how many photos
 * the sender took on each and whether their name was right, shown to the friend once they have
 * named that country.
 *
 * The link carries the game's seed (which picks each country's four names, `pbpOptions`), the
 * twenty photos in order, four a country, and the sender's play on each country as the photos out
 * and `r` (right) or `w` (wrong), e.g.
 * `/photo-by-photo?challenge=2147483648_wm1.wm2.wm3.wm4.…_2r.1r.4w.3r.1r`. It names no country:
 * each country is worked out from its photos, which must all be one country's photos the game
 * deals. The points to beat are never carried: each country's are worked out from the photos out
 * and right or wrong (`pbpPoints`), so a link can't claim points its names didn't earn. Nothing is
 * stored: the challenge lives in the address.
 */

import { rowWinner, type HeadToHead } from "@/lib/headToHead";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import {
  PBP_COUNTRIES,
  PBP_PHOTOS,
  pbpPoints,
  pbpTotals,
  photosWord,
  type PbpResult,
  type PbpRound,
} from "./photoByPhoto";

export const PBP_CHALLENGE_PARAM = "challenge";

/** The sender's play on one country: how many photos were out, and whether the name was right. */
export interface PbpFriendPlay {
  shown: number;
  right: boolean;
}

export interface PbpChallenge {
  /** The seed the sender's game was dealt from, which picks each country's four names. */
  seed: number;
  /** The countries and photos, in the order the sender was shown them. */
  rounds: PbpRound[];
  plays: PbpFriendPlay[];
}

export type PbpChallengeParse =
  | { ok: true; challenge: PbpChallenge }
  /** "malformed": not a challenge link at all; "missing": its photos aren't dealt that way now. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const SEED = /^(0|[1-9][0-9]{0,9})$/;
const PLAY = /^[1-4][rw]$/;

export function encodePbpChallenge(c: PbpChallenge): string {
  return [
    String(c.seed),
    c.rounds.flatMap((r) => r.ids).join("."),
    c.plays.map((p) => `${p.shown}${p.right ? "r" : "w"}`).join("."),
  ].join("_");
}

/**
 * Read a `?challenge=` value: a seed, twenty different photos and five plays. Each run of four
 * photos must be four of one country's photos the game deals (`countries`), no country twice.
 */
export function parsePbpChallenge(
  value: string,
  countries: Readonly<Record<string, readonly string[]>>,
): PbpChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 3) return malformed;
  const [seedPart, idsPart, playsPart] = parts as [string, string, string];
  const ids = idsPart.split(".");
  const plays = playsPart.split(".");
  if (
    !SEED.test(seedPart) ||
    Number(seedPart) >= 2 ** 32 ||
    ids.length !== PBP_COUNTRIES * PBP_PHOTOS ||
    !ids.every((id) => ID.test(id)) ||
    new Set(ids).size !== ids.length ||
    plays.length !== PBP_COUNTRIES ||
    !plays.every((p) => PLAY.test(p))
  ) {
    return malformed;
  }
  const countryOf = new Map<string, string>();
  for (const [country, photos] of Object.entries(countries)) {
    for (const id of photos) countryOf.set(id, country);
  }
  const rounds: PbpRound[] = [];
  for (let i = 0; i < PBP_COUNTRIES; i++) {
    const group = ids.slice(i * PBP_PHOTOS, (i + 1) * PBP_PHOTOS);
    const country = countryOf.get(group[0]!);
    if (!country || !group.every((id) => countryOf.get(id) === country)) {
      return { ok: false, reason: "missing" };
    }
    if (rounds.some((r) => r.country === country)) return malformed;
    rounds.push({ country, ids: group });
  }
  return {
    ok: true,
    challenge: {
      seed: Number(seedPart),
      rounds,
      plays: plays.map((p) => ({ shown: Number(p[0]), right: p[1] === "r" })),
    },
  };
}

/** The challenge a whole game makes: its seed, countries and photos, and each play. */
export function pbpChallengeFrom(
  seed: number,
  rounds: readonly PbpRound[],
  results: readonly PbpResult[],
): PbpChallenge {
  return {
    seed,
    rounds: rounds.map((r) => ({ country: r.country, ids: [...r.ids] })),
    plays: results.map((r) => ({ shown: r.shown, right: r.picked === r.country })),
  };
}

/** The page's address with only the challenge in its query. */
export function pbpChallengeUrl(href: string, c: PbpChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${PBP_CHALLENGE_PARAM}=${encodePbpChallenge(c)}`;
}

/** The sender's points on the country at `i`. */
export function pbpFriendPoints(c: PbpChallenge, i: number): number {
  const play = c.plays[i];
  return play ? pbpPoints(play.shown, play.right) : 0;
}

/** The sender's points over the countries before `upTo` (all five by default). */
export function pbpChallengeScore(c: PbpChallenge, upTo = c.plays.length): number {
  let sum = 0;
  for (let i = 0; i < Math.min(upTo, c.plays.length); i++) sum += pbpFriendPoints(c, i);
  return sum;
}

/** "right after 2 photos, +3", "wrong after 1 photo, 0": one country of the sender's. */
export function pbpFriendWords(play: PbpFriendPlay): string {
  const points = pbpPoints(play.shown, play.right);
  return play.right
    ? `right after ${photosWord(play.shown)}, +${points}`
    : `wrong after ${photosWord(play.shown)}, 0`;
}

/** How a whole game did against the challenge it answered. */
export function pbpChallengeOutcome(
  results: readonly PbpResult[],
  c: PbpChallenge,
): ChallengeOutcome {
  return challengeOutcome(pbpTotals(results).you, pbpChallengeScore(c));
}

/**
 * The message that goes with the link: the points, and when the game was itself a challenge, how
 * it went against the friend's. Numbers only, so it names no country.
 */
export function pbpChallengeText(
  seed: number,
  rounds: readonly PbpRound[],
  results: readonly PbpResult[],
  href: string,
  answering?: PbpChallenge,
): string {
  const { you } = pbpTotals(results);
  const lines = [
    `Whereabout · Photo by photo: ${you} of ${results.length * PBP_PHOTOS} points naming countries a photo at a time.`,
  ];
  if (answering) {
    const theirs = pbpChallengeScore(answering);
    const outcome = pbpChallengeOutcome(results, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to name them.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same five countries, same photos: how early can you name them?");
  }
  lines.push(pbpChallengeUrl(href, pbpChallengeFrom(seed, rounds, results)));
  return lines.join("\n");
}

/** "You beat your friend's 12 by 3.", from the finished game and the challenge. */
export function pbpChallengeLine(results: readonly PbpResult[], c: PbpChallenge): string {
  const you = pbpTotals(results).you;
  const theirs = pbpChallengeScore(c);
  const outcome = challengeOutcome(you, theirs);
  if (outcome === "won") return `You beat your friend's ${theirs} by ${you - theirs}.`;
  if (outcome === "lost") return `Your friend's ${theirs} wins, by ${theirs - you}.`;
  return `A dead heat: you both scored ${you}.`;
}

/** "+3 · 2 photos", "0 · wrong": a row's points and the photos it took. */
function playCell(play: PbpFriendPlay): string {
  return play.right
    ? `+${pbpPoints(play.shown, true)} · ${photosWord(play.shown)}`
    : `0 · wrong after ${play.shown}`;
}

/**
 * The head-to-head of a Photo by photo challenge: each side's points on each country and the
 * photos it took, never the country or a place. More points take a country, and the game.
 */
export function pbpHeadToHead(
  results: readonly PbpResult[],
  c: PbpChallenge,
  url: string,
): HeadToHead {
  const you = pbpTotals(results).you;
  const theirs = pbpChallengeScore(c);
  return {
    game: "Photo by photo",
    youTotal: `${you} pts`,
    friendTotal: `${theirs} pts`,
    outcome: challengeOutcome(you, theirs),
    rows: results.map((r, i) => {
      const them = c.plays[i]!;
      const mine = { shown: r.shown, right: r.picked === r.country };
      return {
        label: `Country ${i + 1}`,
        you: playCell(mine),
        friend: playCell(them),
        winner: rowWinner(r.points, pbpPoints(them.shown, them.right)),
      };
    }),
    url,
  };
}
