/**
 * Which of the day's games Today lists: all of them, or only those still to play. The choice is
 * remembered in this browser under `whereabout:today-list`, so it holds when a game is finished
 * and the player comes back for the next one.
 */
import type { TodayGame } from "./today";

export type TodayList = "all" | "left";

export const TODAY_LIST_KEY = "whereabout:today-list";

type ListStore = Pick<Storage, "getItem" | "setItem">;

function browserStore(): ListStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // Touching localStorage itself can throw when storage is blocked.
  }
}

/** The list last chosen; every game for a first visit, blocked storage or an unknown value. */
export function loadTodayList(store: ListStore | null = browserStore()): TodayList {
  try {
    return store?.getItem(TODAY_LIST_KEY) === "left" ? "left" : "all";
  } catch {
    return "all";
  }
}

/** Remember the choice. Best effort: where storage is blocked it lasts as long as the page. */
export function saveTodayList(list: TodayList, store: ListStore | null = browserStore()): void {
  try {
    store?.setItem(TODAY_LIST_KEY, list);
  } catch {
    // Quota or privacy mode.
  }
}

/** The day's games not finished yet, a run still under way included, in the day's order. */
export function gamesLeft(games: readonly TodayGame[]): TodayGame[] {
  return games.filter((g) => g.status !== "done");
}
