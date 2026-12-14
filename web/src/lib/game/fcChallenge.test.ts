import { describe, expect, it } from "vitest";

import { headToHeadLayout } from "@/lib/headToHead";

import {
  CORNERS,
  CORNER_NAME,
  cornerOf,
  dealFourCorners,
  judgeFourCorners,
  type Corner,
  type FourCornersMap,
  type FourCornersResult,
} from "./fourCorners";
import {
  FC_CHALLENGE_PHOTOS,
  encodeFcChallenge,
  fcChallengeFrom,
  fcChallengeLine,
  fcChallengeOrder,
  fcChallengeOutcome,
  fcChallengeText,
  fcChallengeUrl,
  fcEndsOnMiss,
  fcFriendWords,
  fcHeadToHead,
  parseFcChallenge,
  type FcChallenge,
} from "./fcChallenge";

const MAP: FourCornersMap = {
  ne1: { lat: 48.9, lng: 2.4, atlas: { lat: 52.4, lng: 4.9 } },
  ne2: { lat: 35.7, lng: 139.7, atlas: { lat: 35, lng: -170 } },
  ne3: { lat: 30, lng: 31.2, atlas: null },
  nw1: { lat: 40.4, lng: -3.7, atlas: { lat: 40, lng: 1.2 } },
  nw2: { lat: 37.8, lng: -122.4, atlas: { lat: 34, lng: -118 } },
  nw3: { lat: 45.5, lng: -73.6, atlas: null },
  sw1: { lat: -34.6, lng: -58.4, atlas: { lat: -33, lng: -60 } },
  sw2: { lat: -12, lng: -77, atlas: { lat: 4, lng: -74 } },
  sw3: { lat: -22.9, lng: -43.2, atlas: null },
  se1: { lat: -33.9, lng: 151.2, atlas: { lat: -37.8, lng: 145 } },
  se2: { lat: -33.9, lng: 18.4, atlas: { lat: 6.5, lng: 3.4 } },
  se3: { lat: -6.2, lng: 106.8, atlas: null },
};
// The first seed whose deal runs to at least five photos, so a run can pass the sender's miss.
const SEED = Array.from({ length: 200 }, (_, s) => s).find(
  (s) => dealFourCorners(MAP, s).length >= 5,
)!;
const DEAL = dealFourCorners(MAP, SEED);
const HREF = "https://example.org/whereabout/four-corners/?x=1#top";

const truthOf = (id: string) => cornerOf(MAP[id]!);
/** A quarter other than the photo's. */
const other = (id: string): Corner => CORNERS.find((c) => c !== truthOf(id))!;

/** A run on the deal: `right` right calls, then a miss unless it ran out of photos. */
function run(right: number, order: readonly string[] = DEAL): FourCornersResult[] {
  return order
    .slice(0, right + 1)
    .map((id, i) => judgeFourCorners(id, i < right ? truthOf(id) : other(id), MAP[id]!));
}

// Two right, then the miss on the third photo.
const C: FcChallenge = { ids: DEAL.slice(0, 3), seed: SEED, streak: 2 };
const VALUE = `${DEAL.slice(0, 3).join(".")}_${SEED.toString(36)}_2`;

