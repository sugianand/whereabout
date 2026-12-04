import { beforeEach, describe, expect, it } from "vitest";

import {
  BORDERS_KEY,
  EMPTY_BORDERS,
  addBorders,
  bordersContinents,
  bordersGroupLine,
  bordersLead,
  bordersLine,
  bordersSlipLine,
  bordersTotal,
  bordersVerdict,
  emptyBorders,
  loadBorders,
  pairContinent,
  parseBorders,
  recordSameBorders,
  type BorderRead,
  type BorderTally,
} from "./sameBorders";
import { judgeSame } from "./sameCountry";

const tally = (over: Partial<BorderTally>): BorderTally => ({ ...EMPTY_BORDERS, ...over });

/** Add a judged pair: the player's call, where the photos were taken and Atlas's picks. */
function play(
  read: BorderRead,
  call: boolean,
  countries: [string, string],
  atlas: [string | null, string | null],
): BorderRead {
  return addBorders(read, judgeSame(call, countries, atlas), countries);
}

beforeEach(() => localStorage.clear());

describe("adding a pair", () => {
  it("counts it by kind and on the pair's continent, Atlas only where it played", () => {
    let read = emptyBorders();
    // One country, you right, Atlas split it in two.
    read = play(read, true, ["FR", "FR"], ["FR", "BE"]);
    // Two neighbours, you took them for one, Atlas right.
    read = play(read, true, ["ES", "PT"], ["ES", "PT"]);
    // Two neighbours in Asia, you right, Atlas sat out (no country for one photo).
    read = play(read, false, ["JP", "KR"], ["JP", null]);
    expect(read.same).toEqual(
      tally({ pairs: 1, right: 1, atlasPlayed: 1, atlasRight: 0, rightWhereAtlas: 1 }),
    );
    expect(read.different).toEqual(
      tally({ pairs: 2, right: 1, atlasPlayed: 1, atlasRight: 1, rightWhereAtlas: 0 }),
    );
    expect(read.continents).toEqual({
      Europe: tally({ pairs: 2, right: 1, atlasPlayed: 2, atlasRight: 1, rightWhereAtlas: 1 }),
      Asia: tally({ pairs: 1, right: 1 }),
    });
    expect(bordersTotal(read)).toEqual(
      tally({ pairs: 3, right: 2, atlasPlayed: 2, atlasRight: 1, rightWhereAtlas: 1 }),
    );
  });

  it("puts a pair on a continent only when both photos share a known one", () => {
    expect(pairContinent(["fr", "DE"])).toBe("Europe");
    expect(pairContinent(["FR", "JP"])).toBeNull();
    expect(pairContinent(["XX", "XX"])).toBeNull();
    const read = play(emptyBorders(), false, ["FR", "JP"], ["FR", "JP"]);
    expect(read.different.pairs).toBe(1);
    expect(read.continents).toEqual({});
  });

  it("lists the continents played in the game's order", () => {
    let read = emptyBorders();
    read = play(read, true, ["JP", "JP"], ["JP", "JP"]);
    read = play(read, true, ["FR", "FR"], ["FR", "FR"]);
    expect(bordersContinents(read).map((c) => c.continent)).toEqual(["Asia", "Europe"]);
  });
});

