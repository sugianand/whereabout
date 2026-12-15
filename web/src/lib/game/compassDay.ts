/**
 * The day's three compass games as one set, for Today: North or south?, East or west? and Four
 * corners, each the same run for everyone and each ended by the first miss. Read from the games
 * Today already lists (`todayGames` in ./today.ts), so nothing new is stored, and the set's share
 * is streaks and a count against Atlas only: it names no place, side or photo.
 */

import { COMPASS_GAMES, type CompassGame } from "./compassSense";
import { dailyRunUrl } from "./dailyRuns";
import { atlasDay, atlasDayWords, type TodayGame } from "./today";

/**
 * The three compass games out of the day's, in the order Your map lists them; empty on a day
 * before all three were dealt.
 */
export function compassDay(games: readonly TodayGame[]): TodayGame[] {
  const set = COMPASS_GAMES.flatMap(({ game }) => games.filter((g) => g.id === game));
  return set.length === COMPASS_GAMES.length ? set : [];
}

/** Whether every game of the set has ended, so the three can be told as one result. */
export function compassDone(set: readonly TodayGame[]): boolean {
  return set.length > 0 && set.every((g) => g.status === "done");
}

/**
 * The game to go on to once `after` has ended: the first still to finish past it in the set's
 * order, round to the start again, so playing on from any of the three reaches them all. Null
 * when the other two have ended.
 */
export function compassNext(set: readonly TodayGame[], after: CompassGame): TodayGame | null {
  const at = set.findIndex((g) => g.id === after);
  const others = [...set.slice(at + 1), ...set.slice(0, Math.max(at, 0))];
  return others.find((g) => g.status !== "done") ?? null;
}

/**
 * The game to open the set with: a run left part way first, so it isn't forgotten behind a new
 * one, then the first still to play in the set's order. Null once every run has ended.
 */
export function compassStart(set: readonly TodayGame[]): TodayGame | null {
  return set.find((g) => g.status === "going") ?? set.find((g) => g.status !== "done") ?? null;
}

/**
 * Who took the set: "You took the compass from Atlas, 2–1"; null before a game can be called,
 * which takes Atlas pinning every photo of that run.
 */
export function compassDayWords(set: readonly TodayGame[]): string | null {
  return atlasDayWords(atlasDay(set), "the compass");
}

/** The three runs as one line: "🌐 6 · 🧭 4 · ➕ 2 in a row", with who took the set. */
export function compassDayShare(day: string, set: readonly TodayGame[], href: string): string {
  const rival = compassDayWords(set);
  return [
    `Whereabout · The compass · ${day}`,
    `${set.map((g) => `${g.icon} ${g.streak ?? 0}`).join(" · ")} in a row`,
    ...(rival ? [`🤖 ${rival}`] : []),
    dailyRunUrl(href),
  ].join("\n");
}
