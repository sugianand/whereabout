import { beforeEach, describe, expect, it } from "vitest";

import { bundledMatchCountries } from "./bundled";
import { dealMatch } from "./matchUp";
import { mulberry32 } from "./daily";
import {
  MATCH_BOARDS_KEY,
  MAX_MATCH_BOARDS,
  keepMatchBoard,
  loadMatchBoards,
  matchBoardLog,
  matchLogLine,
  matchLogTotals,
  matchMixUpLine,
  matchMixUps,
  mixUpNames,
  noteMatchBoard,
  parseMatchBoards,
  type MatchBoardLog,
} from "./matchMixUps";

beforeEach(() => window.localStorage.clear());

const POOL = { p1: "se", p2: "NO", p3: "FI", p4: "DK", p5: "IS", p6: "IS" };
const IDS = ["p1", "p2", "p3", "p4", "p5"];
const RIGHT = Object.fromEntries(IDS.map((id) => [id, id]));
/** Photos 1 and 2 given each other's place. */
const SWAP = { ...RIGHT, p1: "p2", p2: "p1" };
/** Photos 3, 4 and 5 given each other's places round in a ring. */
const RING = { ...RIGHT, p3: "p4", p4: "p5", p5: "p3" };

const board = (countries: string[], you: number[], atlas: number[]): MatchBoardLog => ({
  countries,
  you,
  atlas,
});
const NORDIC = ["SE", "NO", "FI", "DK", "IS"];
const SAME = [0, 1, 2, 3, 4];

describe("matchBoardLog", () => {
  it("keeps a board's countries in the order shown and both pairings as positions", () => {
    expect(matchBoardLog({ ids: IDS, pairs: SWAP, atlas: RING }, POOL)).toEqual({
      countries: NORDIC,
      you: [1, 0, 2, 3, 4],
      atlas: [0, 1, 3, 4, 2],
    });
  });

  it("refuses a board it can't read as five countries and two whole pairings", () => {
    const missing = { ids: [...IDS.slice(0, 4), "gone"], pairs: RIGHT, atlas: RIGHT };
    expect(matchBoardLog(missing, POOL)).toBeNull();
    const twoIceland = ["p1", "p2", "p3", "p5", "p6"];
    const same = Object.fromEntries(twoIceland.map((id) => [id, id]));
    expect(matchBoardLog({ ids: twoIceland, pairs: same, atlas: same }, POOL)).toBeNull();
    expect(
      matchBoardLog({ ids: IDS, pairs: { ...RIGHT, p1: "p2" }, atlas: RIGHT }, POOL),
    ).toBeNull();
    expect(matchBoardLog({ ids: IDS, pairs: { p1: "p1" }, atlas: RIGHT }, POOL)).toBeNull();
  });

  it("reads every board the game deals from the real catalog", () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const b of dealMatch(bundledMatchCountries, mulberry32(seed))) {
        const same = Object.fromEntries(b.ids.map((id) => [id, id]));
        expect(
          matchBoardLog({ ids: b.ids, pairs: same, atlas: same }, bundledMatchCountries),
        ).not.toBeNull();
      }
    }
  });
});

describe("the log", () => {
  it("keeps the newest boards up to the cap", () => {
    let log: MatchBoardLog[] = [];
    for (let n = 0; n < 4; n++) log = noteMatchBoard(log, board(NORDIC, SAME, SAME), 3);
    expect(log).toHaveLength(3);
    const many = Array.from({ length: MAX_MATCH_BOARDS + 5 }, (_, i) =>
      board(NORDIC, i === MAX_MATCH_BOARDS + 4 ? [1, 0, 2, 3, 4] : SAME, SAME),
    );
    const parsed = parseMatchBoards(many);
    expect(parsed).toHaveLength(MAX_MATCH_BOARDS);
    expect(parsed.at(-1)!.you).toEqual([1, 0, 2, 3, 4]);
  });

  it("drops junk from storage and keeps what is well formed", () => {
    expect(parseMatchBoards("nope")).toEqual([]);
    expect(
      parseMatchBoards([
        null,
        [1, 2],
        board(["SE", "NO", "FI", "DK"], [0, 1, 2, 3], [0, 1, 2, 3]),
        board(["SE", "SE", "FI", "DK", "IS"], SAME, SAME),
        board(["se", "NO", "FI", "DK", "IS"], SAME, SAME),
        board(NORDIC, [0, 0, 2, 3, 4], SAME),
        board(NORDIC, [0, 1, 2, 3, 5], SAME),
        board(NORDIC, SAME, [0.5, 1, 2, 3, 4]),
        board(NORDIC, [1, 0, 2, 3, 4], SAME),
      ]),
    ).toEqual([board(NORDIC, [1, 0, 2, 3, 4], SAME)]);
  });

  it("keeps boards in storage and reads them back, oldest first", () => {
    keepMatchBoard({ ids: IDS, pairs: SWAP, atlas: RIGHT }, POOL);
    keepMatchBoard({ ids: IDS, pairs: RIGHT, atlas: RING }, POOL);
    // A board it can't read changes nothing.
    keepMatchBoard({ ids: IDS, pairs: { p1: "p1" }, atlas: RIGHT }, POOL);
    expect(loadMatchBoards()).toEqual([
      board(NORDIC, [1, 0, 2, 3, 4], SAME),
      board(NORDIC, SAME, [0, 1, 3, 4, 2]),
    ]);
    window.localStorage.setItem(MATCH_BOARDS_KEY, "{not json");
    expect(loadMatchBoards()).toEqual([]);
  });
});

