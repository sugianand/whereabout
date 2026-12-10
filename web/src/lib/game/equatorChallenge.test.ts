import { describe, expect, it } from "vitest";

import { headToHeadLayout } from "@/lib/headToHead";

import {
  judgeEquator,
  latBand,
  type EquatorMap,
  type EquatorResult,
  type LatBand,
} from "./equator";
import {
  encodeEquatorChallenge,
  equatorChallengeFrom,
  equatorChallengeLine,
  equatorChallengeOutcome,
  equatorChallengeScore,
  equatorChallengeText,
  equatorChallengeUrl,
  equatorFriendCall,
  equatorFriendWords,
  equatorHeadToHead,
  parseEquatorChallenge,
  type EquatorChallenge,
} from "./equatorChallenge";

const EQ: EquatorMap = {
  t1: { lat: 10, atlasLat: 12 },
  s1: { lat: 30, atlasLat: 50 },
  m1: { lat: 45, atlasLat: null },
  h1: { lat: 65, atlasLat: 66 },
  t2: { lat: -5, atlasLat: 40 },
  s2: { lat: -28, atlasLat: -30 },
  h2: { lat: 70, atlasLat: 10 },
};
// The friend called t1, m1 and s2 right, and the other three wrong: 3 of 6.
const C: EquatorChallenge = {
  ids: ["t1", "s1", "m1", "h1", "t2", "s2"],
  calls: ["tropics", "tropics", "mid", "mid", "high", "subtropics"],
};
const VALUE = "t1.s1.m1.h1.t2.s2_113342";
const HREF = "https://example.org/whereabout/equator/?x=1#top";

const wrongFor = (b: LatBand): LatBand => (b === "tropics" ? "high" : "tropics");

/** A game on the friend's photos with the first `right` of them called right. */
function game(right: number): EquatorResult[] {
  return C.ids.map((id, i) => {
    const truth = latBand(EQ[id]!.lat);
    return judgeEquator(id, i < right ? truth : wrongFor(truth), EQ[id]!);
  });
}