describe("Four corners challenge links", () => {
  it("round-trip the photos, the seed in base 36 and the streak", () => {
    expect(encodeFcChallenge(C)).toBe(VALUE);
    expect(parseFcChallenge(VALUE, MAP)).toEqual({ ok: true, challenge: C });
    const big = { ...C, seed: 2 ** 32 - 1 };
    expect(parseFcChallenge(encodeFcChallenge(big), MAP)).toEqual({ ok: true, challenge: big });
    expect(fcChallengeUrl(HREF, C)).toBe(
      `https://example.org/whereabout/four-corners/?challenge=${VALUE}`,
    );
  });

  it("are made from a finished run: its photos up to the miss, its seed and its streak", () => {
    expect(fcChallengeFrom(SEED, run(2))).toEqual(C);
    expect(fcEndsOnMiss(C)).toBe(true);
    // A run that called every photo it was dealt has no miss to show.
    const all = fcChallengeFrom(SEED, run(DEAL.length).slice(0, DEAL.length));
    expect(all).toEqual({ ids: DEAL, seed: SEED, streak: DEAL.length });
    expect(fcEndsOnMiss(all)).toBe(false);
  });

  it("name at most the link's photos, keeping the whole streak of a longer run", () => {
    const ids = Array.from({ length: 70 }, (_, i) => `n${i}`);
    const entry = { lat: 10, lng: 10, atlas: null };
    const c = fcChallengeFrom(
      1,
      ids.map((id) => judgeFourCorners(id, "ne", entry)),
    );
    expect(c.ids).toHaveLength(FC_CHALLENGE_PHOTOS);
    expect(c.streak).toBe(70);
    const map = Object.fromEntries(ids.map((id) => [id, entry]));
    expect(parseFcChallenge(encodeFcChallenge(c), map)).toEqual({ ok: true, challenge: c });
  });

  it("set aside a link that isn't one, or a streak its photos couldn't give", () => {
    const ids = DEAL.slice(0, 3).join(".");
    for (const bad of [
      "",
      "ne1",
      `${ids}_5`,
      `${ids}_5_2_9`,
      `${ids}_5_0`, // three photos can't end a run with none right
      `${ids}_5_4`,
      `${ids}_5_-1`,
      `${ids}_ZZ_2`,
      `${ids}_${(2 ** 32).toString(36)}_2`,
      "ne1.ne1_5_1",
      "ne1.bad/id_5_1",
      `${Array.from({ length: 61 }, (_, i) => `x${i}`).join(".")}_5_60`,
    ]) {
      expect(parseFcChallenge(bad, MAP), bad).toEqual({ ok: false, reason: "malformed" });
    }
  });

  it("are missing when a photo is no longer dealt, inherited keys included", () => {
    expect(parseFcChallenge("ne1.gone_5_1", MAP)).toEqual({ ok: false, reason: "missing" });
    expect(parseFcChallenge("ne1.constructor_5_1", MAP)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("deal the friend the sender's photos first, then the rest of the seed's deal", () => {
    expect(fcChallengeOrder(C, MAP)).toEqual(DEAL);
    // Photos named out of the deal's order still come first, each photo once.
    const odd = { ...C, ids: ["sw3", "ne3"], streak: 1 };
    const order = fcChallengeOrder(odd, MAP);
    expect(order.slice(0, 2)).toEqual(["sw3", "ne3"]);
    expect(new Set(order).size).toBe(order.length);
  });

  it("say what the sender called on each photo, where their run ended and past it", () => {
    const t = (i: number) => truthOf(DEAL[i]!);
    expect(fcFriendWords(C, 0, t(0))).toBe(
      `Your friend called it ${CORNER_NAME[t(0)].toLowerCase()}, and got it.`,
    );
    expect(fcFriendWords(C, 2, t(2))).toBe(
      "Your friend called this one wrong. Their run ended here, at 2 in a row.",
    );
    expect(fcFriendWords(C, 3, t(3))).toBe("You're past your friend's 2 in a row.");
  });

  it("judge the run against the friend's streak", () => {
    expect(fcChallengeOutcome(3, C)).toBe("won");
    expect(fcChallengeOutcome(1, C)).toBe("lost");
    expect(fcChallengeOutcome(2, C)).toBe("tied");
    expect(fcChallengeLine(3, C)).toBe("You beat your friend's 2 in a row by 1.");
    expect(fcChallengeLine(0, C)).toBe("Your friend's 2 in a row wins, by 2.");
    expect(fcChallengeLine(2, C)).toBe("A dead heat: you both called 2 in a row.");
  });

  it("send the run with Atlas's tally and the link, naming no place or quarter", () => {
    const results = run(2);
    const text = fcChallengeText(SEED, results, HREF);
    const atlas = results.filter((r) => r.atlas !== null);
    const atlasRight = atlas.filter((r) => r.atlas === r.truth).length;
    const atlasPart =
      atlas.length > 0 ? ` Atlas got ${atlasRight} of the ${atlas.length} it pinned.` : "";
    expect(text.split("\n")).toEqual([
      `Whereabout · Four corners: I called 2 in a row.${atlasPart}`,
      "Same photos, same order: each one's quarter of the globe, until your first miss.",
      `https://example.org/whereabout/four-corners/?challenge=${VALUE}`,
    ]);
    expect(text).not.toMatch(/°|north|south/i);
    // Answering a challenge says how it went.
    expect(fcChallengeText(SEED, run(3), HREF, C)).toContain("That beats your 2.");
    expect(fcChallengeText(SEED, run(1), HREF, C)).toContain("Your 2 wins this time.");
    expect(fcChallengeText(SEED, run(2), HREF, C)).toContain("We tied.");
  });

  it("draw both runs photo by photo, to where the longer one ended", () => {
    const h = fcHeadToHead(run(3), C, HREF);
    expect(h.game).toBe("Four corners");
    expect([h.youTotal, h.friendTotal, h.outcome]).toEqual(["3 in a row", "2 in a row", "won"]);
    expect(h.rows.map((r) => r.label)).toEqual(["Photo 1", "Photo 2", "Photo 3", "Photo 4"]);
    expect(h.rows[2]).toMatchObject({ you: "Right", friend: "Wrong", winner: "you" });
    expect(h.rows[3]).toMatchObject({ you: "Wrong", winner: "none" });
    expect(() => headToHeadLayout(h)).not.toThrow();
  });
});
