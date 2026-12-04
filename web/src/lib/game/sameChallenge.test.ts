import { describe, expect, it } from "vitest";

import { bundledSameCountries } from "./bundled";
import { mulberry32 } from "./daily";
import {
  encodeSameChallenge,
  parseSameChallenge,
  sameChallengeFrom,
  sameChallengeLine,
  sameChallengeOutcome,
  sameChallengeScore,
  sameChallengeText,
  sameChallengeUrl,
  sameFriendCall,
  sameFriendWords,
  sameHeadToHead,
  type SameChallenge,
} from "./sameChallenge";
import { SAME_PAIRS, dealSamePairs, judgeSame, type SamePair } from "./sameCountry";

/** Sixteen photos: p0/p1 in France, p2/p3 France and Spain, and so on, alternating. */
const COUNTRIES: Record<string, string> = {};
const PAIRS: SamePair[] = [];
for (let i = 0; i < SAME_PAIRS; i++) {
  const same = i % 2 === 0;
  const [a, b] = [`p${2 * i}`, `p${2 * i + 1}`];
  COUNTRIES[a] = "FR";
  COUNTRIES[b] = same ? "FR" : "ES";
  PAIRS.push({ ids: [a, b], same });
}
const IDS = PAIRS.flatMap((p) => p.ids).join(".");

/** A game's results: `calls[i]` on each pair, Atlas calling "same" every time. */
const play = (calls: boolean[]) =>
  PAIRS.map((p, i) =>
    judgeSame(calls[i]!, [COUNTRIES[p.ids[0]]!, COUNTRIES[p.ids[1]]!], ["FR", "FR"]),
  );
const ALL_RIGHT = PAIRS.map((p) => p.same);
const ALL_SAME = PAIRS.map(() => true);

describe("the link", () => {
  it("carries the sixteen photos in order and a letter a call", () => {
    const c = sameChallengeFrom(PAIRS, play(ALL_SAME));
    const value = encodeSameChallenge(c);
    expect(value).toBe(`${IDS}_ssssssss`);
    expect(parseSameChallenge(value, COUNTRIES)).toEqual({ ok: true, challenge: c });
    expect(sameChallengeUrl("https://x.test/same-country?challenge=old#top", c)).toBe(
      `https://x.test/same-country?challenge=${value}`,
    );
  });

  it("reads whether a pair was one country from the catalog, never from the link", () => {
    // The same photos with p1 moved to Spain: pair 1 is now two countries, whatever was sent.
    const parsed = parseSameChallenge(`${IDS}_ssssssss`, { ...COUNTRIES, p1: "ES" });
    expect(parsed.ok && parsed.challenge.pairs[0]).toEqual({ ids: ["p0", "p1"], same: false });
    expect(parsed.ok && sameChallengeScore(parsed.challenge)).toBe(3);
  });

  it("round-trips a game dealt from the real catalog", () => {
    const pairs = dealSamePairs(bundledSameCountries, mulberry32(7));
    expect(pairs).toHaveLength(SAME_PAIRS);
    const c: SameChallenge = { pairs, calls: pairs.map((_, i) => i % 3 === 0) };
    expect(parseSameChallenge(encodeSameChallenge(c), bundledSameCountries)).toEqual({
      ok: true,
      challenge: c,
    });
  });

  it("sets aside anything that isn't a whole challenge, and one whose photos aren't dealt", () => {
    const fifteen = PAIRS.flatMap((p) => p.ids)
      .slice(0, 15)
      .join(".");
    const twice = IDS.replace("p1.", "p0.");
    for (const bad of [
      "",
      IDS,
      `${IDS}_sssssss`,
      `${IDS}_sssssssss`,
      `${IDS}_sssssssx`,
      `${IDS}_SSSSSSSS`,
      `${IDS}_ssssssss_s`,
      `${fifteen}_ssssssss`,
      `${IDS}.p16_ssssssss`,
      `${twice}_ssssssss`,
      `${IDS.replace("p3", "p/3")}_ssssssss`,
    ]) {
      expect(parseSameChallenge(bad, COUNTRIES)).toEqual({ ok: false, reason: "malformed" });
    }
    expect(parseSameChallenge(`${IDS.replace("p3", "zz")}_ssssssss`, COUNTRIES)).toEqual({
      ok: false,
      reason: "missing",
    });
    // A name only an object has, not a photo in the pool.
    expect(parseSameChallenge(`${IDS.replace("p3", "constructor")}_ssssssss`, COUNTRIES)).toEqual({
      ok: false,
      reason: "missing",
    });
  });
});

