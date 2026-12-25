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

export const FULL_DAY_NOTE_KEY = "whereabout:today-full-day-note";

/**
 * Whether Today should mark `day` as a full day now: true the first time it is asked for a day,
 * and false from then on, so the "Full day" note shows once rather than on every visit. Where
 * storage is missing or refuses there is nothing to remember it by, so the note shows each time.
 */
export function claimFullDayNote(day: string, store: ListStore | null = browserStore()): boolean {
  try {
    if (store?.getItem(FULL_DAY_NOTE_KEY) === day) return false;
    store?.setItem(FULL_DAY_NOTE_KEY, day);
  } catch {
    // Quota or privacy mode.
  }
  return true;
}

/**
 * The day's games not finished yet: runs still under way first, so a game left half-played heads
 * the list, then those not started. Each group keeps the day's order.
 */
export function gamesLeft(games: readonly TodayGame[]): TodayGame[] {
  return [
    ...games.filter((g) => g.status === "going"),
    ...games.filter((g) => g.status === "new"),
  ];
}

/** Where a roll (a number in [0, 1)) lands among `n` choices. */
const landsOn = (n: number, roll: number): number =>
  Math.min(n - 1, Math.max(0, Math.floor(roll * n)));

/**
 * The games "Pick one for me" draws from: those not started yet, or once every game has been
 * started, the runs still under way. Empty when the day is done.
 */
export function pickPool(games: readonly TodayGame[]): TodayGame[] {
  const left = gamesLeft(games);
  const fresh = left.filter((g) => g.status === "new");
  return fresh.length > 0 ? fresh : left;
}

/**
 * "Pick one for me": a game still to play today, chosen by `roll` (a number in [0, 1), drawn
 * once per visit so the pick holds while the page rereads the clock). Games not started come
 * first; a run under way is picked only once every game has been started. Null when the day is
 * done.
 */
export function pickForMe(games: readonly TodayGame[], roll: number): TodayGame | null {
  const from = pickPool(games);
  return from.length === 0 ? null : from[landsOn(from.length, roll)];
}

/**
 * "Pick another": a new roll that lands on any of `n` choices but the one `roll` lands on, chosen
 * by `r` (a number in [0, 1)), so the same game is never named twice in a row. With fewer than
 * two choices there is nothing else to land on, and the roll stays.
 */
export function rollAgain(roll: number, n: number, r: number): number {
  if (n < 2) return roll;
  const was = landsOn(n, roll);
  const next = landsOn(n - 1, r);
  return ((next >= was ? next + 1 : next) + 0.5) / n;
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

/** The quick games as Today lists them, in `QUICK_GAMES`' order. */
export const QUICK_RUNS: readonly TodayGameInfo[] = QUICK_GAMES.flatMap((id) =>
  TODAY_GAMES.filter((g) => g.id === id),
);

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
  const pick = QUICK_RUNS[landsOn(QUICK_RUNS.length, roll)];
  return { ...pick, free: freeHref(pick) };
}
