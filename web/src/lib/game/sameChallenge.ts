/**
 * Challenge a friend to Same country?: a link that deals a friend the very same eight pairs, each
 * with its two photos on the same sides, and the call the sender made on each, shown to the friend
 * once they have made their own.
 *
 * The link names the sixteen photos in the order they were shown, two to a pair, then the
 * sender's calls as a letter a pair, `s` for same country and `d` for different countries, e.g.
 * `/same-country?challenge=wm077.wm003.wm104.wh012…_sdsddssd`. Whether a pair was one country or
 * two is never carried: it is read back from the catalog's countries, so the right calls to beat
 * are worked out from the calls, and a link can't claim calls it didn't get right. The link names
 * no place and no country. Its letters can be read by anyone who looks at the address, as a
 * friend's calls, not answers. Nothing is stored: the challenge lives in the address.
 */

import { rowWinner, type HeadToHead } from "@/lib/headToHead";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import {
  SAME_PAIRS,
  atlasSameScore,
  sameScore,
  type SameCall,
  type SamePair,
  type SameResult,
} from "./sameCountry";

export const SAME_CHALLENGE_PARAM = "challenge";

export interface SameChallenge {
  /** The game's eight pairs, in the order the sender was shown them, as the catalog places them. */
  pairs: SamePair[];
  /** The sender's call on each pair: true for "same country". */
  calls: SameCall[];
}

export type SameChallengeParse =
  | { ok: true; challenge: SameChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const CALLS = new RegExp(`^[sd]{${SAME_PAIRS}}$`);

export function encodeSameChallenge(c: SameChallenge): string {
  const ids = c.pairs.flatMap((p) => p.ids).join(".");
  return `${ids}_${c.calls.map((call) => (call ? "s" : "d")).join("")}`;
}

/** A pair of photos as the catalog places them: one country or two. */
function pairOf(a: string, b: string, countries: Readonly<Record<string, string>>): SamePair {
  return { ids: [a, b], same: countries[a] === countries[b] };
}

/**
 * Read a `?challenge=` value: sixteen different photos the game deals, two to a pair, and a call
 * on each of the eight pairs. `countries` is the game's pool (photo id → country).
 */
export function parseSameChallenge(
  value: string,
  countries: Readonly<Record<string, string>>,
): SameChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 2) return malformed;
  const ids = parts[0]!.split(".");
  if (
    ids.length !== SAME_PAIRS * 2 ||
    !ids.every((id) => ID.test(id)) ||
    new Set(ids).size !== ids.length ||
    !CALLS.test(parts[1]!)
  ) {
    return malformed;
  }
  if (!ids.every((id) => Object.hasOwn(countries, id))) return { ok: false, reason: "missing" };
  const pairs = Array.from({ length: SAME_PAIRS }, (_, i) =>
    pairOf(ids[2 * i]!, ids[2 * i + 1]!, countries),
  );
  return { ok: true, challenge: { pairs, calls: [...parts[1]!].map((l) => l === "s") } };
}

/** The challenge a whole game makes: its pairs as dealt, and the call made on each. */
export function sameChallengeFrom(
  pairs: readonly SamePair[],
  results: readonly SameResult[],
): SameChallenge {
  return {
    pairs: pairs.map((p) => ({ ids: [p.ids[0], p.ids[1]], same: p.same })),
    calls: results.map((r) => r.call),
  };
}

/** The page's address with only the challenge in its query. */
export function sameChallengeUrl(href: string, c: SameChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${SAME_CHALLENGE_PARAM}=${encodeSameChallenge(c)}`;
}

/** The sender's call on the pair at `i` and whether it was right, or null. */
export function sameFriendCall(
  c: SameChallenge,
  i: number,
): { call: SameCall; correct: boolean } | null {
  const call = c.calls[i];
  const pair = c.pairs[i];
  if (call === undefined || !pair) return null;
  return { call, correct: call === pair.same };
}

/** The sender's right calls over the pairs before `upTo` (all eight by default). */
export function sameChallengeScore(c: SameChallenge, upTo = c.calls.length): number {
  let right = 0;
  for (let i = 0; i < Math.min(upTo, c.calls.length); i++) {
    if (sameFriendCall(c, i)!.correct) right += 1;
  }
  return right;
}

/** "called different countries: right", the sender's call on one pair in a few words. */
export function sameFriendWords(friend: { call: SameCall; correct: boolean }): string {
  return `called ${friend.call ? "same country" : "different countries"}: ${friend.correct ? "right" : "wrong"}`;
}

/** How a whole game did against the challenge it answered. */
export function sameChallengeOutcome(
  results: readonly SameResult[],
  c: SameChallenge,
): ChallengeOutcome {
  return challengeOutcome(sameScore(results), sameChallengeScore(c));
}

/**
 * The message that goes with the link: the right calls, Atlas's, and when the game was itself a
 * challenge, how it went against the friend's. Counts only, so it names no place.
 */
export function sameChallengeText(
  pairs: readonly SamePair[],
  results: readonly SameResult[],
  href: string,
  answering?: SameChallenge,
): string {
  const right = sameScore(results);
  const atlas = atlasSameScore(results);
  const atlasPart =
    atlas.played > 0 ? ` Atlas got ${atlas.right} of the ${atlas.played} it played.` : "";
  const lines = [
    `Whereabout · Same country?: ${right} of ${results.length} pairs right.${atlasPart}`,
  ];
  if (answering) {
    const theirs = sameChallengeScore(answering);
    const outcome = sameChallengeOutcome(results, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to tell them apart.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same eight pairs: one country, or two?");
  }
  lines.push(sameChallengeUrl(href, sameChallengeFrom(pairs, results)));
  return lines.join("\n");
}

/** "You beat your friend's 5 by 2.", from the finished game and the challenge. */
export function sameChallengeLine(results: readonly SameResult[], c: SameChallenge): string {
  const you = sameScore(results);
  const theirs = sameChallengeScore(c);
  const outcome = challengeOutcome(you, theirs);
  if (outcome === "won") return `You beat your friend's ${theirs} by ${you - theirs}.`;
  if (outcome === "lost") return `Your friend's ${theirs} wins, by ${theirs - you}.`;
  return `A dead heat: you both called ${you} right.`;
}

/** "✓ same", "✗ different": a row's call and whether it was right. */
function callCell(call: SameCall, correct: boolean): string {
  return `${correct ? "✓" : "✗"} ${call ? "same" : "different"}`;
}

/**
 * The head-to-head of a Same country? challenge: each side's call on each pair and whether it was
 * right, never the photos or their countries. A right call takes a pair; more right calls, the game.
 */
export function sameHeadToHead(
  results: readonly SameResult[],
  c: SameChallenge,
  url: string,
): HeadToHead {
  const you = sameScore(results);
  const theirs = sameChallengeScore(c);
  return {
    game: "Same country?",
    youTotal: `${you} right`,
    friendTotal: `${theirs} right`,
    outcome: challengeOutcome(you, theirs),
    rows: results.map((r, i) => {
      const them = sameFriendCall(c, i)!;
      return {
        label: `Pair ${i + 1}`,
        you: callCell(r.call, r.correct),
        friend: callCell(them.call, them.correct),
        winner: rowWinner(Number(r.correct), Number(them.correct)),
      };
    }),
    url,
  };
}
