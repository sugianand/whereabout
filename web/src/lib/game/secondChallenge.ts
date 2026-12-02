/**
 * Challenge a friend to Second opinion: a link that deals a friend the very same five photos, in
 * the same order, with whether the sender kept Atlas's pin or moved it and how far their pin
 * landed from the real place, shown to the friend once they have answered that photo.
 *
 * The link names the five photos and the sender's pin on each: its distance from the real place
 * in tenths of a kilometre, with a `k` in front when it was Atlas's own pin, kept, e.g.
 * `/second-opinion?challenge=wm077.wm003.wm104.wh012.wm150_k3201.88.k17304.0.44102`. Tenths keep
 * the points the friend sees within a point of the sender's own. The points to beat are never
 * carried: each photo's are worked out from its distance on the main game's curve
 * (`scoreDistance`), so a link can't claim points its pins didn't earn. The link names no place
 * and no pin, only distances, so it spoils nothing. Nothing is stored: the challenge lives in the
 * address.
 */

import { formatDistance, formatPoints, scoreDistance } from "@/lib/geo";
import { rowWinner, type HeadToHead } from "@/lib/headToHead";
import type { Units } from "@/lib/units";

import { challengeOutcome, type ChallengeOutcome } from "./challenge";
import { LEVEL_KM, SECOND_PHOTOS, secondTotals, type SecondRound } from "./secondOpinion";

export const SECOND_CHALLENGE_PARAM = "challenge";

/** No two places on Earth are more than half its circumference apart, in tenths of a km. */
const MAX_TENTHS = 200_500;

/** The sender's pin on one photo. */
export interface SecondPlay {
  /** Whether it was Atlas's own pin, kept. */
  kept: boolean;
  /** Its distance from the real place, in tenths of a kilometre. */
  tenths: number;
}

export interface SecondChallenge {
  /** The game's five photos, in the order the sender was shown them. */
  ids: string[];
  plays: SecondPlay[];
}

export type SecondChallengeParse =
  | { ok: true; challenge: SecondChallenge }
  /** "malformed": not a challenge link at all; "missing": some photos aren't dealt any more. */
  | { ok: false; reason: "malformed" | "missing" };

const ID = /^[A-Za-z0-9-]{1,32}$/;
const PLAY = /^k?(0|[1-9][0-9]{0,5})$/;

function encodePlay(play: SecondPlay): string {
  return `${play.kept ? "k" : ""}${play.tenths}`;
}

export function encodeSecondChallenge(c: SecondChallenge): string {
  return `${c.ids.join(".")}_${c.plays.map(encodePlay).join(".")}`;
}

/**
 * Read a `?challenge=` value: five different photos the game deals and a pin for each, a whole
 * number of tenths of a kilometre no more than half the Earth's circumference, kept or not.
 */
export function parseSecondChallenge(
  value: string,
  dealt: readonly string[],
): SecondChallengeParse {
  const malformed = { ok: false, reason: "malformed" } as const;
  const parts = value.split("_");
  if (parts.length !== 2) return malformed;
  const ids = parts[0]!.split(".");
  const texts = parts[1]!.split(".");
  if (
    ids.length !== SECOND_PHOTOS ||
    !ids.every((id) => ID.test(id)) ||
    new Set(ids).size !== ids.length ||
    texts.length !== SECOND_PHOTOS ||
    !texts.every((t) => PLAY.test(t))
  ) {
    return malformed;
  }
  const plays = texts.map((t) => {
    const kept = t.startsWith("k");
    return { kept, tenths: Number(kept ? t.slice(1) : t) };
  });
  if (!plays.every((p) => p.tenths <= MAX_TENTHS)) return malformed;
  const deck = new Set(dealt);
  if (!ids.every((id) => deck.has(id))) return { ok: false, reason: "missing" };
  return { ok: true, challenge: { ids, plays } };
}

/** The challenge a whole game makes: its photos, and each pin's distance and whether it was kept. */
export function secondChallengeFrom(results: readonly SecondRound[]): SecondChallenge {
  return {
    ids: results.map((r) => r.id),
    plays: results.map((r) => ({
      kept: r.kept,
      tenths: Math.min(MAX_TENTHS, Math.round(r.km * 10)),
    })),
  };
}

/** The page's address with only the challenge in its query. */
export function secondChallengeUrl(href: string, c: SecondChallenge): string {
  const url = new URL(href);
  return `${url.origin}${url.pathname}?${SECOND_CHALLENGE_PARAM}=${encodeSecondChallenge(c)}`;
}

/** The sender's pin on the photo at `i`: kept or moved, its distance and its points, or null. */
export function secondFriendPin(
  c: SecondChallenge,
  i: number,
): { kept: boolean; km: number; score: number } | null {
  const play = c.plays[i];
  if (!play) return null;
  const km = play.tenths / 10;
  return { kept: play.kept, km, score: scoreDistance(km) };
}

