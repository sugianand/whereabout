import { beforeEach, describe, expect, it } from "vitest";

import { bundledById, bundledRecords } from "./bundled";
import { mulberry32 } from "./daily";
import {
  NEXT_DOOR_CHOICES,
  dealNextDoor,
  judgeNextDoor,
  nextDoorSets,
  type NextDoorResult,
} from "./nextDoor";
import {
  MAX_NEXT_DOOR_LOG,
  NEXT_DOOR_ROUNDS_KEY,
  awayDecoyLine,
  awayDecoys,
  bandLabel,
  bandTallyLine,
  distanceBand,
  keepNextDoorRound,
  loadNextDoorRounds,
  nextDoorBands,
  nextDoorRoundLog,
  nextDoorSenseLine,
  nextDoorTotals,
  nextDoorVerdict,
  noteNextDoorRound,
  parseNextDoorRounds,
  type NextDoorRoundLog,
} from "./nextDoorSense";

beforeEach(() => localStorage.clear());

const result = (km: number[], pick: number, atlas: number | null): NextDoorResult => {
  const answer = km.indexOf(Math.min(...km));
  return {
    answer,
    pick,
    correct: pick === answer,
    km,
    atlas: atlas === null ? null : { index: atlas, km: 50 },
    atlasCorrect: atlas === null ? null : atlas === answer,
  };
};

const round = (
  near: number,
  pick: number,
  atlas: number | null,
  away = [false, false, false],
  answer = 0,
): NextDoorRoundLog => ({ near, answer, away, pick, atlas });

describe("keeping a round", () => {
  it("keeps the neighbour's distance, the decoys from another continent and both taps", () => {
    // Lisbon's neighbour in Spain, a decoy in Sweden and one in Morocco.
    const log = nextDoorRoundLog("PT", ["SE", "es", "MA"], result([2500.4, 412.6, 640], 0, 1));
    expect(log).toEqual({ near: 413, answer: 1, away: [false, false, true], pick: 0, atlas: 1 });
  });

  it("never calls a photo of unknown continent, or the neighbour itself, from elsewhere", () => {
    expect(
      nextDoorRoundLog("XX", ["US", "BR", "JP"], result([10, 900, 1200], 0, null))?.away,
    ).toEqual([false, false, false]);
    expect(
      nextDoorRoundLog("PT", ["MA", "ZZ", "SE"], result([200, 900, 1200], 0, null))?.away,
    ).toEqual([false, false, false]);
  });

  it("refuses a result that doesn't fit the round", () => {
    expect(nextDoorRoundLog("PT", ["ES", "SE"], result([100, 900, 1200], 0, null))).toBeNull();
  });

  it("keeps rounds of the real deal once each, and reads them back", () => {
    const sets = nextDoorSets(bundledRecords);
    const rounds = dealNextDoor(sets, mulberry32(7));
    expect(rounds.length).toBeGreaterThan(0);
    for (const r of rounds) {
      const anchor = bundledById.get(r.anchor)!;
      const shown = r.ids.map((id) => bundledById.get(id)!);
      const judged = judgeNextDoor(
        r,
        0,
        { lng: anchor.photo.lng, lat: anchor.photo.lat },
        shown.map((s) => ({ lng: s.photo.lng, lat: s.photo.lat })),
        anchor.atlas,
        shown.map((s) => s.atlas),
      )!;
      keepNextDoorRound(
        anchor.photo.country,
        shown.map((s) => s.photo.country),
        judged,
      );
    }
    const kept = loadNextDoorRounds();
    expect(kept).toHaveLength(rounds.length);
    for (const k of kept) {
      expect(k.away[k.answer]).toBe(false);
      expect(k.away).toHaveLength(NEXT_DOOR_CHOICES);
      expect(k.pick).toBe(0);
    }
    // Only distances, positions and flags are kept: never a photo id.
    const raw = localStorage.getItem(NEXT_DOOR_ROUNDS_KEY)!;
    for (const id of rounds.flatMap((r) => [r.anchor, ...r.ids])) expect(raw).not.toContain(id);
  });

  it("keeps the newest rounds when full", () => {
    let log: NextDoorRoundLog[] = [];
    for (let i = 0; i < MAX_NEXT_DOOR_LOG + 5; i++) log = noteNextDoorRound(log, round(i, 0, null));
    expect(log).toHaveLength(MAX_NEXT_DOOR_LOG);
    expect(log[0].near).toBe(5);
  });

  it("drops junk from storage and survives storage that can't be read", () => {
    expect(parseNextDoorRounds("nope")).toEqual([]);
    expect(
      parseNextDoorRounds([
        round(100, 0, 1),
        { ...round(100, 0, 1), pick: 3 },
        { ...round(100, 0, 1), near: -4 },
        { ...round(100, 0, 1), near: 1.5 },
        { ...round(100, 0, 1), away: [true, false, false] },
        { ...round(100, 0, 1), away: [false, false] },
        { ...round(100, 0, 1), atlas: "1" },
        null,
        [],
      ]),
    ).toEqual([round(100, 0, 1)]);
    localStorage.setItem(NEXT_DOOR_ROUNDS_KEY, "{not json");
    expect(loadNextDoorRounds()).toEqual([]);
  });
});

