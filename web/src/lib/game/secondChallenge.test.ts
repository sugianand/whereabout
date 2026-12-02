import { describe, expect, it } from "vitest";

import { scoreDistance } from "@/lib/geo";

import { bundledSecondIds } from "./bundled";
import {
  encodeSecondChallenge,
  parseSecondChallenge,
  secondChallengeFrom,
  secondChallengeLine,
  secondChallengeOutcome,
  secondChallengeScore,
  secondChallengeText,
  secondChallengeUrl,
  secondFriendPin,
  secondFriendWords,
  secondHeadToHead,
  type SecondChallenge,
} from "./secondChallenge";
import { secondRound, type SecondRound } from "./secondOpinion";

const IDS = ["a1", "b2", "c3", "d4", "e5"];
const TRUTH = { lng: 0, lat: 0 };
/** Atlas's pin, 10° (about 1,112 km) north of the real place on the meridian. */
const ATLAS = { lng: 0, lat: 10 };
const kept = (id: string): SecondRound => secondRound(id, ATLAS, ATLAS, TRUTH, true);
/** A pin `lat` degrees north of the real place, moved from Atlas's. */
const moved = (id: string, lat: number): SecondRound =>
  secondRound(id, { lng: 0, lat }, ATLAS, TRUTH, false);
const GAME = [kept("a1"), moved("b2", 0), moved("c3", 3), kept("d4"), moved("e5", 20)];

describe("the link", () => {
  it("carries the photos and each pin's distance in tenths of a km, kept ones marked", () => {
    const c = secondChallengeFrom(GAME);
    expect(c.ids).toEqual(IDS);
    expect(c.plays.map((p) => p.kept)).toEqual([true, false, false, true, false]);
    expect(c.plays[1]!.tenths).toBe(0);
    expect(c.plays[0]!.tenths).toBe(Math.round(GAME[0]!.atlasKm * 10));
    const value = encodeSecondChallenge(c);
    expect(value).toMatch(/^a1\.b2\.c3\.d4\.e5_k\d+\.0\.\d+\.k\d+\.\d+$/);
    expect(parseSecondChallenge(value, IDS)).toEqual({ ok: true, challenge: c });
    expect(secondChallengeUrl("https://x.test/second-opinion?challenge=old#top", c)).toBe(
      `https://x.test/second-opinion?challenge=${value}`,
    );
  });

  it("keeps the friend's points within a point of the sender's own", () => {
    const c = secondChallengeFrom(GAME);
    for (const [i, r] of GAME.entries()) {
      const pin = secondFriendPin(c, i)!;
      expect(pin.kept).toBe(r.kept);
      expect(Math.abs(pin.score - r.score)).toBeLessThanOrEqual(1);
    }
    expect(secondFriendPin(c, 5)).toBeNull();
  });

  it("round-trips a game dealt from the real catalog", () => {
    const ids = bundledSecondIds.slice(0, 5);
    const c: SecondChallenge = {
      ids,
      plays: [
        { kept: true, tenths: 0 },
        { kept: false, tenths: 12 },
        { kept: true, tenths: 3456 },
        { kept: false, tenths: 200500 },
        { kept: false, tenths: 99 },
      ],
    };
    expect(parseSecondChallenge(encodeSecondChallenge(c), bundledSecondIds)).toEqual({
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
      "a1.b2.c3.d4.e5_1.2.3.4.k05",
      "a1.b2.c3.d4.e5_1.2.3.4.kk5",
      "a1.b2.c3.d4.e5_1.2.3.4.k",
      "a1.b2.c3.d4.e5_1.2.3.4.5k",
      "a1.b2.c3.d4.e5_1.2.3.4.200501",
      "a1.b2.c3.d4.e5_1.2.3.4.k200501",
      "a1.b2.c3.d4.e/5_1.2.3.4.5",
    ]) {
      expect(parseSecondChallenge(bad, IDS)).toEqual({ ok: false, reason: "malformed" });
    }
    expect(parseSecondChallenge("a1.b2.c3.d4.zz_1.2.3.4.k5", IDS)).toEqual({
      ok: false,
      reason: "missing",
    });
  });
});

