/**
 * Which of the day's games Today lists: all of them, or only those still to play. The choice is
 * remembered in this browser under `whereabout:today-list`, so it holds when a game is finished
 * and the player comes back for the next one.
 */
import { TODAY_GAMES, type TodayGame, type TodayGameId, type TodayGameInfo } from "./today";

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

/**
 * "Pick one for me": a game still to play today, chosen by `roll` (a number in [0, 1), drawn
 * once per visit so the pick holds while the page rereads the clock). Games not started come
 * first; a run under way is picked only once every game has been started. Null when the day is
 * done.
 */
export function pickForMe(games: readonly TodayGame[], roll: number): TodayGame | null {
  const left = gamesLeft(games);
  const fresh = left.filter((g) => g.status === "new");
  const from = fresh.length > 0 ? fresh : left;
  if (from.length === 0) return null;
  const i = Math.min(from.length - 1, Math.max(0, Math.floor(roll * from.length)));
  return from[i];
}

/**
 * The quick games: each a run until the first miss, so a free run takes a minute or two. Once the
 * day is played, Today offers one of these to play on with, as practice that leaves the day as
 * it is.
 */
export const QUICK_GAMES: readonly TodayGameId[] = [
  "further-north",
  "odd-one-out",
  "name-country",
  "left-right",
  "fooled-atlas",
  "north-or-south",
  "east-or-west",
  "four-corners",
];

/** A game's free play, which deals a new run every time: its daily address without the daily. */
export function freeHref(info: Pick<TodayGameInfo, "href">): string {
  return info.href.replace(/[/?]daily$/, "") || "/";
}

/**
 * After the whole day is played: a quick game's free run, chosen by `roll` (a number in [0, 1)).
 * Null while any of the day's games is still to play, when "Pick one for me" has the day to offer.
 */
export function pickFreeRun(
  games: readonly TodayGame[],
  roll: number,
): (TodayGameInfo & { free: string }) | null {
  if (games.length === 0 || gamesLeft(games).length > 0) return null;
  const quick = QUICK_GAMES.flatMap((id) => TODAY_GAMES.filter((g) => g.id === id));
  if (quick.length === 0) return null;
  const pick = quick[Math.min(quick.length - 1, Math.max(0, Math.floor(roll * quick.length)))];
  return { ...pick, free: freeHref(pick) };
}
