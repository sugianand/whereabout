import { describe, expect, it } from "vitest";

import { bundledSameCountries } from "./bundled";
import { mulberry32 } from "./daily";
import {
  encodeFindChallenge,
  findChallengeFrom,
  findChallengeLine,
  findChallengeOutcome,
  findChallengeScore,
  findChallengeText,
  findChallengeUrl,
  findFriendTap,
  findFriendWords,
  findHeadToHead,
  parseFindChallenge,
} from "./findChallenge";
import { FIND_ROUNDS, dealFindRounds, judgeFind, type FindRound } from "./findCountry";
import type { AtlasGuess } from "./types";

/**
 * Eight rounds of four photos, p0 to p31: the named country is always France, and round i keeps
 * its French photo at place i % 4, beside photos from Spain, Italy and Germany.
 */
const COUNTRIES: Record<string, string> = {};
const ROUNDS: FindRound[] = [];
const OTHERS = ["ES", "IT", "DE"];
for (let i = 0; i < FIND_ROUNDS; i++) {
  const ids = [0, 1, 2, 3].map((j) => `p${4 * i + j}`);
  let other = 0;
  ids.forEach((id, j) => (COUNTRIES[id] = j === i % 4 ? "FR" : OTHERS[other++]!));
  ROUNDS.push({ country: "FR", ids });
}
const answerOf = (i: number) => i % 4;
const TOKENS = ROUNDS.map((r) => ["FR", ...r.ids].join(".")).join(".");

/** A game's results: `picks[i]` in each round, Atlas sitting every round out. */
const play = (picks: number[]) =>
  ROUNDS.map((r, i) =>
    judgeFind(
      r,
      picks[i]!,
      r.ids.map((id) => COUNTRIES[id]!),
      [null, null, null, null],
    )!,
  );
const ALL_RIGHT = ROUNDS.map((_, i) => answerOf(i));
const ALL_FIRST = ROUNDS.map(() => 0);

describe("the link", () => {
  it("carries each round's country and photos in order and a digit a tap", () => {
    const c = findChallengeFrom(ROUNDS, play(ALL_FIRST));
    const value = encodeFindChallenge(c);
    expect(value).toBe(`${TOKENS}_11111111`);
    expect(parseFindChallenge(value, COUNTRIES)).toEqual({ ok: true, challenge: c });
    expect(findChallengeUrl("https://x.test/find-country?challenge=old#top", c)).toBe(
      `https://x.test/find-country?challenge=${value}`,
    );
  });

  it("reads which photo was taken there from the catalog, never from the link", () => {
    // Round 1's French photo and its Spanish one swap countries: the friend's first tap is now right.
    const moved = { ...COUNTRIES, p0: "ES", p1: "FR" };
    const parsed = parseFindChallenge(`${TOKENS}_22222222`, moved);
    expect(parsed.ok && parsed.challenge.answers[0]).toBe(1);
    expect(parsed.ok && findChallengeScore(parsed.challenge)).toBe(3);
  });

  it("round-trips a game dealt from the real catalog", () => {
    const rounds = dealFindRounds(bundledSameCountries, mulberry32(7));
    expect(rounds).toHaveLength(FIND_ROUNDS);
    const picks = rounds.map((_, i) => i % 4);
    const parsed = parseFindChallenge(
      encodeFindChallenge({ rounds, picks, answers: [] }),
      bundledSameCountries,
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.challenge.rounds).toEqual(rounds);
    expect(parsed.challenge.picks).toEqual(picks);
    parsed.challenge.answers.forEach((a, i) =>
      expect(bundledSameCountries[rounds[i]!.ids[a]!]!.toUpperCase()).toBe(rounds[i]!.country),
    );
  });

  it("sets aside anything that isn't a whole challenge, and one whose photos aren't dealt", () => {
    const seven = ROUNDS.slice(0, 7)
      .map((r) => ["FR", ...r.ids].join("."))
      .join(".");
    for (const bad of [
      "",
      TOKENS,
      `${TOKENS}_1111111`,
      `${TOKENS}_111111111`,
      `${TOKENS}_11111115`,
      `${TOKENS}_11111110`,
      `${TOKENS}_11111111_1`,
      `${seven}_11111111`,
      `${TOKENS}.p32_11111111`,
      `${TOKENS.replace("p1.", "p0.")}_11111111`,
      `${TOKENS.replace("FR.p0", "fr.p0")}_11111111`,
      `${TOKENS.replace("FR.p0", "FRA.p0")}_11111111`,
      `${TOKENS.replace("p3.", "p/3.")}_11111111`,
    ]) {
      expect(parseFindChallenge(bad, COUNTRIES)).toEqual({ ok: false, reason: "malformed" });
    }
    expect(parseFindChallenge(`${TOKENS.replace("p3.", "zz.")}_11111111`, COUNTRIES)).toEqual({
      ok: false,
      reason: "missing",
    });
    // A name only an object has, not a photo in the pool.
    expect(
      parseFindChallenge(`${TOKENS.replace("p3.", "constructor.")}_11111111`, COUNTRIES),
    ).toEqual({ ok: false, reason: "missing" });
    // Round 1 named for Japan, where none of its photos were taken.
    expect(parseFindChallenge(`${TOKENS.replace("FR.p0", "JP.p0")}_11111111`, COUNTRIES)).toEqual({
      ok: false,
      reason: "missing",
    });
    // Two of round 1's photos in France.
    expect(parseFindChallenge(`${TOKENS}_11111111`, { ...COUNTRIES, p1: "FR" })).toEqual({
      ok: false,
      reason: "missing",
    });
  });
});

