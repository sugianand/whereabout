import { describe, expect, it } from "vitest";

import {
  DAY_LEDGER_KEY,
  type DayLedger,
  keepDays,
  LEDGER_DAYS,
  mergeDayLedger,
  parseDayLedger,
  withLedger,
} from "./dayLedger";
import type { DayTally, Versus } from "./today";

const won: Versus = { you: 3, atlas: 1, unit: "right", call: "you" };
const lost: Versus = { you: 1, atlas: 2, unit: "right", call: "atlas" };

function memoryStore(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

describe("parseDayLedger", () => {
  it("reads nothing from no value, bad JSON or a non-object", () => {
    expect(parseDayLedger(null)).toEqual({});
    expect(parseDayLedger("{oops")).toEqual({});
    expect(parseDayLedger("[1,2]")).toEqual({});
    expect(parseDayLedger("7")).toEqual({});
  });

  it("keeps well-formed days and drops malformed ones, and unknown games or calls", () => {
    const raw = JSON.stringify({
      "2026-11-02": {
        done: 2,
        of: 7,
        calls: { "further-north": "you", nope: "you", "odd-one-out": "won" },
      },
      "2026-11-03": { done: 8, of: 7, calls: {} },
      "2026-11-04": { done: -1, of: 7 },
      "Nov 5": { done: 1, of: 7, calls: {} },
      "2026-11-06": { done: 1, of: 7 },
      "2026-11-07": "x",
    });
    expect(parseDayLedger(raw)).toEqual({
      "2026-11-02": { done: 2, of: 7, calls: { "further-north": "you" } },
      "2026-11-06": { done: 1, of: 7, calls: {} },
    });
  });
});

describe("mergeDayLedger", () => {
  it("copies in the days with a game finished, the games' own copy winning", () => {
    const ledger: DayLedger = {
      "2026-11-02": { done: 1, of: 7, calls: {} },
      "2026-10-20": { done: 3, of: 7, calls: { "which-way": "atlas" } },
    };
    const tallies: DayTally[] = [
      { day: "2026-11-03", done: 0, of: 7 },
      { day: "2026-11-02", done: 2, of: 7, versus: { "further-north": won, "which-way": lost } },
    ];
    expect(mergeDayLedger(ledger, tallies, "2026-11-03")).toEqual({
      "2026-11-02": { done: 2, of: 7, calls: { "further-north": "you", "which-way": "atlas" } },
      "2026-10-20": { done: 3, of: 7, calls: { "which-way": "atlas" } },
    });
  });

  it(`drops days ${LEDGER_DAYS} days old or more, and days still to come`, () => {
    const ledger: DayLedger = {
      "2025-11-27": { done: 1, of: 7, calls: {} }, // 399 days before
      "2025-11-26": { done: 1, of: 7, calls: {} }, // 400 days before
      "2027-01-01": { done: 1, of: 7, calls: {} },
    };
    expect(Object.keys(mergeDayLedger(ledger, [], "2026-12-31"))).toEqual(["2025-11-27"]);
  });
});

describe("withLedger", () => {
  it("puts only the ledger's days older than the games keep after them, newest first", () => {
    const tallies: DayTally[] = [
      { day: "2026-12-06", done: 0, of: 7 },
      { day: "2026-12-05", done: 1, of: 7 },
    ];
    const ledger: DayLedger = {
      "2026-12-05": { done: 7, of: 7, calls: {} },
      "2026-11-02": { done: 2, of: 7, calls: { "further-north": "you" } },
      "2026-11-20": { done: 1, of: 7, calls: {} },
    };
    const out = withLedger(tallies, ledger);
    expect(out.map((t) => t.day)).toEqual(["2026-12-06", "2026-12-05", "2026-11-20", "2026-11-02"]);
    expect(out[1].done).toBe(1);
    expect(out[3].versus?.["further-north"]?.call).toBe("you");
  });
});

describe("keepDays", () => {
  const tallies: DayTally[] = [
    { day: "2026-11-02", done: 1, of: 7, versus: { "further-north": won } },
  ];

  it("saves the merged ledger and returns the days with it", () => {
    const store = memoryStore({
      [DAY_LEDGER_KEY]: JSON.stringify({ "2026-10-01": { done: 2, of: 7, calls: {} } }),
    });
    const out = keepDays(tallies, "2026-11-02", store);
    expect(out.map((t) => t.day)).toEqual(["2026-11-02", "2026-10-01"]);
    expect(JSON.parse(store.data.get(DAY_LEDGER_KEY) ?? "{}")).toEqual({
      "2026-10-01": { done: 2, of: 7, calls: {} },
      "2026-11-02": { done: 1, of: 7, calls: { "further-north": "you" } },
    });
  });

  it("still returns the games' days when storage throws or is missing", () => {
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(keepDays(tallies, "2026-11-02", throwing)).toEqual(tallies);
    expect(keepDays(tallies, "2026-11-02", null)).toEqual(tallies);
  });
});
