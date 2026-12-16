import { beforeEach, describe, expect, it } from "vitest";

import type { TodayGame } from "./today";
import { TODAY_LIST_KEY, gamesLeft, loadTodayList, saveTodayList } from "./todayFilter";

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
