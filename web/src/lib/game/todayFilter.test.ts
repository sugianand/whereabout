import { beforeEach, describe, expect, it } from "vitest";

import type { TodayGame } from "./today";
import {
  FULL_DAY_NOTE_KEY,
  TODAY_LIST_KEY,
  claimFullDayNote,
  gamesLeft,
  loadTodayList,
  freeHref,
  pickForMe,
  pickFreeRun,
  pickPool,
  rollAgain,
  QUICK_GAMES,
  saveTodayList,
} from "./todayFilter";

beforeEach(() => localStorage.clear());

describe("the choice of list", () => {
  it("is every game until one is made, then whatever was chosen last", () => {
    expect(loadTodayList()).toBe("all");
    saveTodayList("left");
    expect(loadTodayList()).toBe("left");
    saveTodayList("all");
    expect(loadTodayList()).toBe("all");
  });

  it("reads anything else kept there as every game", () => {
    localStorage.setItem(TODAY_LIST_KEY, "played");
    expect(loadTodayList()).toBe("all");
  });

  it("survives storage that is missing or refuses", () => {
    const refuse = () => {
      throw new Error("blocked");
    };
    const blocked = { getItem: refuse, setItem: refuse };
    expect(loadTodayList(blocked)).toBe("all");
    expect(loadTodayList(null)).toBe("all");
    expect(() => saveTodayList("left", blocked)).not.toThrow();
  });
});

describe("claimFullDayNote", () => {
  it("is claimed once for a day, and again on the next full day", () => {
    expect(claimFullDayNote("2026-12-24")).toBe(true);
    expect(claimFullDayNote("2026-12-24")).toBe(false);
    expect(localStorage.getItem(FULL_DAY_NOTE_KEY)).toBe("2026-12-24");
    expect(claimFullDayNote("2026-12-25")).toBe(true);
    expect(claimFullDayNote("2026-12-25")).toBe(false);
  });

  it("shows each time where storage is missing or refuses", () => {
    const refuse = () => {
      throw new Error("blocked");
    };
    const blocked = { getItem: refuse, setItem: refuse };
    expect(claimFullDayNote("2026-12-24", blocked)).toBe(true);
    expect(claimFullDayNote("2026-12-24", blocked)).toBe(true);
    expect(claimFullDayNote("2026-12-24", null)).toBe(true);
  });
});

describe("gamesLeft", () => {
  const game = (name: string, status: TodayGame["status"]) => ({ name, status }) as TodayGame;

  it("keeps new games and runs under way, dropping those played", () => {
    const games = [game("a", "new"), game("b", "done"), game("c", "new"), game("d", "done")];
    expect(gamesLeft(games).map((g) => g.name)).toEqual(["a", "c"]);
  });

  it("lists runs under way first, each group in the day's order", () => {
    const games = [
      game("a", "new"),
      game("b", "going"),
      game("c", "done"),
      game("d", "new"),
      game("e", "going"),
    ];
    expect(gamesLeft(games).map((g) => g.name)).toEqual(["b", "e", "a", "d"]);
  });

  it("is empty for a day fully played or with no games", () => {
    expect(gamesLeft([game("a", "done")])).toEqual([]);
    expect(gamesLeft([])).toEqual([]);
  });
});

describe("pickForMe", () => {
  const game = (name: string, status: TodayGame["status"]) => ({ name, status }) as TodayGame;

  it("picks among the games not started, spread over the whole roll", () => {
    const games = [game("a", "new"), game("b", "done"), game("c", "going"), game("d", "new")];
    expect(pickForMe(games, 0)?.name).toBe("a");
    expect(pickForMe(games, 0.49)?.name).toBe("a");
    expect(pickForMe(games, 0.5)?.name).toBe("d");
    expect(pickForMe(games, 0.999)?.name).toBe("d");
  });

  it("falls back to a run under way once every game has been started", () => {
    const games = [game("a", "done"), game("b", "going"), game("c", "going")];
    expect(pickForMe(games, 0)?.name).toBe("b");
    expect(pickForMe(games, 0.75)?.name).toBe("c");
  });

  it("stays in the list for a roll at or past its ends", () => {
    const games = [game("a", "new"), game("b", "new")];
    expect(pickForMe(games, 1)?.name).toBe("b");
    expect(pickForMe(games, -0.1)?.name).toBe("a");
  });

  it("has nothing to pick when every game is played", () => {
    expect(pickForMe([game("a", "done")], 0.3)).toBeNull();
    expect(pickForMe([], 0.3)).toBeNull();
  });
});

describe("pickFreeRun", () => {
  const game = (name: string, status: TodayGame["status"]) => ({ name, status }) as TodayGame;

  it("offers nothing while any of the day's games is still to play", () => {
    expect(pickFreeRun([game("a", "done"), game("b", "going")], 0)).toBeNull();
    expect(pickFreeRun([game("a", "done"), game("b", "new")], 0)).toBeNull();
    expect(pickFreeRun([], 0)).toBeNull();
  });

  it("picks a quick game's free run, spread over the whole roll, once the day is played", () => {
    const day = [game("a", "done"), game("b", "done")];
    expect(pickFreeRun(day, 0)).toMatchObject({ id: QUICK_GAMES[0], free: "/further-north" });
    const last = pickFreeRun(day, 0.999);
    expect(last?.id).toBe(QUICK_GAMES[QUICK_GAMES.length - 1]);
    expect(last?.free).toBe("/four-corners");
    const picked = new Set(
      Array.from(
        { length: QUICK_GAMES.length },
        (_, i) => pickFreeRun(day, i / QUICK_GAMES.length)?.id,
      ),
    );
    expect(picked.size).toBe(QUICK_GAMES.length);
  });
});

describe("freeHref", () => {
  it("drops the daily from a game's address", () => {
    expect(freeHref({ href: "/odd-one-out/daily" })).toBe("/odd-one-out");
    expect(freeHref({ href: "/?daily" })).toBe("/");
  });
});

describe("rollAgain", () => {
  it("lands on every other choice, never the one already picked", () => {
    for (const n of [2, 3, 8]) {
      for (let was = 0; was < n; was++) {
        const roll = (was + 0.5) / n;
        const landed = new Set<number>();
        for (let k = 0; k < 100; k++) {
          const next = rollAgain(roll, n, k / 100);
          expect(next).toBeGreaterThanOrEqual(0);
          expect(next).toBeLessThan(1);
          landed.add(Math.floor(next * n));
        }
        expect(landed.has(was)).toBe(false);
        expect(landed.size).toBe(n - 1);
      }
    }
  });

  it("keeps the roll when there is nothing else to pick", () => {
    expect(rollAgain(0.3, 1, 0.9)).toBe(0.3);
    expect(rollAgain(0.3, 0, 0.9)).toBe(0.3);
  });

  it("moves pickForMe to a different game", () => {
    const game = (name: string) => ({ name, status: "new" }) as TodayGame;
    const games = [game("a"), game("b"), game("c")];
    expect(pickPool(games)).toHaveLength(3);
    const first = pickForMe(games, 0.1)?.name;
    expect(pickForMe(games, rollAgain(0.1, 3, 0))?.name).not.toBe(first);
  });
});