describe("matchMixUps", () => {
  it("counts a swap once, a ring as each pair in it, out of the boards both were on", () => {
    const log = [
      board(NORDIC, [1, 0, 2, 3, 4], SAME), // you swap SE/NO
      board(NORDIC, SAME, [1, 0, 2, 3, 4]), // Atlas swaps SE/NO
      board(["NO", "SE", "PL", "DE", "FR"], [1, 0, 2, 3, 4], [1, 0, 2, 3, 4]), // both swap NO/SE
      board(NORDIC, [0, 1, 3, 4, 2], SAME), // you ring FI → DK → IS
    ];
    const ups = matchMixUps(log, 10);
    expect(ups[0]).toEqual({ a: "NO", b: "SE", boards: 4, you: 2, atlas: 2 });
    // FI/DK, DK/IS and FI/IS each once, of the three boards they shared; Atlas never.
    expect(ups.slice(1)).toEqual([
      { a: "DK", b: "FI", boards: 3, you: 1, atlas: 0 },
      { a: "DK", b: "IS", boards: 3, you: 1, atlas: 0 },
      { a: "FI", b: "IS", boards: 3, you: 1, atlas: 0 },
    ]);
  });

  it("breaks ties by the share of boards, then the pair Atlas got right, and keeps the top", () => {
    const log = [
      board(NORDIC, [1, 0, 2, 3, 4], SAME), // SE/NO on 1 of 4
      board(NORDIC, SAME, SAME),
      board(NORDIC, SAME, [0, 1, 3, 2, 4]), // Atlas: FI/DK
      board(["DE", "FR", "PL", "IT", "ES"], [0, 1, 2, 4, 3], SAME), // ES/IT on 1 of 1
      board(NORDIC, [0, 1, 3, 2, 4], SAME), // FI/DK on 1 of 4, but Atlas mixed them too
    ];
    expect(matchMixUps(log).map((m) => `${m.a}|${m.b}`)).toEqual(["ES|IT", "NO|SE", "DK|FI"]);
    expect(matchMixUps(log, 1)).toHaveLength(1);
    expect(matchMixUps([board(NORDIC, SAME, [1, 0, 2, 3, 4])])).toEqual([]);
  });

  it("totals right pairs on both sides", () => {
    const log = [board(NORDIC, [1, 0, 2, 3, 4], SAME), board(NORDIC, SAME, [0, 1, 3, 4, 2])];
    expect(matchLogTotals(log)).toEqual({ boards: 2, pairs: 10, you: 8, atlas: 7 });
    expect(matchLogLine(log)).toBe("Over 2 boards you paired 8 of 10 right; Atlas's pins, 7.");
    expect(matchLogLine(log.slice(0, 1))).toBe(
      "Over 1 board you paired 3 of 5 right; Atlas's pins, 5.",
    );
  });

  it("words a pair and its counts", () => {
    const m = { a: "NO", b: "SE", boards: 4, you: 3, atlas: 1 };
    expect(mixUpNames(m)).toBe("Norway and Sweden");
    expect(matchMixUpLine(m)).toBe(
      "You mixed them up on 3 of 4 boards they were both on; Atlas's pins did on 1.",
    );
    expect(matchMixUpLine({ ...m, boards: 1, you: 1, atlas: 0 })).toBe(
      "You mixed them up on 1 of 1 board they were both on; Atlas's pins never did.",
    );
    expect(matchMixUpLine({ ...m, boards: 2, you: 1, atlas: 2 })).toBe(
      "You mixed them up on 1 of 2 boards they were both on; Atlas's pins did on every one.",
    );
  });
});