describe("storage", () => {
  it("records each pair once and reads it back", () => {
    recordSameBorders(judgeSame(true, ["FR", "FR"], ["FR", "FR"]), ["FR", "FR"]);
    recordSameBorders(judgeSame(true, ["FR", "DE"], ["FR", "DE"]), ["FR", "DE"]);
    const read = loadBorders();
    expect(bordersTotal(read)).toEqual(
      tally({ pairs: 2, right: 1, atlasPlayed: 2, atlasRight: 2, rightWhereAtlas: 1 }),
    );
    expect(JSON.parse(localStorage.getItem(BORDERS_KEY)!)).toEqual(read);
  });

  it("reads junk and impossible counts as nothing", () => {
    const good = tally({ pairs: 2, right: 1, atlasPlayed: 1, atlasRight: 1, rightWhereAtlas: 1 });
    const stored = (over: Record<string, unknown>) => ({
      same: good,
      different: EMPTY_BORDERS,
      continents: {},
      ...over,
    });
    expect(parseBorders(stored({}))).toEqual({ ...emptyBorders(), same: good });
    for (const bad of [
      null,
      [],
      "x",
      stored({ same: undefined }),
      stored({ same: { ...good, right: 3 } }),
      stored({ same: { ...good, atlasPlayed: 3 } }),
      stored({ same: { ...good, atlasRight: 2 } }),
      stored({ same: { ...good, rightWhereAtlas: 2 } }),
      stored({ same: { ...good, pairs: -1 } }),
      stored({ same: { ...good, pairs: 1.5 } }),
      // More pairs on the continents than were ever played.
      stored({ continents: { Europe: tally({ pairs: 3 }) } }),
    ]) {
      expect(parseBorders(bad)).toEqual(emptyBorders());
    }
    // An unknown continent or an empty one is dropped, the rest kept.
    expect(
      parseBorders(stored({ continents: { Atlantis: good, Asia: EMPTY_BORDERS, Europe: good } }))
        .continents,
    ).toEqual({ Europe: good });
    localStorage.setItem(BORDERS_KEY, "{not json");
    expect(loadBorders()).toEqual(emptyBorders());
  });
});

describe("words", () => {
  it("sets you beside Atlas over the pairs you both played", () => {
    const t = tally({ pairs: 16, right: 12, atlasPlayed: 15, atlasRight: 10, rightWhereAtlas: 11 });
    expect(bordersLine(t)).toBe(
      "Over 16 pairs you called 12 right (75%); Atlas called 10 of the 15 it played right (67%).",
    );
    expect(bordersLead(t)).toBe("you");
    expect(bordersVerdict(t)).toBe(
      "On the 15 pairs you both played you called 11 right to Atlas's 10: you see borders Atlas misses.",
    );
  });

  it("says when Atlas played every pair, led, drew or sat out", () => {
    const all = tally({ pairs: 8, right: 5, atlasPlayed: 8, atlasRight: 7, rightWhereAtlas: 5 });
    expect(bordersLine(all)).toBe(
      "Over 8 pairs you called 5 right (63%); Atlas called 7 right (88%).",
    );
    expect(bordersVerdict(all)).toBe(
      "Over the same pairs you called 5 right to Atlas's 7: Atlas still reads borders better.",
    );
    const level = tally({ pairs: 2, right: 1, atlasPlayed: 2, atlasRight: 1, rightWhereAtlas: 1 });
    expect(bordersLead(level)).toBe("level");
    expect(bordersVerdict(level)).toBe(
      "Over the same pairs you called 1 right to Atlas's 1: level with Atlas.",
    );
    const out = tally({ pairs: 1, right: 1 });
    expect(bordersLine(out)).toBe("Over 1 pair you called 1 right (100%); Atlas sat it out.");
    expect(bordersLead(out)).toBeNull();
    expect(bordersVerdict(out)).toBeNull();
    expect(bordersGroupLine(out)).toBe("You 1 of 1 right; Atlas sat it out.");
    expect(bordersGroupLine(tally({ pairs: 3, right: 2 }))).toBe(
      "You 2 of 3 right; Atlas sat them all out.",
    );
    expect(bordersGroupLine(all)).toBe("You 5 of 8 right, Atlas 7 of 8.");
  });

  it("says which way the wrong calls went on each kind of pair", () => {
    const t = tally({ pairs: 6, right: 4, atlasPlayed: 5, atlasRight: 4, rightWhereAtlas: 3 });
    expect(bordersSlipLine(t, true)).toBe("Took one country for two: you 2 times, Atlas once.");
    expect(bordersSlipLine(t, false)).toBe(
      "Took two neighbours for one country: you 2 times, Atlas once.",
    );
    expect(
      bordersSlipLine(tally({ pairs: 3, right: 2, atlasPlayed: 3, atlasRight: 3 }), true),
    ).toBe("Took one country for two: you once, Atlas never.");
    expect(
      bordersSlipLine(tally({ pairs: 3, right: 3, atlasPlayed: 2, atlasRight: 2 }), false),
    ).toBeNull();
  });
});
