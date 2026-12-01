import { describe, expect, it } from "vitest";

import { scoreDistance } from "@/lib/geo";

import { bundledLuckIds } from "./bundled";
import {
  encodeLuckChallenge,
  luckChallengeFrom,
  luckChallengeLine,
  luckChallengeOutcome,
  luckChallengeScore,
  luckChallengeText,
  luckChallengeUrl,
  luckFriendWords,
  luckHeadToHead,
  parseLuckChallenge,
} from "./luckChallenge";
import type { LuckPlay, LuckResult } from "./pushLuck";
import { luckPoints } from "./pushLuck";

const SEED = 123456789;
const IDS = bundledLuckIds.slice(0, 5);
const PIN = { lng: 0, lat: 0 };

const result = (id: string, play: LuckPlay): LuckResult => ({
  id,
  play,
  points: luckPoints(play),
  at: play.went === 3 ? PIN : null,
  atlas: null,
});

// Banked the continent, lost at the country, a pin 123.44 km off, the country banked, a far pin.
const GAME: LuckResult[] = [
  result(IDS[0]!, { went: 1, right: true, km: null }),
  result(IDS[1]!, { went: 2, right: false, km: null }),
  result(IDS[2]!, { went: 3, right: true, km: 123.44 }),
  result(IDS[3]!, { went: 2, right: true, km: null }),
  result(IDS[4]!, { went: 3, right: false, km: 1500 }),
];
const CHALLENGE = luckChallengeFrom(SEED, GAME);
const VALUE = encodeLuckChallenge(CHALLENGE);
const THEIRS = 1000 + 3000 + scoreDistance(123.4) + 3000;

describe("a Push your luck challenge link", () => {
  it("carries the seed, the photos and each play, pins to a tenth of a km, and reads back", () => {
    expect(VALUE).toBe(`${SEED}_${IDS.join(".")}_1r.2w.p1234.2r.p15000`);
    expect(CHALLENGE.plays[2]).toEqual({ went: 3, right: true, km: 123.4 });
    expect(parseLuckChallenge(VALUE, bundledLuckIds)).toEqual({ ok: true, challenge: CHALLENGE });
  });

  it("refuses links that aren't a whole challenge", () => {
    const ids = IDS.join(".");
    const bad = [
      "",
      `${SEED}_${ids}`,
      `${SEED}_${ids}_1r.2w.p1234.2r.p15000_x`,
      `01_${ids}_1r.2w.p1234.2r.p15000`,
      `${2 ** 32}_${ids}_1r.2w.p1234.2r.p15000`,
      `${SEED}_${IDS.slice(1).join(".")}_1r.2w.p1234.2r.p15000`,
      `${SEED}_${[IDS[0], ...IDS.slice(0, 4)].join(".")}_1r.2w.p1234.2r.p15000`,
      `${SEED}_${ids}_1r.2w.p1234.2r`,
      `${SEED}_${ids}_3r.2w.p1234.2r.p15000`,
      `${SEED}_${ids}_1x.2w.p1234.2r.p15000`,
      `${SEED}_${ids}_1r.2w.p01.2r.p15000`,
      `${SEED}_${ids}_1r.2w.p200501.2r.p15000`,
      `${SEED}_${ids}_1r.2w.p-5.2r.p15000`,
    ];
    for (const value of bad) {
      expect(parseLuckChallenge(value, bundledLuckIds)).toEqual({ ok: false, reason: "malformed" });
    }
  });

  it("sets aside photos that aren't dealt any more", () => {
    const value = VALUE.replace(IDS[0]!, "nope");
    expect(parseLuckChallenge(value, bundledLuckIds)).toEqual({ ok: false, reason: "missing" });
  });

  it("works a pin's rightness out from its distance, not the link", () => {
    const parsed = parseLuckChallenge(
      `${SEED}_${IDS.join(".")}_p10001.p10000.1r.1r.1r`,
      bundledLuckIds,
    );
    if (!parsed.ok) throw new Error("expected a challenge");
    expect(parsed.challenge.plays.slice(0, 2)).toEqual([
      { went: 3, right: false, km: 1000.1 },
      { went: 3, right: true, km: 1000 },
    ]);
  });

  it("puts only the challenge in the address", () => {
    expect(luckChallengeUrl("https://x.test/push-your-luck?challenge=old#top", CHALLENGE)).toBe(
      `https://x.test/push-your-luck?challenge=${VALUE}`,
    );
  });
});

