import { describe, expect, it } from "vitest";

import { scoreDistance } from "@/lib/geo";

import { bundledThinkIds } from "./bundled";
import { thinkRound, type ThinkRound } from "./thinkAtlas";
import {
  encodeThinkChallenge,
  parseThinkChallenge,
  thinkChallengeFrom,
  thinkChallengeLine,
  thinkChallengeOutcome,
  thinkChallengeScore,
  thinkChallengeText,
  thinkChallengeUrl,
  thinkFriendPin,
  thinkHeadToHead,
  type ThinkChallenge,
} from "./thinkChallenge";

const IDS = ["a1", "b2", "c3", "d4", "e5"];
const ATLAS = { lng: 0, lat: 0 };
const TRUTH = { lng: 0, lat: 20 };
/** A pin `lat` degrees north of Atlas's on the meridian, about 111 km a degree. */
const pinned = (id: string, lat: number): ThinkRound =>
  thinkRound(id, { lng: 0, lat }, ATLAS, TRUTH);
const GAME = IDS.map((id, i) => pinned(id, i));

describe("the link", () => {
  it("carries the photos and each pin's distance from Atlas's in tenths of a km", () => {
    const c = thinkChallengeFrom(GAME);
    expect(c.ids).toEqual(IDS);
    expect(c.tenths[0]).toBe(0);
    expect(c.tenths[1]).toBe(Math.round(GAME[1]!.km * 10));
    const value = encodeThinkChallenge(c);
    expect(value).toMatch(/^a1\.b2\.c3\.d4\.e5_0\.\d+\.\d+\.\d+\.\d+$/);
    expect(parseThinkChallenge(value, IDS)).toEqual({ ok: true, challenge: c });
    expect(thinkChallengeUrl("https://x.test/think-like-atlas?challenge=old#top", c)).toBe(
      `https://x.test/think-like-atlas?challenge=${value}`,
    );
  });

  it("keeps the friend's points within a point of the sender's own", () => {
    const c = thinkChallengeFrom(GAME);
    for (const [i, r] of GAME.entries()) {
      expect(Math.abs(thinkFriendPin(c, i)!.score - r.score)).toBeLessThanOrEqual(1);
    }
    expect(thinkFriendPin(c, 5)).toBeNull();
  });

  it("round-trips a game dealt from the real catalog", () => {
    const ids = bundledThinkIds.slice(0, 5);
    const c: ThinkChallenge = { ids, tenths: [0, 12, 3456, 200500, 99] };
    expect(parseThinkChallenge(encodeThinkChallenge(c), bundledThinkIds)).toEqual({
      ok: true,
      challenge: c,
    });
  });

  it("sets aside anything that isn't a whole challenge, and one whose photos aren't dealt", () => {
    for (const bad of [
      "",
      "a1.b2.c3.d4.e5",
      "a1.b2.c3.d4_1.2.3.4",
      "a1.b2.c3.d4.e5_1.2.3.4",
      "a1.b2.c3.d4.e5_1.2.3.4.5_6",
      "a1.a1.c3.d4.e5_1.2.3.4.5",
      "a1.b2.c3.d4.e5_1.2.3.4.-5",
      "a1.b2.c3.d4.e5_1.2.3.4.05",
      "a1.b2.c3.d4.e5_1.2.3.4.200501",
      "a1.b2.c3.d4.e/5_1.2.3.4.5",
    ]) {
      expect(parseThinkChallenge(bad, IDS)).toEqual({ ok: false, reason: "malformed" });
    }
    expect(parseThinkChallenge("a1.b2.c3.d4.zz_1.2.3.4.5", IDS)).toEqual({
      ok: false,
      reason: "missing",
    });
  });
});

describe("the scores and words", () => {
  const c: ThinkChallenge = { ids: IDS, tenths: [0, 1000, 1000, 1000, 1000] };
  const theirs = 5000 + 4 * scoreDistance(100);

  it("works the friend's points out from the distances", () => {
    expect(thinkChallengeScore(c)).toBe(theirs);
    expect(thinkChallengeScore(c, 1)).toBe(5000);
    expect(thinkChallengeScore(c, 0)).toBe(0);
  });

  it("calls the game and words the end line", () => {
    const won = IDS.map((id) => pinned(id, 0));
    expect(thinkChallengeOutcome(won, c)).toBe("won");
    expect(thinkChallengeLine(won, c)).toBe(
      `You beat your friend's ${theirs.toLocaleString("en-US")} by ${(25000 - theirs).toLocaleString("en-US")}.`,
    );
    const lost = IDS.map((id) => pinned(id, 10));
    expect(thinkChallengeOutcome(lost, c)).toBe("lost");
    expect(thinkChallengeLine(lost, c)).toMatch(/^Your friend's [\d,]+ wins, by [\d,]+\.$/);
    const level = thinkChallengeFrom(won);
    expect(thinkChallengeLine(won, level)).toBe("A dead heat: you both scored 25,000.");
  });

  it("sends a message of numbers and the link, and answers a challenge", () => {
    const fresh = thinkChallengeText(GAME, "https://x.test/think-like-atlas");
    const lines = fresh.split("\n");
    expect(lines[0]).toMatch(
      /^Whereabout · Think like Atlas: [\d,]+ points reading where Atlas went wrong\.$/,
    );
    expect(lines[1]).toBe("Same five photos Atlas got wrong: can you tell where it guessed?");
    expect(lines[2]).toBe(
      thinkChallengeUrl("https://x.test/think-like-atlas", thinkChallengeFrom(GAME)),
    );
    const reply = thinkChallengeText(
      IDS.map((id) => pinned(id, 0)),
      "https://x.test/think-like-atlas?challenge=x",
      c,
    );
    expect(reply.split("\n")[1]).toBe(
      `That beats your ${theirs.toLocaleString("en-US")}. Your turn to read it.`,
    );
  });

  it("draws a head-to-head of points and distances, never a photo", () => {
    const h = thinkHeadToHead(GAME, c, "https://x.test/think-like-atlas");
    expect(h.game).toBe("Think like Atlas");
    expect(h.rows).toHaveLength(5);
    expect(h.rows[0]).toEqual({
      label: "Photo 1",
      you: "5,000 · 0 m",
      friend: "5,000 · 0 m",
      winner: "tie",
    });
    expect(h.rows[1]!.friend).toBe(`${scoreDistance(100).toLocaleString("en-US")} · 100 km`);
    for (const row of h.rows)
      for (const id of IDS) expect(`${row.you}${row.friend}`).not.toContain(id);
  });
});
