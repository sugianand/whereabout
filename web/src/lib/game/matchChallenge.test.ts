import { describe, expect, it } from "vitest";

import { headToHeadLayout } from "@/lib/headToHead";

import { bundledById, bundledMatchCountries } from "./bundled";
import {
  encodeMatchChallenge,
  friendPairLine,
  friendScores,
  friendTotal,
  matchChallengeBoards,
  matchChallengeFrom,
  matchChallengeLine,
  matchChallengeOutcome,
  matchChallengeText,
  matchChallengeUrl,
  matchHeadToHead,
  parseMatchChallenge,
  type MatchChallenge,
} from "./matchChallenge";
import { BOARD, BOARDS, dealMatch, type LockedBoard } from "./matchUp";

const HREF = "https://example.org/whereabout/match-up/?challenge=old#x";
const same = (ids: readonly string[]) => Object.fromEntries(ids.map((id) => [id, id]));
/** Photos 1 and 2 swapped, the rest right: three pairs. */
const swapped = (ids: readonly string[]) => ({ ...same(ids), [ids[0]]: ids[1], [ids[1]]: ids[0] });

const IDS = [[..."abcde"], [..."fghij"], [..."klmno"]];
const POOL: Record<string, string> = {
  ...Object.fromEntries(IDS[0].map((id, i) => [id, ["SE", "IT", "FR", "DE", "ES"][i]])),
  ...Object.fromEntries(IDS[1].map((id, i) => [id, ["JP", "IN", "CN", "TH", "VN"][i]])),
  // A board from the whole world: no one continent.
  ...Object.fromEntries(IDS[2].map((id, i) => [id, ["SE", "JP", "BR", "US", "AU"][i]])),
  z: "PE",
};
const LOCKED: LockedBoard[] = [
  { ids: IDS[0], pairs: same(IDS[0]), atlas: swapped(IDS[0]) },
  { ids: IDS[1], pairs: swapped(IDS[1]), atlas: same(IDS[1]) },
  { ids: IDS[2], pairs: swapped(IDS[2]), atlas: swapped(IDS[2]) },
];
/** The friend: 5, 3, 3 pairs. */
const FRIEND: MatchChallenge = matchChallengeFrom(LOCKED);

describe("the challenge link", () => {
  it("carries each board's photos and the place each was paired with, by position", () => {
    const value = encodeMatchChallenge(FRIEND);
    expect(value).toBe("a.b.c.d.e.01234_f.g.h.i.j.10234_k.l.m.n.o.10234");
    const parsed = parseMatchChallenge(value, POOL);
    expect(parsed).toEqual({ ok: true, challenge: FRIEND });
  });

  it("reads a pairing that moves every place", () => {
    // Photo 1 with photo 5's place, 2 with 1's, … a full cycle: no pair right.
    const parsed = parseMatchChallenge("a.b.c.d.e.40123_f.g.h.i.j.01234_k.l.m.n.o.01234", POOL);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.challenge.boards[0].pairs).toEqual({ a: "e", b: "a", c: "b", d: "c", e: "d" });
    expect(friendScores(parsed.challenge)).toEqual([0, 5, 5]);
  });

  it("is the page's address with only the challenge, and names no place", () => {
    const url = matchChallengeUrl(HREF, FRIEND);
    expect(url).toBe(
      "https://example.org/whereabout/match-up/?challenge=a.b.c.d.e.01234_f.g.h.i.j.10234_k.l.m.n.o.10234",
    );
  });

  it.each([
    ["", "nothing"],
    ["a.b.c.d.e.01234_f.g.h.i.j.10234", "two boards"],
    ["a.b.c.d.e.01234_f.g.h.i.j.10234_k.l.m.n.o.10234_z.y.x.w.v.01234", "four boards"],
    ["a.b.c.d.01234_f.g.h.i.j.10234_k.l.m.n.o.10234", "four photos on a board"],
    ["a.b.c.d.e.0123_f.g.h.i.j.10234_k.l.m.n.o.10234", "a short pairing"],
    ["a.b.c.d.e.01235_f.g.h.i.j.10234_k.l.m.n.o.10234", "a place off the board"],
    ["a.b.c.d.e.00234_f.g.h.i.j.10234_k.l.m.n.o.10234", "a place given twice"],
    ["a.a.c.d.e.01234_f.g.h.i.j.10234_k.l.m.n.o.10234", "a photo twice on a board"],
    ["a.b.c.d.e.01234_a.g.h.i.j.10234_k.l.m.n.o.10234", "a photo on two boards"],
    ["a.b.c.d.e/.01234_f.g.h.i.j.10234_k.l.m.n.o.10234", "a broken id"],
  ])("refuses %j (%s)", (value) => {
    expect(parseMatchChallenge(value, POOL)).toEqual({ ok: false, reason: "malformed" });
  });

  it("says so when a photo isn't dealt any more", () => {
    const value = "a.b.c.d.q.01234_f.g.h.i.j.10234_k.l.m.n.o.10234";
    expect(parseMatchChallenge(value, POOL)).toEqual({ ok: false, reason: "missing" });
    // Not fooled by a name every object has.
    const proto = "a.b.c.d.constructor.01234_f.g.h.i.j.10234_k.l.m.n.o.10234";
    expect(parseMatchChallenge(proto, POOL)).toEqual({ ok: false, reason: "missing" });
  });

  it("round-trips a real deal from the catalog", () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const boards = dealMatch(bundledMatchCountries, random);
    expect(boards).toHaveLength(BOARDS);
    const challenge = matchChallengeFrom(
      boards.map((b) => ({ ids: b.ids, pairs: swapped(b.ids) })),
    );
    const parsed = parseMatchChallenge(encodeMatchChallenge(challenge), bundledMatchCountries);
    expect(parsed).toEqual({ ok: true, challenge });
    // Dealt again with the continent each board was dealt from.
    expect(matchChallengeBoards(challenge, bundledMatchCountries)).toEqual(boards);
    // No place, country or coordinate rides in the link.
    const url = matchChallengeUrl(HREF, challenge);
    for (const b of boards) {
      for (const id of b.ids) {
        const { place, country } = bundledById.get(id)!.photo;
        expect(url).not.toContain(encodeURIComponent(place));
        expect(url.split("?")[1]).not.toMatch(new RegExp(`\\b${country}\\b`, "i"));
      }
    }
  });
});

