import { beforeEach, describe, expect, it } from "vitest";

import { bundledSameCountries } from "./bundled";
import { mulberry32 } from "./daily";
import { dealFindRounds, judgeFindWeights, type FindResult } from "./findCountry";
import {
  FIND_ROUNDS_KEY,
  MAX_FIND_LOG,
  findCountryTallies,
  findLogLine,
  findLogTotals,
  findMixUpLine,
  findMixUpNames,
  findMixUps,
  findRoundLog,
  findTallyLine,
  findVerdict,
  keepFindRound,
  loadFindRounds,
  noteFindRound,
  parseFindRounds,
  type FindRoundLog,
} from "./findMixUps";

beforeEach(() => window.localStorage.clear());

const IBERIA = ["ES", "PT", "FR", "IT"];
const round = (country: string, pick: number, atlas: number | null, countries = IBERIA) => ({
  country,
  countries,
  pick,
  atlas,
});
const result = (pick: number, answer: number, atlas: number | null): FindResult => ({
  answer,
  pick,
  correct: pick === answer,
  atlas: atlas === null ? null : { index: atlas, p: 0.4 },
  atlasCorrect: atlas === null ? null : atlas === answer,
});

describe("findRoundLog", () => {
  it("keeps the country named, the photos' countries in upper case and both taps", () => {
    expect(findRoundLog("pt", ["es", "PT", "fr", "it"], result(0, 1, null))).toEqual(
      round("PT", 0, null),
    );
    expect(findRoundLog("PT", IBERIA, result(1, 1, 2))).toEqual(round("PT", 1, 2));
  });

  it("refuses a round whose photos repeat a country or leave out the one named", () => {
    expect(findRoundLog("PT", ["ES", "PT", "ES", "IT"], result(0, 1, null))).toBeNull();
    expect(findRoundLog("DE", IBERIA, result(0, 1, null))).toBeNull();
    expect(findRoundLog("PT", ["ES", "PT", "FR"], result(0, 1, null))).toBeNull();
  });

  it("keeps every round the real deal hands out", () => {
    const rounds = dealFindRounds(bundledSameCountries, mulberry32(7));
    expect(rounds.length).toBeGreaterThan(0);
    for (const r of rounds) {
      const countries = r.ids.map((id) => bundledSameCountries[id].toUpperCase());
      const judged = judgeFindWeights(r, 0, countries, [0, 0, 0, 0])!;
      expect(findRoundLog(r.country, countries, judged)).not.toBeNull();
    }
  });
});

describe("the log", () => {
  it("keeps the newest rounds when it overflows", () => {
    let log: FindRoundLog[] = [];
    for (let i = 0; i < 5; i++) log = noteFindRound(log, round("PT", i % 4, null), 3);
    expect(log.map((r) => r.pick)).toEqual([2, 3, 0]);
  });

  it("reads back only well-formed rounds, and nothing from junk", () => {
    expect(parseFindRounds(null)).toEqual([]);
    expect(parseFindRounds({ country: "PT" })).toEqual([]);
    expect(
      parseFindRounds([
        round("PT", 1, 0),
        round("PT", 4, 0),
        round("PT", 1, -1),
        round("pt", 1, 0, ["es", "pt", "fr", "it"]),
        { ...round("PT", 1, 0), countries: "ESPTFRIT" },
        round("ES", 0, null),
      ]),
    ).toEqual([round("PT", 1, 0), round("ES", 0, null)]);
    const long = Array.from({ length: MAX_FIND_LOG + 3 }, (_, i) => round("PT", i % 4, null));
    expect(parseFindRounds(long)).toHaveLength(MAX_FIND_LOG);
  });

  it("keeps rounds in storage one at a time, and survives storage it can't read", () => {
    keepFindRound("PT", IBERIA, result(0, 1, 1));
    keepFindRound("ES", IBERIA, result(0, 0, null));
    keepFindRound("PT", ["ES", "ES", "FR", "IT"], result(0, 1, null));
    expect(loadFindRounds()).toEqual([round("PT", 0, 1), round("ES", 0, null)]);
    window.localStorage.setItem(FIND_ROUNDS_KEY, "{not json");
    expect(loadFindRounds()).toEqual([]);
  });
});

