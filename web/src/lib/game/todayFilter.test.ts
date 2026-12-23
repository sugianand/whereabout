import { beforeEach, describe, expect, it } from "vitest";

import type { TodayGame } from "./today";
import {
  TODAY_LIST_KEY,
  gamesLeft,
  loadTodayList,
  pickForMe,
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

it("gamesLeft keeps new games and runs under way, in order", () => {
  const game = (name: string, status: TodayGame["status"]) => ({ name, status }) as TodayGame;
  const games = [game("a", "new"), game("b", "done"), game("c", "going"), game("d", "done")];
  expect(gamesLeft(games).map((g) => g.name)).toEqual(["a", "c"]);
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