describe("the calls and words", () => {
  // Calls "same" on every pair: right on the four one-country pairs.
  const c = sameChallengeFrom(PAIRS, play(ALL_SAME));

  it("works the friend's right calls out from their calls", () => {
    expect(sameChallengeScore(c)).toBe(4);
    expect(sameChallengeScore(c, 1)).toBe(1);
    expect(sameChallengeScore(c, 2)).toBe(1);
    expect(sameChallengeScore(c, 0)).toBe(0);
    expect(sameChallengeScore(c, 99)).toBe(4);
    expect(sameFriendCall(c, 0)).toEqual({ call: true, correct: true });
    expect(sameFriendCall(c, 1)).toEqual({ call: true, correct: false });
    expect(sameFriendCall(c, SAME_PAIRS)).toBeNull();
    expect(sameFriendWords(sameFriendCall(c, 1)!)).toBe("called same country: wrong");
    expect(sameFriendWords({ call: false, correct: true })).toBe(
      "called different countries: right",
    );
  });

  it("calls the game and words the end line", () => {
    const won = play(ALL_RIGHT);
    expect(sameChallengeOutcome(won, c)).toBe("won");
    expect(sameChallengeLine(won, c)).toBe("You beat your friend's 4 by 4.");
    // "Different" every time but pair 2: right only on pairs 4, 6 and 8.
    const lost = play(PAIRS.map((_, i) => i === 1));
    expect(sameChallengeOutcome(lost, c)).toBe("lost");
    expect(sameChallengeLine(lost, c)).toBe("Your friend's 4 wins, by 1.");
    expect(sameChallengeOutcome(play(ALL_SAME), c)).toBe("tied");
    expect(sameChallengeLine(play(ALL_SAME), c)).toBe("A dead heat: you both called 4 right.");
  });

  it("sends a message of counts and the link, and answers a challenge", () => {
    const fresh = sameChallengeText(PAIRS, play(ALL_RIGHT), "https://x.test/same-country");
    expect(fresh.split("\n")).toEqual([
      "Whereabout · Same country?: 8 of 8 pairs right. Atlas got 4 of the 8 it played.",
      "Same eight pairs: one country, or two?",
      `https://x.test/same-country?challenge=${IDS}_sdsdsdsd`,
    ]);
    const reply = sameChallengeText(
      PAIRS,
      play(ALL_RIGHT),
      "https://x.test/same-country?challenge=x",
      c,
    );
    expect(reply.split("\n")[1]).toBe("That beats your 4. Your turn to tell them apart.");
    expect(reply.split("\n")[2]).toBe(`https://x.test/same-country?challenge=${IDS}_sdsdsdsd`);
    for (const country of ["FR", "ES", "France", "Spain"]) expect(fresh).not.toContain(country);
  });

  it("leaves Atlas out of the message when it sat the game out", () => {
    const sat = PAIRS.map((p, i) =>
      judgeSame(ALL_RIGHT[i]!, [COUNTRIES[p.ids[0]]!, COUNTRIES[p.ids[1]]!], [null, "FR"]),
    );
    expect(sameChallengeText(PAIRS, sat, "https://x.test/same-country").split("\n")[0]).toBe(
      "Whereabout · Same country?: 8 of 8 pairs right.",
    );
  });

  it("draws a head-to-head of calls, never a photo or a country", () => {
    const h = sameHeadToHead(play(ALL_RIGHT), c, "https://x.test/same-country");
    expect(h.game).toBe("Same country?");
    expect(h.youTotal).toBe("8 right");
    expect(h.friendTotal).toBe("4 right");
    expect(h.outcome).toBe("won");
    expect(h.rows).toHaveLength(SAME_PAIRS);
    expect(h.rows[0]).toEqual({
      label: "Pair 1",
      you: "✓ same",
      friend: "✓ same",
      winner: "tie",
    });
    expect(h.rows[1]).toEqual({
      label: "Pair 2",
      you: "✓ different",
      friend: "✗ same",
      winner: "you",
    });
    for (const row of h.rows) {
      for (const id of Object.keys(COUNTRIES))
        expect(`${row.you}|${row.friend}`).not.toMatch(new RegExp(`\\b${id}\\b`));
    }
  });
});
