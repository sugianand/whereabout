import { describe, expect, it } from "vitest";

import { bundledNextDoorSets } from "./bundled";
import { mulberry32 } from "./daily";
import {
  NEXT_DOOR_ROUNDS,
  dealNextDoor,
  type NextDoorResult,
  type NextDoorRound,
} from "./nextDoor";
import {
  encodeNextDoorChallenge,
  nextDoorChallengeFrom,
  nextDoorChallengeLine,
  nextDoorChallengeOutcome,
  nextDoorChallengeScore,
  nextDoorChallengeText,
  nextDoorChallengeUrl,
  nextDoorFriendTap,
  nextDoorFriendWords,
  nextDoorHeadToHead,
  parseNextDoorChallenge,
} from "./nextDoorChallenge";

/** Eight rounds, p0 to p31: round i's photo is p(4i), its three p(4i+1) to p(4i+3). */
const SETS: NextDoorRound[] = Array.from({ length: NEXT_DOOR_ROUNDS }, (_, i) => ({
  anchor: `p${4 * i}`,
  ids: [1, 2, 3].map((j) => `p${4 * i + j}`),
}));
const TOKENS = SETS.map((r) => [r.anchor, ...r.ids].join(".")).join(".");
/** Round i's neighbour sits at place i % 3. */
const answerOf = (i: number) => i % 3;

/** A game's results: `picks[i]` in each round, judged against round i's neighbour at i % 3. */
const play = (picks: number[], atlas: (number | null)[] = []): NextDoorResult[] =>
  picks.map((pick, i) => {
    const answer = answerOf(i);
    const a = atlas[i] ?? null;
    return {
      answer,
      pick,
      correct: pick === answer,
      km: [100, 900, 1500],
      atlas: a === null ? null : { index: a, km: 50 },
      atlasCorrect: a === null ? null : a === answer,
    };
  });
const ALL_RIGHT = SETS.map((_, i) => answerOf(i));
const ALL_FIRST = SETS.map(() => 0);

describe("the link", () => {
  it("carries each round's photo and three in order and a digit a tap", () => {
    const c = nextDoorChallengeFrom(SETS, play(ALL_FIRST));
    const value = encodeNextDoorChallenge(c);
    expect(value).toBe(`${TOKENS}_11111111`);
    expect(parseNextDoorChallenge(value, SETS)).toEqual({ ok: true, challenge: c });
    expect(nextDoorChallengeUrl("https://x.test/next-door?challenge=old#top", c)).toBe(
      `https://x.test/next-door?challenge=${value}`,
    );
  });

  it("keeps the three in the order the sender saw them, whatever order the set lists", () => {
    const shown = SETS.map((s, i) => (i === 0 ? { ...s, ids: [...s.ids].reverse() } : s));
    const value = encodeNextDoorChallenge({ rounds: shown, picks: ALL_FIRST });
    expect(value.startsWith("p0.p3.p2.p1.p4")).toBe(true);
    const parsed = parseNextDoorChallenge(value, SETS);
    expect(parsed.ok && parsed.challenge.rounds[0]!.ids).toEqual(["p3", "p2", "p1"]);
  });

  it("round-trips a game dealt from the real catalog's sets", () => {
    const rounds = dealNextDoor(bundledNextDoorSets, mulberry32(7));
    expect(rounds).toHaveLength(NEXT_DOOR_ROUNDS);
    const picks = rounds.map((_, i) => i % 3);
    const parsed = parseNextDoorChallenge(
      encodeNextDoorChallenge({ rounds, picks }),
      bundledNextDoorSets,
    );
    expect(parsed).toEqual({ ok: true, challenge: { rounds, picks } });
  });

  it("sets aside anything that isn't a whole challenge, and rounds the game doesn't deal", () => {
    const seven = SETS.slice(0, 7)
      .map((r) => [r.anchor, ...r.ids].join("."))
      .join(".");
    for (const bad of [
      "",
      TOKENS,
      `${TOKENS}_1111111`,
      `${TOKENS}_111111111`,
      `${TOKENS}_11111114`,
      `${TOKENS}_11111110`,
      `${TOKENS}_11111111_1`,
      `${seven}_11111111`,
      `${TOKENS}.p32_11111111`,
      `${TOKENS.replace("p1.", "p0.")}_11111111`,
      `${TOKENS.replace("p3.", "p/3.")}_11111111`,
    ]) {
      expect(parseNextDoorChallenge(bad, SETS)).toEqual({ ok: false, reason: "malformed" });
    }
    // A photo the sets don't have.
    expect(parseNextDoorChallenge(`${TOKENS.replace("p3.", "zz.")}_11111111`, SETS)).toEqual({
      ok: false,
      reason: "missing",
    });
    // Round 1's photo moved in among its three: the same photos, but not a set the game deals.
    expect(parseNextDoorChallenge(`${TOKENS.replace("p0.p1.", "p1.p0.")}_11111111`, SETS)).toEqual({
      ok: false,
      reason: "missing",
    });
    // Two rounds trading a photo.
    expect(
      parseNextDoorChallenge(
        `${TOKENS.replace("p3.", "X.").replace("p7.", "p3.").replace("X.", "p7.")}_11111111`,
        SETS,
      ),
    ).toEqual({ ok: false, reason: "missing" });
  });
});

