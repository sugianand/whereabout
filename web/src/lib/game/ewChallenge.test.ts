import { describe, expect, it } from "vitest";

import { headToHeadLayout } from "@/lib/headToHead";

import {
  dealEastWest,
  meridianSideOf,
  judgeEastWest,
  type EastWestMap,
  type EastWestResult,
} from "./eastWest";
import {
  EW_CHALLENGE_PHOTOS,
  encodeEwChallenge,
  ewChallengeFrom,
  ewChallengeLine,
  ewChallengeOrder,
  ewChallengeOutcome,
  ewChallengeText,
  ewChallengeUrl,
  ewEndsOnMiss,
  ewFriendWords,
  ewHeadToHead,
  parseEwChallenge,
  type EwChallenge,
} from "./ewChallenge";

const MAP: EastWestMap = {
  e1: { lng: 2.35, atlasLng: 4.9 },
  e2: { lng: 139.7, atlasLng: -170 },
  e3: { lng: 31.2, atlasLng: null },
  w1: { lng: -58.4, atlasLng: -60 },
  w2: { lng: -3.7, atlasLng: 1.2 },
  w3: { lng: -122.4, atlasLng: -118 },
};
// Seed 5 deals all six photos.
const SEED = 5;
const DEAL = dealEastWest(MAP, SEED);
const HREF = "https://example.org/whereabout/east-or-west/?x=1#top";

const flip = (id: string) => (meridianSideOf(MAP[id]!.lng) === "east" ? "west" : "east");

/** A run on the deal: `right` right calls, then a miss unless it ran out of photos. */
function run(right: number, order: readonly string[] = DEAL): EastWestResult[] {
  return order
    .slice(0, right + 1)
    .map((id, i) =>
      judgeEastWest(id, i < right ? meridianSideOf(MAP[id]!.lng) : flip(id), MAP[id]!),
    );
}

// Two right, then the miss on the third photo.
const C: EwChallenge = { ids: DEAL.slice(0, 3), seed: SEED, streak: 2 };
const VALUE = `${DEAL.slice(0, 3).join(".")}_5_2`;

