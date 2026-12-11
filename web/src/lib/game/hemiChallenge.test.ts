import { describe, expect, it } from "vitest";

import { headToHeadLayout } from "@/lib/headToHead";

import {
  dealHemisphere,
  hemisphereOf,
  judgeHemisphere,
  type HemisphereMap,
  type HemisphereResult,
} from "./hemisphere";
import {
  HEMI_CHALLENGE_PHOTOS,
  encodeHemiChallenge,
  hemiChallengeFrom,
  hemiChallengeLine,
  hemiChallengeOrder,
  hemiChallengeOutcome,
  hemiChallengeText,
  hemiChallengeUrl,
  hemiEndsOnMiss,
  hemiFriendWords,
  hemiHeadToHead,
  parseHemiChallenge,
  type HemiChallenge,
} from "./hemiChallenge";

const MAP: HemisphereMap = {
  n1: { lat: 48.9, atlasLat: 51 },
  n2: { lat: 12.5, atlasLat: -3 },
  n3: { lat: 64.1, atlasLat: null },
  s1: { lat: -33.9, atlasLat: -30 },
  s2: { lat: -14.2, atlasLat: -20 },
  s3: { lat: -41.3, atlasLat: -38 },
};
// Seed 5 deals all six photos.
const SEED = 5;
const DEAL = dealHemisphere(MAP, SEED);
const HREF = "https://example.org/whereabout/north-or-south/?x=1#top";

const flip = (id: string) => (hemisphereOf(MAP[id]!.lat) === "north" ? "south" : "north");

/** A run on the deal: `right` right calls, then a miss unless it ran out of photos. */
function run(right: number, order: readonly string[] = DEAL): HemisphereResult[] {
  return order
    .slice(0, right + 1)
    .map((id, i) =>
      judgeHemisphere(id, i < right ? hemisphereOf(MAP[id]!.lat) : flip(id), MAP[id]!),
    );
}

// Two right, then the miss on the third photo.
const C: HemiChallenge = { ids: DEAL.slice(0, 3), seed: SEED, streak: 2 };
const VALUE = `${DEAL.slice(0, 3).join(".")}_5_2`;