describe("the friend's points and words", () => {
  it("works the points out from the plays", () => {
    expect(luckChallengeScore(CHALLENGE)).toBe(THEIRS);
    expect(luckChallengeScore(CHALLENGE, 2)).toBe(1000);
    expect(luckFriendWords(CHALLENGE.plays[0]!, "km")).toBe("banked 1,000");
    expect(luckFriendWords(CHALLENGE.plays[1]!, "km")).toBe("lost the pot at the country");
    expect(luckFriendWords({ went: 1, right: false, km: null }, "km")).toBe(
      "lost the pot at the continent",
    );
    expect(luckFriendWords(CHALLENGE.plays[2]!, "km")).toBe(
      `pinned 123 km away, +${(3000 + scoreDistance(123.4)).toLocaleString("en-US")}`,
    );
    expect(luckFriendWords(CHALLENGE.plays[4]!, "km")).toBe("pinned 1,500 km away, lost the pot");
  });

  it("calls the game and says by how much", () => {
    const better = GAME.map((r) => result(r.id, { went: 3, right: true, km: 0 }));
    expect(luckChallengeOutcome(better, CHALLENGE)).toBe("won");
    expect(luckChallengeLine(better, CHALLENGE)).toBe(
      `You beat your friend's ${THEIRS.toLocaleString("en-US")} by ${(40000 - THEIRS).toLocaleString("en-US")}.`,
    );
    const worse = GAME.map((r) => result(r.id, { went: 1, right: false, km: null }));
    expect(luckChallengeLine(worse, CHALLENGE)).toMatch(/^Your friend's [\d,]+ wins, by [\d,]+\.$/);
    expect(luckChallengeLine(GAME, CHALLENGE)).toMatch(/^A dead heat|^You beat|^Your friend/);
  });
});

describe("the message and the head-to-head", () => {
  it("sends the points and a link to the same game, and answers back", () => {
    const text = luckChallengeText(SEED, GAME, "https://x.test/push-your-luck");
    const lines = text.split("\n");
    expect(lines[1]).toBe("Same five photos: how far will you push your luck?");
    expect(lines[2]).toBe(`https://x.test/push-your-luck?challenge=${VALUE}`);
    const better = GAME.map((r) => result(r.id, { went: 3, right: true, km: 0 }));
    const back = luckChallengeText(SEED, better, "https://x.test/push-your-luck", CHALLENGE);
    expect(back.split("\n")[1]).toBe(
      `That beats your ${THEIRS.toLocaleString("en-US")}. Your turn to push it.`,
    );
    expect(back).toMatch(/_p0\.p0\.p0\.p0\.p0$/);
  });

  it("sets each photo's points and how far it went side by side", () => {
    const mine = GAME.map((r, i) =>
      i === 1 ? result(r.id, { went: 2, right: true, km: null }) : r,
    );
    const h = luckHeadToHead(mine, CHALLENGE, "https://x.test/push-your-luck");
    expect(h.game).toBe("Push your luck");
    expect(h.outcome).toBe("won");
    expect(h.rows[0]).toEqual({
      label: "Photo 1",
      you: "1,000 · banked",
      friend: "1,000 · banked",
      winner: "tie",
    });
    expect(h.rows[1]).toEqual({
      label: "Photo 2",
      you: "3,000 · banked",
      friend: "0 · lost",
      winner: "you",
    });
    expect(h.rows[2]!.you).toMatch(/^[\d,]+ · pin$/);
  });
});