describe("findMixUps", () => {
  const log = [
    // Portugal named: you tap Spain twice, Atlas once; once Atlas sits out.
    round("PT", 0, 0),
    round("PT", 0, 1),
    round("PT", 1, null),
    // Spain named: you tap France once, Atlas taps Portugal twice.
    round("ES", 2, 1),
    round("ES", 0, 1),
    // Italy named with other photos: you tap Switzerland.
    round("IT", 0, 3, ["CH", "AT", "SI", "IT"]),
  ];

  it("lists your mistakes most often first, each out of the rounds that could lead to it", () => {
    const mine = findMixUps(log, "you");
    expect(mine.map(findMixUpNames)).toEqual([
      "Spain for Portugal",
      "Switzerland for Italy",
      "France for Spain",
    ]);
    expect(mine[0]).toEqual({
      named: "PT",
      tapped: "ES",
      rounds: 3,
      you: 2,
      atlasPlayed: 2,
      atlas: 1,
    });
    // Switzerland for Italy (1 of 1) comes before France for Spain (1 of 2).
    expect(mine[1]).toMatchObject({ rounds: 1, you: 1, atlas: 0 });
    expect(findMixUps(log, "you", 1)).toHaveLength(1);
  });

  it("lists Atlas's own mistakes, which can differ from yours", () => {
    const its = findMixUps(log, "atlas");
    expect(its.map(findMixUpNames)).toEqual(["Portugal for Spain", "Spain for Portugal"]);
    expect(its[0]).toMatchObject({ rounds: 2, atlasPlayed: 2, atlas: 2, you: 0 });
  });

  it("is empty when nobody has tapped a wrong photo", () => {
    expect(findMixUps([round("PT", 1, 1)], "you")).toEqual([]);
    expect(findMixUps([round("PT", 1, null)], "atlas")).toEqual([]);
  });

  it("puts each mistake in words, for either side", () => {
    const [mine] = findMixUps(log, "you");
    expect(findMixUpLine(mine, "you")).toBe(
      "Of 3 rounds asking for Portugal with a photo from Spain, you tapped Spain on 2; Atlas once.",
    );
    const [its] = findMixUps(log, "atlas");
    expect(findMixUpLine(its, "atlas")).toBe(
      "Of the 2 rounds it played asking for Spain with a photo from Portugal, Atlas tapped Portugal on 2; you never.",
    );
    const sat = findMixUps([round("PT", 0, null)], "you")[0];
    expect(findMixUpLine(sat, "you")).toBe(
      "Of 1 round asking for Portugal with a photo from Spain, you tapped Spain on 1; Atlas sat it out.",
    );
  });
});

describe("totals and countries", () => {
  const log = [round("PT", 1, 1), round("PT", 0, null), round("ES", 0, 1), round("FR", 2, 2)];

  it("adds up your finds beside Atlas's on the rounds it played", () => {
    const t = findLogTotals(log);
    expect(t).toEqual({ rounds: 4, found: 3, atlasPlayed: 3, atlasFound: 2, foundWhereAtlas: 3 });
    expect(findLogLine(t)).toBe(
      "Over 4 rounds you found 3 (75%); Atlas found 2 of the 3 it played (67%).",
    );
    expect(findVerdict(t)).toBe(
      "On the 3 rounds you both played you found 3 to Atlas's 2: you know these places better.",
    );
  });

  it("says when Atlas played every round, none, or matched you", () => {
    const all = findLogTotals([round("PT", 0, 1)]);
    expect(findLogLine(all)).toBe("Over 1 round you found 0 (0%); Atlas found 1 (100%).");
    expect(findVerdict(all)).toBe(
      "On the same rounds you found 0 to Atlas's 1: Atlas still finds them better.",
    );
    const none = findLogTotals([round("PT", 1, null), round("ES", 0, null)]);
    expect(findLogLine(none)).toBe("Over 2 rounds you found 2 (100%); Atlas sat them all out.");
    expect(findVerdict(none)).toBeNull();
    expect(findVerdict(findLogTotals([round("PT", 1, 1)]))).toBe(
      "On the same rounds you found 1 to Atlas's 1: level with Atlas.",
    );
  });

  it("lists every country named, hardest for you first", () => {
    const tallies = findCountryTallies(log);
    expect(tallies.map((t) => t.country)).toEqual(["PT", "ES", "FR"]);
    expect(tallies[0].tally).toMatchObject({ rounds: 2, found: 1, atlasPlayed: 1, atlasFound: 1 });
    expect(findTallyLine(tallies[0].tally)).toBe("You 1 of 2, Atlas 1 of 1.");
    expect(findTallyLine(findCountryTallies([round("PT", 0, null)])[0].tally)).toBe(
      "You 0 of 1; Atlas sat it out.",
    );
  });
});
