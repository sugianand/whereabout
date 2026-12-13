/**
 * Challenge a friend to East or west?: a link that deals a friend the very same run, photo for
 * photo, with the run the sender made to beat and the photo it ended on.
 *
 * The link has Further North's shape (src/lib/game/northChallenge.ts): the photos the sender was
 * shown, up to and including the one that ended the run, the run's seed and its streak, e.g.
 * `/east-or-west?challenge=wm077.wm003.wm104_1z141z3_2`. The friend plays those photos first
 * and, past the sender's miss, the rest of the seed's deal (`dealEastWest`), so a run is never
 * cut short at the number to beat.
 *
 * The sender's calls need no more in the link: every call before the miss was right, and the miss
 * was the other side, so each answer can show what the sender called once the friend has called
 * it. The link carries ids and counts only, never a place or a longitude; nothing is stored.
 *
 * A long run would make a long address, so a link names at most `EW_CHALLENGE_PHOTOS`; a run
 * past that carries its first photos and the streak, with no miss to show.
 */

import { runHeadToHead, type HeadToHead } from "@/lib/headToHead";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import {
  MERIDIAN_SIDE_NAME,
  dealEastWest,
  eastWestTotals,
  type MeridianSide,
  type EastWestMap,
  type EastWestResult,
} from "./eastWest";

export const EW_CHALLENGE_PARAM = "challenge";

/** The most photos a link names, so the address stays one people can send. */
export const EW_CHALLENGE_PHOTOS = 60;

export interface EwChallenge {
  /** The photos the sender was shown, in order: the one that ended the run last, if it fits. */
  ids: string[];
  /** The seed the run was dealt from: it deals the rest for a friend who gets further. */
  seed: number;
  /** The sender's streak: sides called right in a row. */
  streak: number;
}

export type EwChallengeParse =
  | { ok: true; challenge: EwChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const SEED = /^[0-9a-z]{1,7}$/;
const COUNT = /^\d{1,4}$/;

export function encodeEwChallenge(c: EwChallenge): string {
  return `${c.ids.join(".")}_${c.seed.toString(36)}_${c.streak}`;
}

/** True when the link shows the photo that ended the sender's run: its last one. */
export function ewEndsOnMiss(c: EwChallenge): boolean {
  return c.streak === c.ids.length - 1;
}

/**
 * Read a `?challenge=` value: one to `EW_CHALLENGE_PHOTOS` different photos East or west? can
 * deal, a seed that fits in 32 bits, and a streak those photos could give: one short of them (the
 * last was the miss), all of them (the run called every photo), or, from a full link, more.
 */
export function parseEwChallenge(value: string, map: EastWestMap): EwChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 3) return malformed;
  const [idPart, seedPart, streakPart] = parts as [string, string, string];
  const ids = idPart.split(".");
  if (
    ids.length > EW_CHALLENGE_PHOTOS ||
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
    (ids.length === EW_CHALLENGE_PHOTOS && streak >= ids.length);
  if (seed >= 2 ** 32 || !fits) return malformed;
  if (!ids.every((id) => Object.hasOwn(map, id))) return { ok: false, reason: "missing" };
  return { ok: true, challenge: { ids, seed, streak } };
}

/**
 * The friend's run: the sender's photos first, as they were shown, then the rest of the seed's
 * deal, for a friend who gets further.
 */
export function ewChallengeOrder(c: EwChallenge, map: EastWestMap): string[] {
  const named = new Set(c.ids);
  return [...c.ids, ...dealEastWest(map, c.seed).filter((id) => !named.has(id))];
}

/** The challenge a finished run makes: the photos it showed, its seed and its streak. */
export function ewChallengeFrom(seed: number, results: readonly EastWestResult[]): EwChallenge {
  return {
    ids: results.slice(0, EW_CHALLENGE_PHOTOS).map((r) => r.id),
    seed,
    streak: eastWestTotals(results).streak,
  };
}

/** The page's address with only the challenge in its query. */
export function ewChallengeUrl(href: string, c: EwChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${EW_CHALLENGE_PARAM}=${encodeEwChallenge(c)}`;
}

/** "1 in a row", "4 in a row". */
const inARow = (n: number) => `${n} in a row`;

/**
 * What the sender did on the photo at `i` of the run, whose side is `truth`: called it right, the
 * other side where their run ended, or nothing past it.
 */
export function ewFriendWords(c: EwChallenge, i: number, truth: MeridianSide): string {
  if (i < c.streak) return `Your friend called it ${truth}, and got it.`;
  if (ewEndsOnMiss(c) && i === c.streak) {
    const wrong = MERIDIAN_SIDE_NAME[truth === "east" ? "west" : "east"].toLowerCase();
    return `Your friend called it ${wrong}: wrong. Their run ended here, at ${inARow(c.streak)}.`;
  }
  return `You're past your friend's ${inARow(c.streak)}.`;
}

/** How a finished run did against the challenge it answered. */
export function ewChallengeOutcome(streak: number, c: EwChallenge): ChallengeOutcome {
  return challengeOutcome(streak, c.streak);
}

/** "You beat your friend's 3 in a row by 2.", from the finished streak and the challenge. */
export function ewChallengeLine(streak: number, c: EwChallenge): string {
  const gap = Math.abs(streak - c.streak);
  const outcome = ewChallengeOutcome(streak, c);
  if (outcome === "won") return `You beat your friend's ${inARow(c.streak)} by ${gap}.`;
  if (outcome === "lost") return `Your friend's ${inARow(c.streak)} wins, by ${gap}.`;
  return `A dead heat: you both called ${inARow(c.streak)}.`;
}

/**
 * The message that goes with the link: the run, Atlas's tally, and when the run was itself a
 * challenge, how it went against the friend's. Counts only, so it names no place and no side.
 */
export function ewChallengeText(
  seed: number,
  results: readonly EastWestResult[],
  href: string,
  answering?: EwChallenge,
): string {
  const { streak, atlasRight, atlasPlayed } = eastWestTotals(results);
  const atlasPart =
    atlasPlayed > 0 ? ` Atlas got ${atlasRight} of the ${atlasPlayed} it pinned.` : "";
  const lines = [`Whereabout · East or west?: I called ${inARow(streak)}.${atlasPart}`];
  if (answering) {
    const outcome = ewChallengeOutcome(streak, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${answering.streak}. Your turn to find Greenwich.`
        : outcome === "lost"
          ? `Your ${answering.streak} wins this time. Try the run again?`
          : "We tied. Play it again to break it?",
    );
  } else {
    lines.push("Same photos, same order: east or west of Greenwich, until your first miss.");
  }
  lines.push(ewChallengeUrl(href, ewChallengeFrom(seed, results)));
  return lines.join("\n");
}

/**
 * The head-to-head of a East or west? challenge: both runs photo by photo, right, wrong or not
 * reached, never a photo, a place or a side. The longer streak takes it.
 */
export function ewHeadToHead(
  results: readonly EastWestResult[],
  c: EwChallenge,
  url: string,
): HeadToHead {
  const { streak } = eastWestTotals(results);
  return runHeadToHead(
    "East or west?",
    { one: "Photo", many: "Photos" },
    { streak, missed: results.length > streak },
    { streak: c.streak, missed: ewEndsOnMiss(c) },
    url,
  );
}
