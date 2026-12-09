import { describe, expect, it } from "vitest";

import { headToHeadLayout } from "@/lib/headToHead";

import {
  encodeSeaChallenge,
  parseSeaChallenge,
  seaChallengeFrom,
  seaChallengeLine,
  seaChallengeOutcome,
  seaChallengeScore,
  seaChallengeText,
  seaChallengeUrl,
  seaFriendCall,
  seaFriendWords,
  seaHeadToHead,
  type SeaChallenge,
} from "./seaChallenge";
import { judgeSea, seaBand, type SeaBand, type SeaMap, type SeaResult } from "./toTheSea";

const SEA: SeaMap = {
  c1: { km: 2, atlasKm: 3.5 },
  n1: { km: 42, atlasKm: 1.2 },
  i1: { km: 250, atlasKm: null },
  f1: { km: 1200, atlasKm: 900 },
  c2: { km: 0.4, atlasKm: 640 },
  n2: { km: 70, atlasKm: 55 },
  f2: { km: 820, atlasKm: 30 },
};
// The friend called c1, i1 and n2 right, and the other three wrong: 3 of 6.
const C: SeaChallenge = {
  ids: ["c1", "n1", "i1", "f1", "c2", "n2"],
  calls: ["coast", "coast", "inland", "inland", "far", "near"],
};
const VALUE = "c1.n1.i1.f1.c2.n2_113342";
const HREF = "https://example.org/whereabout/to-the-sea/?x=1#top";

const wrongFor = (b: SeaBand): SeaBand => (b === "coast" ? "far" : "coast");

/** A game on the friend's photos with the first `right` of them called right. */
function game(right: number): SeaResult[] {
  return C.ids.map((id, i) => {
    const truth = seaBand(SEA[id]!.km);
    return judgeSea(id, i < right ? truth : wrongFor(truth), SEA[id]!);
  });
}

