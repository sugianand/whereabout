import { describe, expect, it } from "vitest";

import { countryName } from "@/lib/countries";

import { bundledPbpCountries } from "./bundled";
import {
  encodePbpChallenge,
  parsePbpChallenge,
  pbpChallengeFrom,
  pbpChallengeLine,
  pbpChallengeOutcome,
  pbpChallengeScore,
  pbpChallengeText,
  pbpChallengeUrl,
  pbpFriendPoints,
  pbpFriendWords,
  pbpHeadToHead,
} from "./pbpChallenge";
import { dealPbp, type PbpResult } from "./photoByPhoto";

const SEED = 123456789;
const ROUNDS = dealPbp(bundledPbpCountries, SEED);

/** Right after 1, 2, 3 and 4 photos, then wrong after 1: 10 points. */
const RESULTS: PbpResult[] = ROUNDS.map((r, i) => ({
  country: r.country,
  picked: i < 4 ? r.country : "XX",
  shown: i < 4 ? i + 1 : 1,
  points: i < 4 ? 4 - i : 0,
  atlas: null,
}));

const CHALLENGE = pbpChallengeFrom(SEED, ROUNDS, RESULTS);
const VALUE = encodePbpChallenge(CHALLENGE);

describe("a Photo by photo challenge link", () => {
  it("carries the seed, the twenty photos and each play, and reads back the same game", () => {
    const [seed, ids, plays] = VALUE.split("_");
    expect(seed).toBe(String(SEED));
    expect(ids!.split(".")).toEqual(ROUNDS.flatMap((r) => r.ids));
    expect(plays).toBe("1r.2r.3r.4r.1w");
    expect(parsePbpChallenge(VALUE, bundledPbpCountries)).toEqual({
      ok: true,
      challenge: CHALLENGE,
    });
  });

  it("names no country", () => {
    for (const { country } of ROUNDS) {
      expect(VALUE).not.toContain(countryName(country));
    }
  });

  it("refuses links that aren't a whole challenge", () => {
    const [seed, ids, plays] = VALUE.split("_") as [string, string, string];
    const list = ids.split(".");
    const bad = [
      "",
      "x",
      `${seed}_${ids}`,
      `${seed}_${ids}_${plays}_x`,
      `-1_${ids}_${plays}`,
      `01_${ids}_${plays}`,
      `${2 ** 32}_${ids}_${plays}`,
      `${seed}_${list.slice(1).join(".")}_${plays}`,
      `${seed}_${[list[1], ...list.slice(1)].join(".")}_${plays}`,
      `${seed}_${ids}_1r.2r.3r.4r`,
      `${seed}_${ids}_1r.2r.3r.4r.5r`,
      `${seed}_${ids}_1r.2r.3r.4r.0w`,
      `${seed}_${ids}_1r.2r.3r.4r.1x`,
      `${seed}_${ids.replace(list[0]!, "a b")}_${plays}`,
    ];
    for (const value of bad) {
      expect(parsePbpChallenge(value, bundledPbpCountries)).toEqual({
        ok: false,
        reason: "malformed",
      });
    }
  });

  it("sets aside photos that aren't dealt, or a run of four that isn't one country's", () => {
    const [seed, ids, plays] = VALUE.split("_") as [string, string, string];
    const list = ids.split(".");
    const unknown = [...list];
    unknown[5] = "nope";
    expect(parsePbpChallenge(`${seed}_${unknown.join(".")}_${plays}`, bundledPbpCountries)).toEqual(
      { ok: false, reason: "missing" },
    );
    // Swap a photo between the first two countries.
    const mixed = [...list];
    [mixed[0], mixed[4]] = [mixed[4]!, mixed[0]!];
    expect(parsePbpChallenge(`${seed}_${mixed.join(".")}_${plays}`, bundledPbpCountries)).toEqual({
      ok: false,
      reason: "missing",
    });
  });

  it("puts only the challenge in the address", () => {
    expect(pbpChallengeUrl("https://x.test/photo-by-photo?challenge=old#top", CHALLENGE)).toBe(
      `https://x.test/photo-by-photo?challenge=${VALUE}`,
    );
  });
});

describe("the friend's points", () => {
  it("works the points out from the plays, never from the link", () => {
    expect([0, 1, 2, 3, 4].map((i) => pbpFriendPoints(CHALLENGE, i))).toEqual([4, 3, 2, 1, 0]);
    expect(pbpChallengeScore(CHALLENGE)).toBe(10);
    expect(pbpChallengeScore(CHALLENGE, 2)).toBe(7);
    expect(pbpFriendWords(CHALLENGE.plays[1]!)).toBe("right after 2 photos, +3");
    expect(pbpFriendWords(CHALLENGE.plays[4]!)).toBe("wrong after 1 photo, 0");
  });

  it("calls the game and says by how much", () => {
    const better = RESULTS.map((r) => ({ ...r, picked: r.country, shown: 1, points: 4 }));
    expect(pbpChallengeOutcome(better, CHALLENGE)).toBe("won");
    expect(pbpChallengeLine(better, CHALLENGE)).toBe("You beat your friend's 10 by 10.");
    const worse = RESULTS.map((r) => ({ ...r, picked: "XX", points: 0 }));
    expect(pbpChallengeLine(worse, CHALLENGE)).toBe("Your friend's 10 wins, by 10.");
    expect(pbpChallengeLine(RESULTS, CHALLENGE)).toBe("A dead heat: you both scored 10.");
  });
});

describe("the message and the head-to-head", () => {
  it("sends the points and a link to the same game, and answers back", () => {
    const text = pbpChallengeText(SEED, ROUNDS, RESULTS, "https://x.test/photo-by-photo");
    expect(text.split("\n")).toEqual([
      "Whereabout · Photo by photo: 10 of 20 points naming countries a photo at a time.",
      "Same five countries, same photos: how early can you name them?",
      `https://x.test/photo-by-photo?challenge=${VALUE}`,
    ]);
    const better = RESULTS.map((r) => ({ ...r, picked: r.country, shown: 1, points: 4 }));
    const back = pbpChallengeText(SEED, ROUNDS, better, "https://x.test/photo-by-photo", CHALLENGE);
    expect(back.split("\n")[1]).toBe("That beats your 10. Your turn to name them.");
    expect(back).toContain("_1r.1r.1r.1r.1r");
    for (const { country } of ROUNDS) expect(back).not.toContain(countryName(country));
  });

  it("sets each country's points and photos side by side, naming none", () => {
    const mine = RESULTS.map((r, i) => (i === 4 ? { ...r, picked: r.country, points: 4 } : r));
    const h = pbpHeadToHead(mine, CHALLENGE, "https://x.test/photo-by-photo");
    expect(h).toMatchObject({ game: "Photo by photo", youTotal: "14 pts", friendTotal: "10 pts" });
    expect(h.outcome).toBe("won");
    expect(h.rows[0]).toEqual({
      label: "Country 1",
      you: "+4 · 1 photo",
      friend: "+4 · 1 photo",
      winner: "tie",
    });
    expect(h.rows[4]).toEqual({
      label: "Country 5",
      you: "+4 · 1 photo",
      friend: "0 · wrong after 1",
      winner: "you",
    });
  });
});