describe("the taps and words", () => {
  // Taps photo 1 every round: right in rounds 1 and 5, where France sits first.
  const c = findChallengeFrom(ROUNDS, play(ALL_FIRST));

  it("works the friend's right taps out from their taps", () => {
    expect(findChallengeScore(c)).toBe(2);
    expect(findChallengeScore(c, 1)).toBe(1);
    expect(findChallengeScore(c, 4)).toBe(1);
    expect(findChallengeScore(c, 0)).toBe(0);
    expect(findChallengeScore(c, 99)).toBe(2);
    expect(findFriendTap(c, 0)).toEqual({ pick: 0, correct: true });
    expect(findFriendTap(c, 1)).toEqual({ pick: 0, correct: false });
    expect(findFriendTap(c, FIND_ROUNDS)).toBeNull();
    expect(findFriendWords(findFriendTap(c, 1)!)).toBe("tapped photo 1: wrong");
    expect(findFriendWords({ pick: 2, correct: true })).toBe("tapped photo 3: right");
  });

  it("calls the game and words the end line", () => {
    const won = play(ALL_RIGHT);
    expect(findChallengeOutcome(won, c)).toBe("won");
    expect(findChallengeLine(won, c)).toBe("You beat your friend's 2 by 6.");
    // Photo 4 every round: right only in rounds 4 and 8.
    const tied = play(ROUNDS.map(() => 3));
    expect(findChallengeOutcome(tied, c)).toBe("tied");
    expect(findChallengeLine(tied, c)).toBe("A dead heat: you both found 2.");
    // Right only in round 2.
    const lost = play(ROUNDS.map((_, i) => (i === 1 ? 1 : (answerOf(i) + 1) % 4)));
    expect(findChallengeOutcome(lost, c)).toBe("lost");
    expect(findChallengeLine(lost, c)).toBe("Your friend's 2 wins, by 1.");
  });

  it("sends a message of counts and the link, and answers a challenge", () => {
    const fresh = findChallengeText(ROUNDS, play(ALL_RIGHT), "https://x.test/find-country");
    expect(fresh.split("\n")).toEqual([
      "Whereabout · Find the country: 8 of 8 found.",
      "Same eight countries, four photos each: which one was taken there?",
      `https://x.test/find-country?challenge=${TOKENS}_12341234`,
    ]);
    const reply = findChallengeText(
      ROUNDS,
      play(ALL_RIGHT),
      "https://x.test/find-country?challenge=x",
      c,
    );
    expect(reply.split("\n")[1]).toBe("That beats your 2. Your turn to find them.");
    expect(reply.split("\n")[2]).toBe(`https://x.test/find-country?challenge=${TOKENS}_12341234`);
  });

  it("puts Atlas in the message when it played", () => {
    // Atlas gives France its weight on the first photo every round: right in rounds 1 and 5.
    const atlas: AtlasGuess = {
      lat: 0,
      lng: 0,
      confidence: 0.4,
      topCountries: [{ country: "FR", p: 0.4 }],
      clues: [],
    };
    const results = ROUNDS.map((r, i) =>
      judgeFind(
        r,
        answerOf(i),
        r.ids.map((id) => COUNTRIES[id]!),
        [atlas, null, null, null],
      )!,
    );
    expect(findChallengeText(ROUNDS, results, "https://x.test/find-country").split("\n")[0]).toBe(
      "Whereabout · Find the country: 8 of 8 found. Atlas found 2 of the 8 it played.",
    );
  });

  it("draws a head-to-head of taps", () => {
    const h = findHeadToHead(play(ALL_RIGHT), c, "https://x.test/find-country");
    expect(h.game).toBe("Find the country");
    expect(h.youTotal).toBe("8 found");
    expect(h.friendTotal).toBe("2 found");
    expect(h.outcome).toBe("won");
    expect(h.rows).toHaveLength(FIND_ROUNDS);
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