describe("How far from the equator? challenge links", () => {
  it("round-trip the photos and the calls, a digit a band from the equator outward", () => {
    expect(encodeEquatorChallenge(C)).toBe(VALUE);
    expect(parseEquatorChallenge(VALUE, EQ)).toEqual({ ok: true, challenge: C });
    expect(equatorChallengeUrl(HREF, C)).toBe(
      `https://example.org/whereabout/equator/?challenge=${VALUE}`,
    );
  });

  it("set aside anything that isn't six different photos with a band on each", () => {
    for (const bad of [
      "",
      "t1.s1.m1.h1.t2.s2",
      "t1.s1.m1.h1.t2.s2_11334",
      "t1.s1.m1.h1.t2.s2_1133421",
      "t1.s1.m1.h1.t2.s2_113345",
      "t1.s1.m1.h1.t2.s2_013342",
      "t1.s1.m1.h1.t2.s2_11334a",
      "t1.s1.m1.h1.t2_11334",
      "t1.s1.m1.h1.t2.s2.h2_1133421",
      "t1.s1.m1.h1.t2.t1_113342",
      "t1.s1.m1.h1.t2.s/2_113342",
      "t1.s1.m1.h1.t2.s2_113342_3",
    ]) {
      expect(parseEquatorChallenge(bad, EQ), bad).toEqual({ ok: false, reason: "malformed" });
    }
  });

  it("say so when a photo isn't dealt any more, own keys only", () => {
    expect(parseEquatorChallenge("t1.s1.m1.h1.t2.gone_113342", EQ)).toEqual({
      ok: false,
      reason: "missing",
    });
    expect(parseEquatorChallenge("t1.s1.m1.h1.t2.toString_113342", EQ)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("make a challenge from a whole game's photos and calls", () => {
    expect(equatorChallengeFrom(game(4))).toEqual({
      ids: C.ids,
      calls: ["tropics", "subtropics", "mid", "high", "high", "tropics"],
    });
  });
});

describe("scoring a How far from the equator? challenge", () => {
  it("judges the sender's calls by each photo's own latitude, never by the link", () => {
    expect(C.ids.map((_, i) => equatorFriendCall(C, i, EQ))).toEqual([
      { band: "tropics", correct: true },
      { band: "tropics", correct: false },
      { band: "mid", correct: true },
      { band: "mid", correct: false },
      { band: "high", correct: false },
      { band: "subtropics", correct: true },
    ]);
    expect(equatorFriendCall(C, 6, EQ)).toBeNull();
    expect(equatorChallengeScore(C, EQ)).toBe(3);
    // Over the photos played so far only.
    expect(equatorChallengeScore(C, EQ, 0)).toBe(0);
    expect(equatorChallengeScore(C, EQ, 2)).toBe(1);
    expect(equatorChallengeScore(C, EQ, 3)).toBe(2);
  });

  it("words the sender's call on the answer card", () => {
    expect(equatorFriendWords({ band: "mid", correct: true })).toBe(
      "Your friend called it the mid-latitudes, and got it.",
    );
    expect(equatorFriendWords({ band: "tropics", correct: false })).toBe(
      "Your friend called it the tropics: wrong.",
    );
  });

  it("calls the game won, lost or tied on right calls", () => {
    expect(equatorChallengeOutcome(game(4), C, EQ)).toBe("won");
    expect(equatorChallengeOutcome(game(2), C, EQ)).toBe("lost");
    expect(equatorChallengeOutcome(game(3), C, EQ)).toBe("tied");
    expect(equatorChallengeLine(game(4), C, EQ)).toBe("You beat your friend's 3 of 6 by 1.");
    expect(equatorChallengeLine(game(1), C, EQ)).toBe("Your friend's 3 of 6 wins, by 2.");
    expect(equatorChallengeLine(game(3), C, EQ)).toBe("A dead heat: you both called 3 of 6.");
  });

  it("sends the score, Atlas's and the link, with no place or band in the words", () => {
    // Atlas pinned five of the six; its pins for t1, h1 and s2 are in the right band.
    expect(equatorChallengeText(game(6), HREF, EQ).split("\n")).toEqual([
      "Whereabout · How far from the equator?: I called 6 of 6 right. Atlas got 3 of the 5 it pinned.",
      "Same six photos: tropics, subtropics, mid-latitudes or high latitudes?",
      "https://example.org/whereabout/equator/?challenge=t1.s1.m1.h1.t2.s2_123412",
    ]);
    expect(equatorChallengeText(game(4), HREF, EQ, C).split("\n")[1]).toBe(
      "That beats your 3. Your turn to read the sun.",
    );
    expect(equatorChallengeText(game(2), HREF, EQ, C).split("\n")[1]).toBe(
      "Your 3 wins this time. Try them again?",
    );
    expect(equatorChallengeText(game(3), HREF, EQ, C).split("\n")[1]).toBe(
      "We tied. Play them again to break it?",
    );
    const noAtlas: EquatorMap = Object.fromEntries(
      Object.entries(EQ).map(([id, e]) => [id, { ...e, atlasLat: null }]),
    );
    const blind = C.ids.map((id) => judgeEquator(id, "tropics", noAtlas[id]!));
    expect(equatorChallengeText(blind, HREF, noAtlas).split("\n")[0]).toBe(
      "Whereabout · How far from the equator?: I called 2 of 6 right.",
    );
  });

  it("draws a head to head of both calls on each photo, and no photo", () => {
    const h = equatorHeadToHead(game(4), C, EQ, HREF);
    expect(h).toMatchObject({
      game: "How far from the equator?",
      youTotal: "4 of 6",
      friendTotal: "3 of 6",
      outcome: "won",
      url: HREF,
    });
    expect(h.rows).toEqual([
      { label: "Photo 1", you: "✓ Tropics", friend: "✓ Tropics", winner: "tie" },
      { label: "Photo 2", you: "✓ Subtropics", friend: "✗ Tropics", winner: "you" },
      { label: "Photo 3", you: "✓ Mid-latitudes", friend: "✓ Mid-latitudes", winner: "tie" },
      { label: "Photo 4", you: "✓ High latitudes", friend: "✗ Mid-latitudes", winner: "you" },
      { label: "Photo 5", you: "✗ High latitudes", friend: "✗ High latitudes", winner: "tie" },
      { label: "Photo 6", you: "✗ Tropics", friend: "✓ Subtropics", winner: "friend" },
    ]);
    const words = headToHeadLayout(h)
      .texts.map((t) => t.text)
      .join("\n");
    for (const id of C.ids) expect(words).not.toContain(id);
    expect(words).not.toContain("?challenge");
  });
});