describe("the boards a challenge deals", () => {
  it("names a board's continent only when all five photos share it", () => {
    expect(matchChallengeBoards(FRIEND, POOL)).toEqual([
      { continent: "Europe", ids: IDS[0] },
      { continent: "Asia", ids: IDS[1] },
      { continent: null, ids: IDS[2] },
    ]);
  });
});

describe("the friend's pairs", () => {
  it("count a pair right only when a photo has its own place", () => {
    expect(friendScores(FRIEND)).toEqual([5, 3, 3]);
    expect(friendTotal(FRIEND)).toBe(11);
    expect(friendTotal(FRIEND, 0)).toBe(0);
    expect(friendTotal(FRIEND, 2)).toBe(8);
  });

  it("say on each photo whether the friend got it, or the letter they said", () => {
    const letters: Record<string, string> = { f: "A", g: "B", h: "C", i: "D", j: "E" };
    const letterOf = (place: string) => letters[place];
    expect(friendPairLine(FRIEND, 1, "f", letterOf)).toBe("Your friend said B");
    expect(friendPairLine(FRIEND, 1, "h", letterOf)).toBe("Your friend got it");
    expect(friendPairLine(FRIEND, 1, "a", letterOf)).toBeNull();
    expect(friendPairLine(FRIEND, 3, "f", letterOf)).toBeNull();
  });
});

describe("the outcome", () => {
  it("is won, lost or tied on right pairs over the game", () => {
    expect(matchChallengeOutcome([5, 5, 2], FRIEND)).toBe("won");
    expect(matchChallengeOutcome([5, 3, 2], FRIEND)).toBe("lost");
    expect(matchChallengeOutcome([3, 3, 5], FRIEND)).toBe("tied");
    expect(matchChallengeLine([5, 5, 2], FRIEND)).toBe("You beat your friend's 11 pairs by 1.");
    expect(matchChallengeLine([0, 1, 0], FRIEND)).toBe("Your friend's 11 pairs wins, by 10.");
    expect(matchChallengeLine([3, 3, 5], FRIEND)).toBe("A dead heat: you both paired 11 right.");
  });
});

describe("the message", () => {
  it("sends the counts and a link to the same boards with your pairs", () => {
    const text = matchChallengeText(LOCKED, HREF);
    expect(text.split("\n")).toEqual([
      "Whereabout · Match up: 11 of 15 pairs. Atlas paired 11 of 15.",
      "Same three boards, same five places on each: can you pair more of them?",
      matchChallengeUrl(HREF, FRIEND),
    ]);
  });

  it("answering a challenge, says how it went and links your own pairs back", () => {
    const mine: LockedBoard[] = LOCKED.map((b) => ({ ...b, pairs: same(b.ids) }));
    const text = matchChallengeText(mine, HREF, FRIEND).split("\n");
    expect(text[0]).toBe("Whereabout · Match up: 15 of 15 pairs. Atlas paired 11 of 15.");
    expect(text[1]).toBe("That beats your 11 pairs. Your turn to match them.");
    expect(text[2]).toContain("a.b.c.d.e.01234_f.g.h.i.j.01234_k.l.m.n.o.01234");
    const lost = LOCKED.map((b) => ({ ...b, pairs: swapped(b.ids) }));
    expect(matchChallengeText(lost, HREF, FRIEND).split("\n")[1]).toBe(
      "Your 11 pairs wins this time. Try them again?",
    );
    expect(matchChallengeText(LOCKED, HREF, FRIEND).split("\n")[1]).toBe(
      "We tied. Play them again to break it?",
    );
  });
});

describe("the head-to-head", () => {
  it("lists each board's pairs on both sides and who took it, and draws no photo", () => {
    const h = matchHeadToHead([5, 2, 3], FRIEND, HREF);
    expect(h.game).toBe("Match up");
    expect(h.youTotal).toBe("10 pairs");
    expect(h.friendTotal).toBe("11 pairs");
    expect(h.outcome).toBe("lost");
    expect(h.rows).toEqual([
      { label: "Board 1", you: "5 of 5", friend: "5 of 5", winner: "tie" },
      { label: "Board 2", you: "2 of 5", friend: "3 of 5", winner: "friend" },
      { label: "Board 3", you: `3 of ${BOARD}`, friend: "3 of 5", winner: "tie" },
    ]);
    const words = headToHeadLayout(h)
      .texts.map((t) => t.text)
      .join(" ");
    for (const id of IDS.flat()) expect(words).not.toMatch(new RegExp(`\\b${id}\\.`));
    expect(words).not.toContain("challenge=");
  });
});