describe("reading the rounds", () => {
  const log = [
    round(120, 0, 0), // near: you right, Atlas right
    round(250, 1, 0, [false, true, false]), // near: you fooled by a decoy from elsewhere, Atlas right
    round(600, 0, 2), // middle: you right, Atlas wrong
    round(999, 2, null), // middle: you wrong, Atlas sat out
    round(1000, 0, 1, [false, true, true]), // far: you right, Atlas fooled from elsewhere
  ];

  it("bands by the neighbour's own distance", () => {
    expect([299, 300, 999, 1000].map(distanceBand)).toEqual(["near", "middle", "middle", "far"]);
    expect(
      nextDoorBands(log).map((b) => [b.band, b.tally.rounds, b.tally.found, b.tally.atlasFound]),
    ).toEqual([
      ["near", 2, 1, 2],
      ["middle", 2, 1, 0],
      ["far", 1, 1, 0],
    ]);
    expect(nextDoorBands([round(1500, 0, 0)]).map((b) => b.band)).toEqual(["far"]);
  });

  it("adds every round up and sets you beside Atlas", () => {
    const totals = nextDoorTotals(log);
    expect(totals).toEqual({
      rounds: 5,
      found: 3,
      atlasPlayed: 4,
      atlasFound: 2,
      foundWhereAtlas: 3,
    });
    expect(nextDoorSenseLine(totals)).toBe(
      "Over 5 rounds you found the neighbour 3 times (60%); Atlas found it 2 of the 4 it played (50%).",
    );
    expect(nextDoorVerdict(totals)).toBe(
      "On the 4 rounds you both played you found 3 to Atlas's 2: you read distance better.",
    );
    const one = nextDoorTotals([round(100, 0, 1)]);
    expect(nextDoorSenseLine(one)).toBe(
      "Over 1 round you found the neighbour 1 time (100%); Atlas found it 0 (0%).",
    );
    expect(nextDoorVerdict(one)).toBe(
      "On the same rounds you found 1 to Atlas's 0: you read distance better.",
    );
    const sat = nextDoorTotals([round(100, 1, null), round(100, 1, null)]);
    expect(nextDoorSenseLine(sat)).toBe(
      "Over 2 rounds you found the neighbour 0 times (0%); Atlas sat them all out.",
    );
    expect(nextDoorVerdict(sat)).toBeNull();
    expect(nextDoorVerdict(nextDoorTotals([round(100, 1, 0)]))).toBe(
      "On the same rounds you found 0 to Atlas's 1: Atlas still reads it better.",
    );
  });

  it("says how often a photo from another continent drew a tap", () => {
    expect(awayDecoys(log)).toEqual({ rounds: 2, you: 1, atlasPlayed: 2, atlas: 1 });
    expect(awayDecoyLine(awayDecoys(log))).toBe(
      "In 2 rounds with a photo from another continent, it drew your tap once; it drew Atlas's tap once.",
    );
    expect(awayDecoyLine(awayDecoys([round(100, 0, 0)]))).toBeNull();
    expect(
      awayDecoyLine(
        awayDecoys([
          round(100, 1, null, [false, true, false]),
          round(100, 2, 2, [false, false, true]),
          round(100, 2, 0, [false, false, true]),
        ]),
      ),
    ).toBe(
      "In 3 rounds with a photo from another continent, it drew your tap 3 times; it drew Atlas's tap once of the 2 it played.",
    );
    expect(awayDecoyLine(awayDecoys([round(100, 0, null, [false, true, false])]))).toBe(
      "In 1 round with a photo from another continent, it never drew your tap; Atlas sat it out.",
    );
  });

  it("names the bands and their lines in the player's units", () => {
    expect(["near", "middle", "far"].map((b) => bandLabel(b as "near"))).toEqual([
      "Under 300 km",
      "300 to 1,000 km",
      "Over 1,000 km",
    ]);
    expect(["near", "middle", "far"].map((b) => bandLabel(b as "near", "mi"))).toEqual([
      "Under 186 mi",
      "186 to 621 mi",
      "Over 621 mi",
    ]);
    expect(bandTallyLine(nextDoorTotals(log.slice(0, 2)))).toBe(
      "You 1 of 2 (50%), Atlas 2 of 2 (100%).",
    );
    expect(bandTallyLine(nextDoorTotals([round(100, 0, null)]))).toBe(
      "You 1 of 1 (100%); Atlas sat it out.",
    );
  });
});