describe("How far to the sea? challenge links", () => {
  it("round-trip the photos and the calls, a digit a band from the coast inland", () => {
    expect(encodeSeaChallenge(C)).toBe(VALUE);
    expect(parseSeaChallenge(VALUE, SEA)).toEqual({ ok: true, challenge: C });
    expect(seaChallengeUrl(HREF, C)).toBe(
      `https://example.org/whereabout/to-the-sea/?challenge=${VALUE}`,
    );
  });

  it("set aside anything that isn't six different photos with a band on each", () => {
    for (const bad of [
      "",
      "c1.n1.i1.f1.c2.n2",
      "c1.n1.i1.f1.c2.n2_11334",
      "c1.n1.i1.f1.c2.n2_1133411",
      "c1.n1.i1.f1.c2.n2_113345",
      "c1.n1.i1.f1.c2.n2_013341",
      "c1.n1.i1.f1.c2.n2_11334a",
      "c1.n1.i1.f1.c2_11334",
      "c1.n1.i1.f1.c2.n2.f2_1133411",
      "c1.n1.i1.f1.c2.c1_113341",
      "c1.n1.i1.f1.c2.n/2_113341",
      "c1.n1.i1.f1.c2.n2_113341_3",
    ]) {
      expect(parseSeaChallenge(bad, SEA), bad).toEqual({ ok: false, reason: "malformed" });
    }
  });

  it("say so when a photo isn't dealt any more, own keys only", () => {
    expect(parseSeaChallenge("c1.n1.i1.f1.c2.gone_113341", SEA)).toEqual({
      ok: false,
      reason: "missing",
    });
    expect(parseSeaChallenge("c1.n1.i1.f1.c2.toString_113341", SEA)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("make a challenge from a whole game's photos and calls", () => {
    const results = game(4);
    expect(seaChallengeFrom(results)).toEqual({
      ids: C.ids,
      calls: ["coast", "near", "inland", "far", "far", "coast"],
    });
  });
});

describe("scoring a How far to the sea? challenge", () => {
  it("judges the sender's calls by each photo's own distance, never by the link", () => {
    expect(C.ids.map((_, i) => seaFriendCall(C, i, SEA))).toEqual([
      { band: "coast", correct: true },
      { band: "coast", correct: false },
      { band: "inland", correct: true },
      { band: "inland", correct: false },
      { band: "far", correct: false },
      { band: "near", correct: true },
    ]);
    expect(seaFriendCall(C, 6, SEA)).toBeNull();
    expect(seaChallengeScore(C, SEA)).toBe(3);
    // Over the photos played so far only.
    expect(seaChallengeScore(C, SEA, 0)).toBe(0);
    expect(seaChallengeScore(C, SEA, 2)).toBe(1);
    expect(seaChallengeScore(C, SEA, 3)).toBe(2);
  });

  it("words the sender's call on the answer card", () => {
    expect(seaFriendWords({ band: "inland", correct: true })).toBe(
      "Your friend called it inland, and got it.",
    );
    expect(seaFriendWords({ band: "coast", correct: false })).toBe(
      "Your friend called it on the coast: wrong.",
    );
  });

  it("calls the game won, lost or tied on right calls", () => {
    expect(seaChallengeOutcome(game(4), C, SEA)).toBe("won");
    expect(seaChallengeOutcome(game(2), C, SEA)).toBe("lost");
    expect(seaChallengeOutcome(game(3), C, SEA)).toBe("tied");
    expect(seaChallengeLine(game(4), C, SEA)).toBe("You beat your friend's 3 of 6 by 1.");
    expect(seaChallengeLine(game(1), C, SEA)).toBe("Your friend's 3 of 6 wins, by 2.");
    expect(seaChallengeLine(game(3), C, SEA)).toBe("A dead heat: you both called 3 of 6.");
  });

  it("sends the score, Atlas's and the link, with no place or band in the words", () => {
    // Atlas pinned five of the six; its pins for c1, f1 and n2 are in the right band.
    expect(seaChallengeText(game(6), HREF, SEA).split("\n")).toEqual([
      "Whereabout · How far to the sea?: I called 6 of 6 right. Atlas got 3 of the 5 it pinned.",
      "Same six photos: on the coast, near the sea, inland or far inland?",
      "https://example.org/whereabout/to-the-sea/?challenge=c1.n1.i1.f1.c2.n2_123412",
    ]);
    expect(seaChallengeText(game(4), HREF, SEA, C).split("\n")[1]).toBe(
      "That beats your 3. Your turn to find the coast.",
    );
    expect(seaChallengeText(game(2), HREF, SEA, C).split("\n")[1]).toBe(
      "Your 3 wins this time. Try them again?",
    );
    expect(seaChallengeText(game(3), HREF, SEA, C).split("\n")[1]).toBe(
      "We tied. Play them again to break it?",
    );
    const noAtlas: SeaMap = Object.fromEntries(
      Object.entries(SEA).map(([id, e]) => [id, { ...e, atlasKm: null }]),
    );
    const blind = C.ids.map((id) => judgeSea(id, "coast", noAtlas[id]!));
    expect(seaChallengeText(blind, HREF, noAtlas).split("\n")[0]).toBe(
      "Whereabout · How far to the sea?: I called 2 of 6 right.",
    );
  });

  it("draws a head to head of both calls on each photo, and no photo", () => {
    const h = seaHeadToHead(game(4), C, SEA, HREF);
    expect(h).toMatchObject({
      game: "How far to the sea?",
      youTotal: "4 of 6",
      friendTotal: "3 of 6",
      outcome: "won",
      url: HREF,
    });
    expect(h.rows).toEqual([
      { label: "Photo 1", you: "✓ On the coast", friend: "✓ On the coast", winner: "tie" },
      { label: "Photo 2", you: "✓ Near the sea", friend: "✗ On the coast", winner: "you" },
      { label: "Photo 3", you: "✓ Inland", friend: "✓ Inland", winner: "tie" },
      { label: "Photo 4", you: "✓ Far inland", friend: "✗ Inland", winner: "you" },
      { label: "Photo 5", you: "✗ Far inland", friend: "✗ Far inland", winner: "tie" },
      { label: "Photo 6", you: "✗ On the coast", friend: "✓ Near the sea", winner: "friend" },
    ]);
    const words = headToHeadLayout(h)
      .texts.map((t) => t.text)
      .join("\n");
    for (const id of C.ids) expect(words).not.toContain(id);
    expect(words).not.toContain("?challenge");
  });
});