/** The sender's points over the photos before `upTo` (all five by default). */
export function secondChallengeScore(c: SecondChallenge, upTo = c.plays.length): number {
  let sum = 0;
  for (let i = 0; i < Math.min(upTo, c.plays.length); i++) sum += secondFriendPin(c, i)!.score;
  return sum;
}

/**
 * The sender's pin on one photo, in a few words, against Atlas's pin on it (`atlasKm`, the same
 * for both players): "kept Atlas's pin, 120 km away, 4,500 points", "moved it 320 km away,
 * 4,040 points, 880 km nearer than Atlas's".
 */
export function secondFriendWords(
  pin: { kept: boolean; km: number; score: number },
  atlasKm: number,
  units: Units,
): string {
  const away = `${formatDistance(pin.km, units)} away, ${formatPoints(pin.score)} points`;
  if (pin.kept) return `kept Atlas's pin, ${away}`;
  const by = formatDistance(Math.abs(atlasKm - pin.km), units);
  // A kilometre or so either way is level, as on your own answer (`LEVEL_KM`); tenths in the
  // link round the sender's distance by up to 50 m.
  const than =
    pin.km <= atlasKm - LEVEL_KM
      ? `, ${by} nearer than Atlas's`
      : pin.km >= atlasKm + LEVEL_KM
        ? `, ${by} further than Atlas's`
        : ", as near as Atlas's";
  return `moved it ${away}${than}`;
}

/** How a whole game did against the challenge it answered. */
export function secondChallengeOutcome(
  results: readonly SecondRound[],
  c: SecondChallenge,
): ChallengeOutcome {
  return challengeOutcome(secondTotals(results).you, secondChallengeScore(c));
}

/**
 * The message that goes with the link: the points, and when the game was itself a challenge, how
 * it went against the friend's. Numbers only, so it names no place.
 */
export function secondChallengeText(
  results: readonly SecondRound[],
  href: string,
  answering?: SecondChallenge,
): string {
  const { you, moved } = secondTotals(results);
  const lines = [
    `Whereabout · Second opinion: ${formatPoints(you)} points, moving ${moved} of Atlas's ${results.length} pins.`,
  ];
  if (answering) {
    const theirs = formatPoints(secondChallengeScore(answering));
    const outcome = secondChallengeOutcome(results, answering);
    lines.push(
      outcome === "won"
        ? `That beats your ${theirs}. Your turn to overrule it.`
        : outcome === "lost"
          ? `Your ${theirs} wins this time. Try them again?`
          : "We tied. Play them again to break it?",
    );
  } else {
    lines.push("Same five photos, Atlas pins first: keep its pin or overrule it?");
  }
  lines.push(secondChallengeUrl(href, secondChallengeFrom(results)));
  return lines.join("\n");
}

/** "You beat your friend's 17,500 by 250.", from the finished game and the challenge. */
export function secondChallengeLine(results: readonly SecondRound[], c: SecondChallenge): string {
  const you = secondTotals(results).you;
  const theirs = secondChallengeScore(c);
  const outcome = challengeOutcome(you, theirs);
  if (outcome === "won") {
    return `You beat your friend's ${formatPoints(theirs)} by ${formatPoints(you - theirs)}.`;
  }
  if (outcome === "lost") {
    return `Your friend's ${formatPoints(theirs)} wins, by ${formatPoints(theirs - you)}.`;
  }
  return `A dead heat: you both scored ${formatPoints(you)}.`;
}

/** "4,040 · moved", "4,500 · kept": a row's points and what was done with Atlas's pin. */
function pinCell(score: number, kept: boolean): string {
  return `${formatPoints(score)} · ${kept ? "kept" : "moved"}`;
}

/**
 * The head-to-head of a Second opinion challenge: each side's points on each photo and whether it
 * kept Atlas's pin, never the photo, its place or a pin. More points take a photo, and the game.
 */
export function secondHeadToHead(
  results: readonly SecondRound[],
  c: SecondChallenge,
  url: string,
): HeadToHead {
  const you = secondTotals(results).you;
  const theirs = secondChallengeScore(c);
  return {
    game: "Second opinion",
    youTotal: `${formatPoints(you)} pts`,
    friendTotal: `${formatPoints(theirs)} pts`,
    outcome: challengeOutcome(you, theirs),
    rows: results.map((r, i) => {
      const them = secondFriendPin(c, i)!;
      return {
        label: `Photo ${i + 1}`,
        you: pinCell(r.score, r.kept),
        friend: pinCell(them.score, them.kept),
        winner: rowWinner(r.score, them.score),
      };
    }),
    url,
  };
}
