/**
 * Challenge a friend to Four corners: a link that deals a friend the very same run, photo for
 * photo, with the run the sender made to beat and the photo it ended on.
 *
 * The link has East or west?'s shape (src/lib/game/ewChallenge.ts): the photos the sender was
 * shown, up to and including the one that ended the run, the run's seed and its streak, e.g.
 * `/four-corners?challenge=wm077.wm003.wm104_1z141z3_2`. The friend plays those photos first and,
 * past the sender's miss, the rest of the seed's deal (`dealFourCorners`), so a run is never cut
 * short at the number to beat.
 *
 * Every call before the miss was right, so each answer can show what the sender called once the
 * friend has called it. The miss could have been any of three wrong quarters, and the link doesn't
 * say which: the answer says only that it was wrong. The link carries ids and counts only, never a
 * place or a quarter; nothing is stored.
 *
 * A long run would make a long address, so a link names at most `FC_CHALLENGE_PHOTOS`; a run past
 * that carries its first photos and the streak, with no miss to show.
 */

import { runHeadToHead, type HeadToHead } from "@/lib/headToHead";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import {
  CORNER_NAME,
  dealFourCorners,
  fourCornersTotals,
  type Corner,
  type FourCornersMap,
  type FourCornersResult,
} from "./fourCorners";

export const FC_CHALLENGE_PARAM = "challenge";

/** The most photos a link names, so the address stays one people can send. */
export const FC_CHALLENGE_PHOTOS = 60;

export interface FcChallenge {
  /** The photos the sender was shown, in order: the one that ended the run last, if it fits. */
  ids: string[];
  /** The seed the run was dealt from: it deals the rest for a friend who gets further. */
  seed: number;
  /** The sender's streak: quarters called right in a row. */
  streak: number;
}

export type FcChallengeParse =
  | { ok: true; challenge: FcChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const SEED = /^[0-9a-z]{1,7}$/;
const COUNT = /^\d{1,4}$/;

export function encodeFcChallenge(c: FcChallenge): string {
  return `${c.ids.join(".")}_${c.seed.toString(36)}_${c.streak}`;
}

/** True when the link shows the photo that ended the sender's run: its last one. */
export function fcEndsOnMiss(c: FcChallenge): boolean {
  return c.streak === c.ids.length - 1;
}

/**
 * Read a `?challenge=` value: one to `FC_CHALLENGE_PHOTOS` different photos Four corners can
 * deal, a seed that fits in 32 bits, and a streak those photos could give: one short of them (the
 * last was the miss), all of them (the run called every photo), or, from a full link, more.
 */
export function parseFcChallenge(value: string, map: FourCornersMap): FcChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 3) return malformed;
  const [idPart, seedPart, streakPart] = parts as [string, string, string];
  const ids = idPart.split(".");
  if (
    ids.length > FC_CHALLENGE_PHOTOS ||
    !ids.every((id) => ID.test(id)) ||
    new Set(ids).size !== ids.length ||
    !SEED.test(seedPart) ||
    !COUNT.test(streakPart)
  ) {
    return malformed;
  }
  const seed = parseInt(seedPart, 36);
  const streak = Number(streakPart);
  const fits =
    streak === ids.length - 1 ||
    streak === ids.length ||
    (ids.length === FC_CHALLENGE_PHOTOS && streak >= ids.length);
  if (seed >= 2 ** 32 || !fits) return malformed;
  if (!ids.every((id) => Object.hasOwn(map, id))) return { ok: false, reason: "missing" };
  return { ok: true, challenge: { ids, seed, streak } };
}

/**
 * The friend's run: the sender's photos first, as they were shown, then the rest of the seed's
 * deal, for a friend who gets further.
 */
export function fcChallengeOrder(c: FcChallenge, map: FourCornersMap): string[] {
  const named = new Set(c.ids);
  return [...c.ids, ...dealFourCorners(map, c.seed).filter((id) => !named.has(id))];
}

/** The challenge a finished run makes: the photos it showed, its seed and its streak. */
export function fcChallengeFrom(seed: number, results: readonly FourCornersResult[]): FcChallenge {
  return {
    ids: results.slice(0, FC_CHALLENGE_PHOTOS).map((r) => r.id),
    seed,
    streak: fourCornersTotals(results).streak,
  };
}

/** The page's address with only the challenge in its query. */
export function fcChallengeUrl(href: string, c: FcChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${FC_CHALLENGE_PARAM}=${encodeFcChallenge(c)}`;
}

/** "1 in a row", "4 in a row". */
const inARow = (n: number) => `${n} in a row`;

/**
 * What the sender did on the photo at `i` of the run, whose quarter is `truth`: called it right,
 * missed it where their run ended, or nothing past it.
 */
export function fcFriendWords(c: FcChallenge, i: number, truth: Corner): string {
  if (i < c.streak) return `Your friend called it ${CORNER_NAME[truth].toLowerCase()}, and got it.`;
  if (fcEndsOnMiss(c) && i === c.streak) {
    return `Your friend called this one wrong. Their run ended here, at ${inARow(c.streak)}.`;
  }
  return `You're past your friend's ${inARow(c.streak)}.`;
}

/** How a finished run did against the challenge it answered. */
export function fcChallengeOutcome(streak: number, c: FcChallenge): ChallengeOutcome {
  return challengeOutcome(streak, c.streak);
}

/** "You beat your friend's 3 in a row by 2.", from the finished streak and the challenge. */
export function fcChallengeLine(streak: number, c: FcChallenge): string {
  const gap = Math.abs(streak - c.streak);
  const outcome = fcChallengeOutcome(streak, c);
  if (outcome === "won") return `You beat your friend's ${inARow(c.streak)} by ${gap}.`;
  if (outcome === "lost") return `Your friend's ${inARow(c.streak)} wins, by ${gap}.`;
  return `A dead heat: you both called ${inARow(c.streak)}.`;
}

/**
 * The message that goes with the link: the run, Atlas's tally, and when the run was itself a
 * challenge, how it went against the friend's. Counts only, so it names no place and no quarter.
 */
export function fcChallengeText(
  seed: number,
  results: readonly FourCornersResult[],
  href: string,
  answering?: FcChallenge,
): string {
  const { streak, atlasRight, atlasPlayed } = fourCornersTotals(results);
  const atlasPart =
    atlasPlayed > 0 ? ` Atlas got ${atlasRight} of the ${atlasPlayed} it pinned.` : "";
  const lines = [`Whereabout · Four corners: I called ${inARow(streak)}.${atlasPart}`];
  if (answering) {
    const outcome = fcChallengeOutcome(streak, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${answering.streak}. Your turn to find the quarter.`
        : outcome === "lost"
          ? `Your ${answering.streak} wins this time. Try the run again?`
          : "We tied. Play it again to break it?",
    );
  } else {
    lines.push("Same photos, same order: each one's quarter of the globe, until your first miss.");
  }
  lines.push(fcChallengeUrl(href, fcChallengeFrom(seed, results)));
  return lines.join("\n");
}

/**
 * The head-to-head of a Four corners challenge: both runs photo by photo, right, wrong or not
 * reached, never a photo, a place or a quarter. The longer streak takes it.
 */
export function fcHeadToHead(
  results: readonly FourCornersResult[],
  c: FcChallenge,
  url: string,
): HeadToHead {
  const { streak } = fourCornersTotals(results);
  return runHeadToHead(
    "Four corners",
    { one: "Photo", many: "Photos" },
    { streak, missed: results.length > streak },
    { streak: c.streak, missed: fcEndsOnMiss(c) },
    url,
  );
}
