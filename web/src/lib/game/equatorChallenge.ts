/**
 * Challenge a friend to How far from the equator?: a link that deals a friend the very same six
 * photos, in the same order, with the sender's band of latitude on each, shown to the friend once
 * they have made their own call.
 *
 * The link names the six photos and the sender's six calls as a digit a photo, 1 for the tropics to
 * 4 for the high latitudes (the same digits that make the call from the keyboard), e.g.
 * `/equator?challenge=wm077.wm003.wm104.wh012.wm150.wm021_312441`. The score to beat is never
 * carried: it is worked out from those calls against each photo's own latitude in the page's
 * `EquatorMap`, so a link can't claim a score its calls didn't earn. The link names no place; a
 * friend who decodes the digits learns only what the sender guessed. Nothing is stored: the
 * challenge lives in the address.
 */

import { rowWinner, type HeadToHead } from "@/lib/headToHead";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import {
  EQUATOR_PHOTOS,
  LAT_BANDS,
  LAT_NAME,
  equatorTotals,
  latBand,
  type EquatorMap,
  type EquatorResult,
  type LatBand,
} from "./equator";

export const EQUATOR_CHALLENGE_PARAM = "challenge";

export interface EquatorChallenge {
  /** The game's six photos, in the order the sender was shown them. */
  ids: string[];
  /** The sender's band on each, in the same order. */
  calls: LatBand[];
}

export type EquatorChallengeParse =
  | { ok: true; challenge: EquatorChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const CALLS = new RegExp(`^[1-${LAT_BANDS.length}]{${EQUATOR_PHOTOS}}$`);

export function encodeEquatorChallenge(c: EquatorChallenge): string {
  return `${c.ids.join(".")}_${c.calls.map((b) => LAT_BANDS.indexOf(b) + 1).join("")}`;
}

/**
 * Read a `?challenge=` value: six different photos the game can deal (an own key of the page's
 * `EquatorMap`) and a band from 1 to 4 on each. A photo no longer in the map is "missing".
 */
export function parseEquatorChallenge(value: string, equator: EquatorMap): EquatorChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 2) return malformed;
  const [idPart, callPart] = parts as [string, string];
  const ids = idPart.split(".");
  if (
    ids.length !== EQUATOR_PHOTOS ||
    !ids.every((id) => ID.test(id)) ||
    new Set(ids).size !== ids.length ||
    !CALLS.test(callPart)
  ) {
    return malformed;
  }
  if (!ids.every((id) => Object.hasOwn(equator, id))) return { ok: false, reason: "missing" };
  return {
    ok: true,
    challenge: { ids, calls: [...callPart].map((d) => LAT_BANDS[Number(d) - 1]!) },
  };
}

/** The challenge a whole game makes: its photos and your band on each. */
export function equatorChallengeFrom(results: readonly EquatorResult[]): EquatorChallenge {
  return { ids: results.map((r) => r.id), calls: results.map((r) => r.picked) };
}

/** The page's address with only the challenge in its query. */
export function equatorChallengeUrl(href: string, c: EquatorChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${EQUATOR_CHALLENGE_PARAM}=${encodeEquatorChallenge(c)}`;
}

/** The sender's band on the photo at `i`, and whether it was right by the photo's own latitude. */
export function equatorFriendCall(
  c: EquatorChallenge,
  i: number,
  equator: EquatorMap,
): { band: LatBand; correct: boolean } | null {
  const id = c.ids[i];
  const band = c.calls[i];
  const entry = id === undefined ? undefined : equator[id];
  if (band === undefined || entry === undefined) return null;
  return { band, correct: band === latBand(entry.lat) };
}

/** The sender's right calls over the first `played` photos (all six when left out). */
export function equatorChallengeScore(
  c: EquatorChallenge,
  equator: EquatorMap,
  played = c.ids.length,
): number {
  return c.ids.slice(0, played).filter((_, i) => equatorFriendCall(c, i, equator)?.correct).length;
}

/** "Your friend called it the tropics: wrong." */
export function equatorFriendWords(friend: { band: LatBand; correct: boolean }): string {
  const name = LAT_NAME[friend.band].toLowerCase();
  return `Your friend called it the ${name}${friend.correct ? ", and got it." : ": wrong."}`;
}

/** How a whole game did against the challenge it answered. */
export function equatorChallengeOutcome(
  results: readonly EquatorResult[],
  c: EquatorChallenge,
  equator: EquatorMap,
): ChallengeOutcome {
  return challengeOutcome(equatorTotals(results).right, equatorChallengeScore(c, equator));
}

/**
 * The message that goes with the link: the score, Atlas's, and when the game was itself a
 * challenge, how it went against the friend's. Counts only, so it names no place and no band.
 */
export function equatorChallengeText(
  results: readonly EquatorResult[],
  href: string,
  equator: EquatorMap,
  answering?: EquatorChallenge,
): string {
  const { right, atlasRight, atlasPlayed } = equatorTotals(results);
  const atlasPart =
    atlasPlayed > 0 ? ` Atlas got ${atlasRight} of the ${atlasPlayed} it pinned.` : "";
  const lines = [
    `Whereabout · How far from the equator?: I called ${right} of ${results.length} right.${atlasPart}`,
  ];
  if (answering) {
    const theirs = equatorChallengeScore(answering, equator);
    const outcome = equatorChallengeOutcome(results, answering, equator);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to read the sun.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same six photos: tropics, subtropics, mid-latitudes or high latitudes?");
  }
  lines.push(equatorChallengeUrl(href, equatorChallengeFrom(results)));
  return lines.join("\n");
}

/** "You beat your friend's 3 of 6 by 1.", from the finished game and the challenge. */
export function equatorChallengeLine(
  results: readonly EquatorResult[],
  c: EquatorChallenge,
  equator: EquatorMap,
): string {
  const you = equatorTotals(results).right;
  const theirs = equatorChallengeScore(c, equator);
  const of = `${theirs} of ${c.ids.length}`;
  const outcome = challengeOutcome(you, theirs);
  if (outcome === "won") return `You beat your friend's ${of} by ${you - theirs}.`;
  if (outcome === "lost") return `Your friend's ${of} wins, by ${theirs - you}.`;
  return `A dead heat: you both called ${of}.`;
}

/** "✓ Tropics", "✗ High latitudes": a call and whether it was right. */
function callCell(band: LatBand, correct: boolean): string {
  return `${correct ? "✓" : "✗"} ${LAT_NAME[band]}`;
}

/**
 * The head-to-head of a How far from the equator? challenge: each side's band on each photo and whether
 * it was right, never the photo, its place or its latitude. A right call takes a photo; more
 * right calls, the game.
 */
export function equatorHeadToHead(
  results: readonly EquatorResult[],
  c: EquatorChallenge,
  equator: EquatorMap,
  url: string,
): HeadToHead {
  const you = equatorTotals(results).right;
  const theirs = equatorChallengeScore(c, equator);
  return {
    game: "How far from the equator?",
    youTotal: `${you} of ${results.length}`,
    friendTotal: `${theirs} of ${c.ids.length}`,
    outcome: challengeOutcome(you, theirs),
    rows: results.map((r, i) => {
      const them = equatorFriendCall(c, i, equator)!;
      return {
        label: `Photo ${i + 1}`,
        you: callCell(r.picked, r.correct),
        friend: callCell(them.band, them.correct),
        winner: rowWinner(Number(r.correct), Number(them.correct)),
      };
    }),
    url,
  };
}
