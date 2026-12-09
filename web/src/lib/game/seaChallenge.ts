/**
 * Challenge a friend to How far to the sea?: a link that deals a friend the very same six photos,
 * in the same order, with the sender's band on each, shown to the friend once they have made
 * their own call.
 *
 * The link names the six photos and the sender's six calls as a digit a photo, 1 on the coast to
 * 4 far inland (the same digits that make the call from the keyboard), e.g.
 * `/to-the-sea?challenge=wm077.wm003.wm104.wh012.wm150.wm021_312441`. The score to beat is never
 * carried: it is worked out from those calls against each photo's own distance to the sea in the
 * page's `SeaMap`, so a link can't claim a score its calls didn't earn. The link names no place;
 * a friend who decodes the digits learns only what the sender guessed. Nothing is stored: the
 * challenge lives in the address.
 */

import { rowWinner, type HeadToHead } from "@/lib/headToHead";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import {
  SEA_BANDS,
  SEA_NAME,
  SEA_PHOTOS,
  seaBand,
  seaTotals,
  type SeaBand,
  type SeaMap,
  type SeaResult,
} from "./toTheSea";

export const SEA_CHALLENGE_PARAM = "challenge";

export interface SeaChallenge {
  /** The game's six photos, in the order the sender was shown them. */
  ids: string[];
  /** The sender's band on each, in the same order. */
  calls: SeaBand[];
}

export type SeaChallengeParse =
  | { ok: true; challenge: SeaChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const CALLS = new RegExp(`^[1-${SEA_BANDS.length}]{${SEA_PHOTOS}}$`);

export function encodeSeaChallenge(c: SeaChallenge): string {
  return `${c.ids.join(".")}_${c.calls.map((b) => SEA_BANDS.indexOf(b) + 1).join("")}`;
}

/**
 * Read a `?challenge=` value: six different photos the game can deal (an own key of the page's
 * `SeaMap`) and a band from 1 to 4 on each. A photo no longer in the map is "missing".
 */
export function parseSeaChallenge(value: string, sea: SeaMap): SeaChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 2) return malformed;
  const [idPart, callPart] = parts as [string, string];
  const ids = idPart.split(".");
  if (
    ids.length !== SEA_PHOTOS ||
    !ids.every((id) => ID.test(id)) ||
    new Set(ids).size !== ids.length ||
    !CALLS.test(callPart)
  ) {
    return malformed;
  }
  if (!ids.every((id) => Object.hasOwn(sea, id))) return { ok: false, reason: "missing" };
  return {
    ok: true,
    challenge: { ids, calls: [...callPart].map((d) => SEA_BANDS[Number(d) - 1]!) },
  };
}

/** The challenge a whole game makes: its photos and your band on each. */
export function seaChallengeFrom(results: readonly SeaResult[]): SeaChallenge {
  return { ids: results.map((r) => r.id), calls: results.map((r) => r.picked) };
}

/** The page's address with only the challenge in its query. */
export function seaChallengeUrl(href: string, c: SeaChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${SEA_CHALLENGE_PARAM}=${encodeSeaChallenge(c)}`;
}

/** The sender's band on the photo at `i`, and whether it was right by the photo's own distance. */
export function seaFriendCall(
  c: SeaChallenge,
  i: number,
  sea: SeaMap,
): { band: SeaBand; correct: boolean } | null {
  const id = c.ids[i];
  const band = c.calls[i];
  const entry = id === undefined ? undefined : sea[id];
  if (band === undefined || entry === undefined) return null;
  return { band, correct: band === seaBand(entry.km) };
}

/** The sender's right calls over the first `played` photos (all six when left out). */
export function seaChallengeScore(c: SeaChallenge, sea: SeaMap, played = c.ids.length): number {
  return c.ids.slice(0, played).filter((_, i) => seaFriendCall(c, i, sea)?.correct).length;
}

/** "Your friend called it inland: wrong." */
export function seaFriendWords(friend: { band: SeaBand; correct: boolean }): string {
  const name = SEA_NAME[friend.band].toLowerCase();
  return `Your friend called it ${name}${friend.correct ? ", and got it." : ": wrong."}`;
}

/** How a whole game did against the challenge it answered. */
export function seaChallengeOutcome(
  results: readonly SeaResult[],
  c: SeaChallenge,
  sea: SeaMap,
): ChallengeOutcome {
  return challengeOutcome(seaTotals(results).right, seaChallengeScore(c, sea));
}

/**
 * The message that goes with the link: the score, Atlas's, and when the game was itself a
 * challenge, how it went against the friend's. Counts only, so it names no place and no band.
 */
export function seaChallengeText(
  results: readonly SeaResult[],
  href: string,
  sea: SeaMap,
  answering?: SeaChallenge,
): string {
  const { right, atlasRight, atlasPlayed } = seaTotals(results);
  const atlasPart =
    atlasPlayed > 0 ? ` Atlas got ${atlasRight} of the ${atlasPlayed} it pinned.` : "";
  const lines = [
    `Whereabout · How far to the sea?: I called ${right} of ${results.length} right.${atlasPart}`,
  ];
  if (answering) {
    const theirs = seaChallengeScore(answering, sea);
    const outcome = seaChallengeOutcome(results, answering, sea);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to find the coast.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same six photos: on the coast, near the sea, inland or far inland?");
  }
  lines.push(seaChallengeUrl(href, seaChallengeFrom(results)));
  return lines.join("\n");
}

/** "You beat your friend's 3 of 6 by 1.", from the finished game and the challenge. */
export function seaChallengeLine(
  results: readonly SeaResult[],
  c: SeaChallenge,
  sea: SeaMap,
): string {
  const you = seaTotals(results).right;
  const theirs = seaChallengeScore(c, sea);
  const of = `${theirs} of ${c.ids.length}`;
  const outcome = challengeOutcome(you, theirs);
  if (outcome === "won") return `You beat your friend's ${of} by ${you - theirs}.`;
  if (outcome === "lost") return `Your friend's ${of} wins, by ${theirs - you}.`;
  return `A dead heat: you both called ${of}.`;
}

/** "✓ Inland", "✗ On the coast": a call and whether it was right. */
function callCell(band: SeaBand, correct: boolean): string {
  return `${correct ? "✓" : "✗"} ${SEA_NAME[band]}`;
}

/**
 * The head-to-head of a How far to the sea? challenge: each side's band on each photo and whether
 * it was right, never the photo, its place or its distance. A right call takes a photo; more
 * right calls, the game.
 */
export function seaHeadToHead(
  results: readonly SeaResult[],
  c: SeaChallenge,
  sea: SeaMap,
  url: string,
): HeadToHead {
  const you = seaTotals(results).right;
  const theirs = seaChallengeScore(c, sea);
  return {
    game: "How far to the sea?",
    youTotal: `${you} of ${results.length}`,
    friendTotal: `${theirs} of ${c.ids.length}`,
    outcome: challengeOutcome(you, theirs),
    rows: results.map((r, i) => {
      const them = seaFriendCall(c, i, sea)!;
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
