import { beforeEach, describe, expect, it } from "vitest";

import { CONTINENTS } from "@/lib/continents";

import { thinkRound } from "./thinkAtlas";
import {
  THINK_READ_KEY,
  addThinkRead,
  loadThinkRead,
  parseThinkRead,
  recordThinkRead,
  thinkAverages,
  thinkReadLine,
  thinkReadRows,
  thinkReadTotal,
  thinkReadVerdict,
  type ThinkRead,
} from "./thinkRead";

const ATLAS = { lng: 0, lat: 0 };
/** A round whose pin is `you` km from Atlas's and whose real place is `miss` km from it. */
const round = (you: number, miss: number) => ({
  ...thinkRound("x", ATLAS, ATLAS, ATLAS),
  km: you,
  missKm: miss,
});

beforeEach(() => localStorage.clear());

describe("adding a guess", () => {
  it("counts it on the photo's continent, with both distances and whether you read it nearer", () => {
    let read: ThinkRead = {};
    read = addThinkRead(read, round(200, 1000), "FR");
    read = addThinkRead(read, round(1500, 1000), "de");
    read = addThinkRead(read, round(100, 3000), "JP");
    expect(read).toEqual({
      Europe: { photos: 2, youKm: 1700, missKm: 2000, nearer: 1 },
      Asia: { photos: 1, youKm: 100, missKm: 3000, nearer: 1 },
    });
    // In the game's own continent order, whichever was played first.
    const order = CONTINENTS.filter((c) => c === "Asia" || c === "Europe");
    expect(thinkReadRows(read).map((r) => r.continent)).toEqual(order);
    expect(thinkReadTotal(read)).toEqual({ photos: 3, youKm: 1800, missKm: 5000, nearer: 2 });
  });

  it("leaves a level guess unread, and an unknown country uncounted", () => {
    expect(addThinkRead({}, round(500, 500), "FR").Europe!.nearer).toBe(0);
    expect(addThinkRead({}, round(100, 500), "ZZ")).toEqual({});
  });
});

describe("the store", () => {
  it("keeps each guess once and reads it back", () => {
    recordThinkRead(round(300, 900), "BR");
    recordThinkRead(round(600, 900), "AR");
    expect(loadThinkRead()).toEqual({
      "South America": { photos: 2, youKm: 900, missKm: 1800, nearer: 2 },
    });
  });

  it("drops what can't be a tally, continent by continent", () => {
    const ok = { photos: 2, youKm: 100, missKm: 200, nearer: 1 };
    expect(
      parseThinkRead({
        Europe: ok,
        Asia: { ...ok, nearer: 3 },
        Africa: { ...ok, photos: 0 },
        Oceania: { ...ok, youKm: -1 },
        "North America": { ...ok, missKm: 3 * 20_050 },
        "South America": { ...ok, photos: 1.5 },
        Atlantis: ok,
      }),
    ).toEqual({ Europe: ok });
    for (const junk of [null, "x", [ok], 3]) expect(parseThinkRead(junk)).toEqual({});
    localStorage.setItem(THINK_READ_KEY, "{not json");
    expect(loadThinkRead()).toEqual({});
  });
});

describe("the words", () => {
  const t = { photos: 4, youKm: 2000, missKm: 6000, nearer: 3 };

  it("averages both sides", () => {
    expect(thinkAverages(t)).toEqual({ you: 500, miss: 1500 });
    expect(thinkAverages({ photos: 0, youKm: 0, missKm: 0, nearer: 0 })).toEqual({
      you: 0,
      miss: 0,
    });
  });

  it("says how near your pins land beside Atlas's miss, and who reads Atlas better", () => {
    expect(thinkReadLine(t, "km")).toBe(
      "Over 4 photos your pins landed 500 km from Atlas's on average; Atlas's were 1,500 km from the real places. You read it nearer than the truth on 3.",
    );
    expect(thinkReadLine({ ...t, photos: 1 }, "km")).toMatch(/^Over 1 photo your pins/);
    expect(thinkReadVerdict(t)).toBe("You read Atlas better than the right answer does.");
    expect(thinkReadVerdict({ ...t, youKm: 8000 })).toBe(
      "The right answer still sits nearer Atlas's guesses than your pins.",
    );
    expect(thinkReadVerdict({ ...t, youKm: 6000 })).toBe(
      "Your pins and the right answer sit as near Atlas's guesses.",
    );
  });
});