describe("the taps and words", () => {
  // Taps photo 1 every round: right in rounds 1, 4 and 7, where the neighbour sits first.
  const c = nextDoorChallengeFrom(SETS, play(ALL_FIRST));

  it("judges the friend's taps by the rounds as the player's records judged them", () => {
    const mine = play(ALL_RIGHT);
    expect(nextDoorChallengeScore(c, mine)).toBe(3);
    expect(nextDoorChallengeScore(c, mine.slice(0, 1))).toBe(1);
    expect(nextDoorChallengeScore(c, mine.slice(0, 3))).toBe(1);
    expect(nextDoorChallengeScore(c, [])).toBe(0);
    expect(nextDoorFriendTap(c, mine, 0)).toEqual({ pick: 0, correct: true });
    expect(nextDoorFriendTap(c, mine, 1)).toEqual({ pick: 0, correct: false });
    // A round not played yet has no call.
    expect(nextDoorFriendTap(c, mine.slice(0, 2), 2)).toBeNull();
    // The link carries no answer: a round judged otherwise judges the friend's tap otherwise too.
    const moved = mine.map((r, i) => (i === 1 ? { ...r, answer: 0, correct: r.pick === 0 } : r));
    expect(nextDoorFriendTap(c, moved, 1)).toEqual({ pick: 0, correct: true });
    expect(nextDoorFriendWords({ pick: 0, correct: false })).toBe("tapped photo 1: wrong");
    expect(nextDoorFriendWords({ pick: 2, correct: true })).toBe("tapped photo 3: right");
  });

  it("calls the game and words the end line", () => {
    const won = play(ALL_RIGHT);
    expect(nextDoorChallengeOutcome(won, c)).toBe("won");
    expect(nextDoorChallengeLine(won, c)).toBe("You beat your friend's 3 by 5.");
    // Photo 1 every round too.
    const tied = play(ALL_FIRST);
    expect(nextDoorChallengeOutcome(tied, c)).toBe("tied");
    expect(nextDoorChallengeLine(tied, c)).toBe("A dead heat: you both found 3.");
    // Right only in round 2.
    const lost = play(SETS.map((_, i) => (i === 1 ? 1 : (answerOf(i) + 1) % 3)));
    expect(nextDoorChallengeOutcome(lost, c)).toBe("lost");
    expect(nextDoorChallengeLine(lost, c)).toBe("Your friend's 3 wins, by 2.");
  });

  it("sends a message of counts and the link, and answers a challenge", () => {
    const fresh = nextDoorChallengeText(SETS, play(ALL_RIGHT), "https://x.test/next-door");
    expect(fresh.split("\n")).toEqual([
      "Whereabout · Next door: 8 of 8 neighbours found.",
      "Same eight photos, three more each: which was taken nearest?",
      `https://x.test/next-door?challenge=${TOKENS}_12312312`,
    ]);
    const reply = nextDoorChallengeText(
      SETS,
      play(ALL_RIGHT),
      "https://x.test/next-door?challenge=x",
      c,
    );
    expect(reply.split("\n")[1]).toBe("That beats your 3. Your turn to find them.");
    expect(reply.split("\n")[2]).toBe(`https://x.test/next-door?challenge=${TOKENS}_12312312`);
  });

  it("puts Atlas in the message when it played", () => {
    // Atlas taps photo 1 in the first four rounds and sits the rest out: right in rounds 1 and 4.
    const results = play(ALL_RIGHT, [0, 0, 0, 0]);
    expect(nextDoorChallengeText(SETS, results, "https://x.test/next-door").split("\n")[0]).toBe(
      "Whereabout · Next door: 8 of 8 neighbours found. Atlas found 2 of the 4 it played.",
    );
  });

  it("draws a head-to-head of taps", () => {
    const h = nextDoorHeadToHead(play(ALL_RIGHT), c, "https://x.test/next-door");
    expect(h.game).toBe("Next door");
    expect(h.youTotal).toBe("8 found");
    expect(h.friendTotal).toBe("3 found");
    expect(h.outcome).toBe("won");
    expect(h.rows).toHaveLength(NEXT_DOOR_ROUNDS);
    expect(h.rows[0]).toEqual({
      label: "Round 1",
      you: "✓ photo 1",
      friend: "✓ photo 1",
      winner: "tie",
    });
    expect(h.rows[1]).toEqual({
      label: "Round 2",
      you: "✓ photo 2",
      friend: "✗ photo 1",
      winner: "you",
    });
  });
});