describe("East or west? challenge links", () => {
  it("round-trip the photos, the seed in base 36 and the streak", () => {
    expect(DEAL.length).toBeGreaterThanOrEqual(4);
    expect(encodeEwChallenge(C)).toBe(VALUE);
    expect(parseEwChallenge(VALUE, MAP)).toEqual({ ok: true, challenge: C });
    const big = { ...C, seed: 2 ** 32 - 1 };
    expect(parseEwChallenge(encodeEwChallenge(big), MAP)).toEqual({
      ok: true,
      challenge: big,
    });
    expect(ewChallengeUrl(HREF, C)).toBe(
      `https://example.org/whereabout/east-or-west/?challenge=${VALUE}`,
    );
  });

  it("are made from a finished run: its photos up to the miss, its seed and its streak", () => {
    expect(ewChallengeFrom(SEED, run(2))).toEqual(C);
    expect(ewEndsOnMiss(C)).toBe(true);
    // A run that called every photo it was dealt has no miss to show.
    const cleared = run(DEAL.length).slice(0, DEAL.length);
    const all = ewChallengeFrom(SEED, cleared);
    expect(all).toEqual({ ids: DEAL, seed: SEED, streak: DEAL.length });
    expect(ewEndsOnMiss(all)).toBe(false);
  });

  it("name at most the link's photos, keeping the whole streak of a longer run", () => {
    const ids = Array.from({ length: 70 }, (_, i) => `e${i}`);
    const results = ids.map((id) => judgeEastWest(id, "east", { lng: 10, atlasLng: null }));
    const c = ewChallengeFrom(1, results);
    expect(c.ids).toHaveLength(EW_CHALLENGE_PHOTOS);
    expect(c.streak).toBe(70);
    const map = Object.fromEntries(ids.map((id) => [id, { lng: 10, atlasLng: null }]));
    expect(parseEwChallenge(encodeEwChallenge(c), map)).toEqual({ ok: true, challenge: c });
  });

  it("set aside a link that isn't one, or a streak its photos couldn't give", () => {
    const ids = DEAL.slice(0, 3).join(".");
    for (const bad of [
      "",
      "e1",
      `${ids}_5`,
      `${ids}_5_2_9`,
      `${ids}_5_0`, // three photos can't end a run with none right
      `${ids}_5_4`,
      `${ids}_5_-1`,
      `${ids}_5_x`,
      `${ids}_ZZ_2`,
      `${ids}_1z141z3x_2`,
      `${ids}_2i0kxa_2`.replace("2i0kxa", (2 ** 32).toString(36)),
      `e1.e1_5_1`,
      `e1.bad/id_5_1`,
      `${Array.from({ length: 61 }, (_, i) => `x${i}`).join(".")}_5_60`,
    ]) {
      expect(parseEwChallenge(bad, MAP), bad).toEqual({ ok: false, reason: "malformed" });
    }
  });

  it("are missing when a photo is no longer dealt, inherited keys included", () => {
    expect(parseEwChallenge("e1.gone_5_1", MAP)).toEqual({ ok: false, reason: "missing" });
    expect(parseEwChallenge("e1.constructor_5_1", MAP)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("deal the friend the sender's photos first, then the rest of the seed's deal", () => {
    expect(ewChallengeOrder(C, MAP)).toEqual(DEAL);
    // Photos named out of the deal's order still come first, each photo once.
    const odd = { ...C, ids: ["w3", "e3"], streak: 1 };
    const order = ewChallengeOrder(odd, MAP);
    expect(order.slice(0, 2)).toEqual(["w3", "e3"]);
    expect([...order].sort()).toEqual(Object.keys(MAP).sort());
  });

  it("say what the sender called on each photo, where their run ended and past it", () => {
    const t = (i: number) => meridianSideOf(MAP[DEAL[i]!]!.lng);
    expect(ewFriendWords(C, 0, t(0))).toBe(`Your friend called it ${t(0)}, and got it.`);
    expect(ewFriendWords(C, 2, t(2))).toBe(
      `Your friend called it ${flip(DEAL[2]!)}: wrong. Their run ended here, at 2 in a row.`,
    );
    expect(ewFriendWords(C, 3, t(3))).toBe("You're past your friend's 2 in a row.");
  });

  it("judge the run against the friend's streak", () => {
    expect(ewChallengeOutcome(3, C)).toBe("won");
    expect(ewChallengeOutcome(1, C)).toBe("lost");
    expect(ewChallengeOutcome(2, C)).toBe("tied");
    expect(ewChallengeLine(3, C)).toBe("You beat your friend's 2 in a row by 1.");
    expect(ewChallengeLine(0, C)).toBe("Your friend's 2 in a row wins, by 2.");
    expect(ewChallengeLine(2, C)).toBe("A dead heat: you both called 2 in a row.");
  });

  it("send the run with Atlas's tally and the link, naming no place or side", () => {
    const results = run(2);
    const text = ewChallengeText(SEED, results, HREF);
    const atlas = results.filter((r) => r.atlas !== null);
    const atlasRight = atlas.filter((r) => r.atlas === r.truth).length;
    expect(text.split("\n")).toEqual([
      `Whereabout · East or west?: I called 2 in a row. Atlas got ${atlasRight} of the ${atlas.length} it pinned.`,
      "Same photos, same order: east or west of Greenwich, until your first miss.",
      `https://example.org/whereabout/east-or-west/?challenge=${VALUE}`,
    ]);
    expect(text).not.toMatch(/Place|°/);
    // Answering a challenge says how it went.
    expect(ewChallengeText(SEED, run(3), HREF, C)).toContain("That beats your 2.");
    expect(ewChallengeText(SEED, run(1), HREF, C)).toContain("Your 2 wins this time.");
    expect(ewChallengeText(SEED, run(2), HREF, C)).toContain("We tied.");
  });

  it("draw both runs photo by photo, to where the longer one ended", () => {
    const h = ewHeadToHead(run(3), C, HREF);
    expect(h.game).toBe("East or west?");
    expect([h.youTotal, h.friendTotal, h.outcome]).toEqual(["3 in a row", "2 in a row", "won"]);
    expect(h.rows.map((r) => r.label)).toEqual(["Photo 1", "Photo 2", "Photo 3", "Photo 4"]);
    expect(h.rows[2]).toMatchObject({ you: "Right", friend: "Wrong", winner: "you" });
    expect(h.rows[3]).toMatchObject({ you: "Wrong", winner: "none" });
    expect(() => headToHeadLayout(h)).not.toThrow();
  });
});