describe("North or south? challenge links", () => {
  it("round-trip the photos, the seed in base 36 and the streak", () => {
    expect(DEAL.length).toBeGreaterThanOrEqual(4);
    expect(encodeHemiChallenge(C)).toBe(VALUE);
    expect(parseHemiChallenge(VALUE, MAP)).toEqual({ ok: true, challenge: C });
    const big = { ...C, seed: 2 ** 32 - 1 };
    expect(parseHemiChallenge(encodeHemiChallenge(big), MAP)).toEqual({
      ok: true,
      challenge: big,
    });
    expect(hemiChallengeUrl(HREF, C)).toBe(
      `https://example.org/whereabout/north-or-south/?challenge=${VALUE}`,
    );
  });

  it("are made from a finished run: its photos up to the miss, its seed and its streak", () => {
    expect(hemiChallengeFrom(SEED, run(2))).toEqual(C);
    expect(hemiEndsOnMiss(C)).toBe(true);
    // A run that called every photo it was dealt has no miss to show.
    const cleared = run(DEAL.length).slice(0, DEAL.length);
    const all = hemiChallengeFrom(SEED, cleared);
    expect(all).toEqual({ ids: DEAL, seed: SEED, streak: DEAL.length });
    expect(hemiEndsOnMiss(all)).toBe(false);
  });

  it("name at most the link's photos, keeping the whole streak of a longer run", () => {
    const ids = Array.from({ length: 70 }, (_, i) => `n${i}`);
    const results = ids.map((id) => judgeHemisphere(id, "north", { lat: 10, atlasLat: null }));
    const c = hemiChallengeFrom(1, results);
    expect(c.ids).toHaveLength(HEMI_CHALLENGE_PHOTOS);
    expect(c.streak).toBe(70);
    const map = Object.fromEntries(ids.map((id) => [id, { lat: 10, atlasLat: null }]));
    expect(parseHemiChallenge(encodeHemiChallenge(c), map)).toEqual({ ok: true, challenge: c });
  });

  it("set aside a link that isn't one, or a streak its photos couldn't give", () => {
    const ids = DEAL.slice(0, 3).join(".");
    for (const bad of [
      "",
      "n1",
      `${ids}_5`,
      `${ids}_5_2_9`,
      `${ids}_5_0`, // three photos can't end a run with none right
      `${ids}_5_4`,
      `${ids}_5_-1`,
      `${ids}_5_x`,
      `${ids}_ZZ_2`,
      `${ids}_1z141z3x_2`,
      `${ids}_2i0kxa_2`.replace("2i0kxa", (2 ** 32).toString(36)),
      `n1.n1_5_1`,
      `n1.bad/id_5_1`,
      `${Array.from({ length: 61 }, (_, i) => `x${i}`).join(".")}_5_60`,
    ]) {
      expect(parseHemiChallenge(bad, MAP), bad).toEqual({ ok: false, reason: "malformed" });
    }
  });

  it("are missing when a photo is no longer dealt, inherited keys included", () => {
    expect(parseHemiChallenge("n1.gone_5_1", MAP)).toEqual({ ok: false, reason: "missing" });
    expect(parseHemiChallenge("n1.constructor_5_1", MAP)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("deal the friend the sender's photos first, then the rest of the seed's deal", () => {
    expect(hemiChallengeOrder(C, MAP)).toEqual(DEAL);
    // Photos named out of the deal's order still come first, each photo once.
    const odd = { ...C, ids: ["s3", "n3"], streak: 1 };
    const order = hemiChallengeOrder(odd, MAP);
    expect(order.slice(0, 2)).toEqual(["s3", "n3"]);
    expect([...order].sort()).toEqual(Object.keys(MAP).sort());
  });

  it("say what the sender called on each photo, where their run ended and past it", () => {
    const t = (i: number) => hemisphereOf(MAP[DEAL[i]!]!.lat);
    expect(hemiFriendWords(C, 0, t(0))).toBe(`Your friend called it ${t(0)}, and got it.`);
    expect(hemiFriendWords(C, 2, t(2))).toBe(
      `Your friend called it ${flip(DEAL[2]!)}: wrong. Their run ended here, at 2 in a row.`,
    );
    expect(hemiFriendWords(C, 3, t(3))).toBe("You're past your friend's 2 in a row.");
  });

  it("judge the run against the friend's streak", () => {
    expect(hemiChallengeOutcome(3, C)).toBe("won");
    expect(hemiChallengeOutcome(1, C)).toBe("lost");
    expect(hemiChallengeOutcome(2, C)).toBe("tied");
    expect(hemiChallengeLine(3, C)).toBe("You beat your friend's 2 in a row by 1.");
    expect(hemiChallengeLine(0, C)).toBe("Your friend's 2 in a row wins, by 2.");
    expect(hemiChallengeLine(2, C)).toBe("A dead heat: you both called 2 in a row.");
  });

  it("send the run with Atlas's tally and the link, naming no place or side", () => {
    const results = run(2);
    const text = hemiChallengeText(SEED, results, HREF);
    const atlas = results.filter((r) => r.atlas !== null);
    const atlasRight = atlas.filter((r) => r.atlas === r.truth).length;
    expect(text.split("\n")).toEqual([
      `Whereabout · North or south?: I called 2 in a row. Atlas got ${atlasRight} of the ${atlas.length} it pinned.`,
      "Same photos, same order: north or south of the equator, until your first miss.",
      `https://example.org/whereabout/north-or-south/?challenge=${VALUE}`,
    ]);
    expect(text).not.toMatch(/Place|°/);
    // Answering a challenge says how it went.
    expect(hemiChallengeText(SEED, run(3), HREF, C)).toContain("That beats your 2.");
    expect(hemiChallengeText(SEED, run(1), HREF, C)).toContain("Your 2 wins this time.");
    expect(hemiChallengeText(SEED, run(2), HREF, C)).toContain("We tied.");
  });

  it("draw both runs photo by photo, to where the longer one ended", () => {
    const h = hemiHeadToHead(run(3), C, HREF);
    expect(h.game).toBe("North or south?");
    expect([h.youTotal, h.friendTotal, h.outcome]).toEqual(["3 in a row", "2 in a row", "won"]);
    expect(h.rows.map((r) => r.label)).toEqual(["Photo 1", "Photo 2", "Photo 3", "Photo 4"]);
    expect(h.rows[2]).toMatchObject({ you: "Right", friend: "Wrong", winner: "you" });
    expect(h.rows[3]).toMatchObject({ you: "Wrong", winner: "none" });
    expect(() => headToHeadLayout(h)).not.toThrow();
  });
});