describe("the scores and words", () => {
  const c: SecondChallenge = {
    ids: IDS,
    plays: [
      { kept: false, tenths: 0 },
      { kept: true, tenths: 1000 },
      { kept: true, tenths: 1000 },
      { kept: false, tenths: 1000 },
      { kept: false, tenths: 1000 },
    ],
  };
  const theirs = 5000 + 4 * scoreDistance(100);

  it("works the friend's points out from the distances", () => {
    expect(secondChallengeScore(c)).toBe(theirs);
    expect(secondChallengeScore(c, 1)).toBe(5000);
    expect(secondChallengeScore(c, 0)).toBe(0);
    expect(secondChallengeScore(c, 9)).toBe(theirs);
  });

  it("words the friend's pin against Atlas's on the same photo", () => {
    const pts = scoreDistance(100).toLocaleString("en-US");
    expect(secondFriendWords(secondFriendPin(c, 1)!, 100, "km")).toBe(
      `kept Atlas's pin, 100 km away, ${pts} points`,
    );
    expect(secondFriendWords(secondFriendPin(c, 3)!, 420, "km")).toBe(
      `moved it 100 km away, ${pts} points, 320 km nearer than Atlas's`,
    );
    expect(secondFriendWords(secondFriendPin(c, 3)!, 40, "km")).toBe(
      `moved it 100 km away, ${pts} points, 60 km further than Atlas's`,
    );
    // Within a kilometre of Atlas's distance is level, as on your own answer.
    expect(secondFriendWords(secondFriendPin(c, 3)!, 100.4, "km")).toBe(
      `moved it 100 km away, ${pts} points, as near as Atlas's`,
    );
    expect(secondFriendWords(secondFriendPin(c, 0)!, 1, "mi")).toMatch(
      /^moved it 0 ft away, 5,000 points, 0\.6 mi nearer than Atlas's$/,
    );
  });

  it("calls the game and words the end line", () => {
    const won = IDS.map((id) => moved(id, 0));
    expect(secondChallengeOutcome(won, c)).toBe("won");
    expect(secondChallengeLine(won, c)).toBe(
      `You beat your friend's ${theirs.toLocaleString("en-US")} by ${(25000 - theirs).toLocaleString("en-US")}.`,
    );
    const lost = IDS.map((id) => kept(id));
    expect(secondChallengeOutcome(lost, c)).toBe("lost");
    expect(secondChallengeLine(lost, c)).toMatch(/^Your friend's [\d,]+ wins, by [\d,]+\.$/);
    const level = secondChallengeFrom(won);
    expect(secondChallengeOutcome(won, level)).toBe("tied");
    expect(secondChallengeLine(won, level)).toBe("A dead heat: you both scored 25,000.");
  });

  it("sends a message of numbers and the link, and answers a challenge", () => {
    const fresh = secondChallengeText(GAME, "https://x.test/second-opinion");
    const lines = fresh.split("\n");
    expect(lines[0]).toMatch(
      /^Whereabout · Second opinion: [\d,]+ points, moving 3 of Atlas's 5 pins\.$/,
    );
    expect(lines[1]).toBe("Same five photos, Atlas pins first: keep its pin or overrule it?");
    expect(lines[2]).toBe(
      secondChallengeUrl("https://x.test/second-opinion", secondChallengeFrom(GAME)),
    );
    expect(lines).toHaveLength(3);
    const reply = secondChallengeText(
      IDS.map((id) => moved(id, 0)),
      "https://x.test/second-opinion?challenge=x",
      c,
    );
    expect(reply.split("\n")[1]).toBe(
      `That beats your ${theirs.toLocaleString("en-US")}. Your turn to overrule it.`,
    );
    expect(reply.split("\n")[2]).toMatch(/\?challenge=a1\.b2\.c3\.d4\.e5_0\.0\.0\.0\.0$/);
  });

  it("draws a head-to-head of points and kept or moved, never a photo", () => {
    const h = secondHeadToHead(GAME, c, "https://x.test/second-opinion");
    expect(h.game).toBe("Second opinion");
    expect(h.rows).toHaveLength(5);
    expect(h.rows[1]).toEqual({
      label: "Photo 2",
      you: "5,000 · moved",
      friend: `${scoreDistance(100).toLocaleString("en-US")} · kept`,
      winner: "you",
    });
    expect(h.rows[0]!.friend).toBe("5,000 · moved");
    expect(h.rows[0]!.winner).toBe("friend");
    for (const row of h.rows)
      for (const id of IDS) expect(`${row.you} | ${row.friend}`).not.toContain(id);
  });
});
