/**
 * The day's three compass games as one set, for Today: North or south?, East or west? and Four
 * corners, each the same run for everyone and each ended by the first miss. Read from the games
 * Today already lists (`todayGames` in ./today.ts), so nothing new is stored, and the set's share
 * is streaks and a count against Atlas only: it names no place, side or photo. Its past days are
 * read from the tallies Today's calendar already makes (`dayTallies`).
 */

import { COMPASS_GAMES, type CompassGame } from "./compassSense";
import { ARCHIVE_DAYS } from "./dailyArchive";
import { dailyRunUrl } from "./dailyRuns";
import {
  TODAY_GAMES,
  atlasDay,
  atlasDayWords,
  dayRun,
  type AtlasCall,
  type DayTally,
  type FullDayStreak,
  type TodayGame,
} from "./today";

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

/**
 * The three runs as one line: "🌐 6 · 🧭 4 · ➕ 2 in a row", with who took the set, and the run of
 * days with all three finished (`compassRun`) once today makes it two or more.
 */
export function compassDayShare(
  day: string,
  set: readonly TodayGame[],
  href: string,
  run?: FullDayStreak,
): string {
  const rival = compassDayWords(set);
  return [
    `Whereabout · The compass · ${day}`,
    `${set.map((g) => `${g.icon} ${g.streak ?? 0}`).join(" · ")} in a row`,
    ...(rival ? [`🤖 ${rival}`] : []),
    ...(run?.today && run.days > 1
      ? [`🔥 All three finished ${run.days}${run.orMore ? "+" : ""} days in a row`]
      : []),
    dailyRunUrl(href),
  ].join("\n");
}

/** The first day all three were dealt: the set doesn't exist before it. */
export const COMPASS_SINCE: string = COMPASS_GAMES.map(
  ({ game }) => TODAY_GAMES.find((g) => g.id === game)?.since ?? "",
).reduce((a, b) => (a > b ? a : b));

/** Days the set's week looks back over, today included. */
export const COMPASS_WEEK = 7;

/** How the set went on one day. */
export interface CompassWeekDay {
  day: string;
  /** Games of the set finished, out of three. */
  done: number;
  /** Games each side took, and games level; a game Atlas sat part of out is in none of them. */
  you: number;
  atlas: number;
  level: number;
  /** Who took the set, once all three have ended and at least one can be called. */
  call: AtlasCall | null;
  /** The run of days with all three finished that this day ended, of two days or more. */
  broke: Pick<FullDayStreak, "days" | "orMore"> | null;
}

/**
 * The run of full sets that the day at `at` ended by not being one, or null: none of two days or
 * more led up to it, or it is today, which can still be finished.
 */
function brokeAt(
  tallies: readonly DayTally[],
  at: number,
): Pick<FullDayStreak, "days" | "orMore"> | null {
  if (at === 0 || compassFull(tallies[at])) return null;
  const { days } = dayRun(tallies.slice(at), compassFull);
  return days > 1 ? { days, orMore: at + 1 + days === ARCHIVE_DAYS } : null;
}

/** How many of the set's games a day finished. */
const finishedOf = (t: DayTally): number =>
  COMPASS_GAMES.filter(({ game }) => t.finished?.includes(game)).length;

/** Whether all three were finished that day. */
export const compassFull = (t: DayTally): boolean => finishedOf(t) === COMPASS_GAMES.length;

/**
 * The set on each day of the calendar's tallies, newest first as they are. Days before all three
 * games were dealt are left out.
 */
function compassDays(tallies: readonly DayTally[]): CompassWeekDay[] {
  return tallies
    .map((t, at) => ({ t, broke: brokeAt(tallies, at) }))
    .filter(({ t }) => t.day >= COMPASS_SINCE)
    .map(({ t, broke }) => {
      const calls = COMPASS_GAMES.flatMap(({ game }) => t.versus?.[game]?.call ?? []);
      const count = (c: AtlasCall) => calls.filter((x) => x === c).length;
      const [you, atlas, level] = [count("you"), count("atlas"), count("level")];
      const done = finishedOf(t);
      const called = done === COMPASS_GAMES.length && calls.length > 0;
      const call: AtlasCall = you > atlas ? "you" : you < atlas ? "atlas" : "level";
      return { day: t.day, done, you, atlas, level, call: called ? call : null, broke };
    });
}

/**
 * The set on each of the last seven days, oldest first; an early week, reaching back before the
 * set was dealt, is shorter.
 */
export function compassWeek(tallies: readonly DayTally[]): CompassWeekDay[] {
  return compassDays(tallies).slice(0, COMPASS_WEEK).reverse();
}

/**
 * Who took the day's set over every day kept, for Your map: "The daily sets of the last 30 days:
 * you took 3, Atlas took 2, 1 level." Null before one can be called.
 */
export function compassTakenWords(tallies: readonly DayTally[]): string | null {
  const calls = compassDays(tallies).flatMap((d) => d.call ?? []);
  if (calls.length === 0) return null;
  const count = (c: AtlasCall) => calls.filter((x) => x === c).length;
  const level = count("level");
  const taken = `you took ${count("you")}, Atlas took ${count("atlas")}`;
  return `The daily sets of the last ${ARCHIVE_DAYS} days: ${taken}${level > 0 ? `, ${level} level` : ""}.`;
}

/** The week's sets by who took them: "You 3, Atlas 1, level 1"; null before one can be called. */
export function compassWeekWords(week: readonly CompassWeekDay[]): string | null {
  const count = (c: AtlasCall) => week.filter((d) => d.call === c).length;
  const level = count("level");
  if (week.every((d) => d.call === null)) return null;
  return `You ${count("you")}, Atlas ${count("atlas")}${level > 0 ? `, level ${level}` : ""}`;
}

/** The run a day ended: "ended a run of 3 days"; null when it ended none. */
export function compassBrokeWords({ broke }: CompassWeekDay): string | null {
  return broke && `ended a run of ${broke.days}${broke.orMore ? "+" : ""} days`;
}

/**
 * One day of the week told whole, for a screen reader: "you took the compass, 2–1", or "not
 * played, ended a run of 3 days".
 */
export function compassWeekDayWords(d: CompassWeekDay): string {
  const broke = compassBrokeWords(d);
  return broke ? `${dayWords(d)}, ${broke}` : dayWords(d);
}

function dayWords(d: CompassWeekDay): string {
  if (d.done === 0) return "not played";
  if (d.done < COMPASS_GAMES.length) return `${d.done} of ${COMPASS_GAMES.length} finished`;
  if (d.call === null) return "all three finished";
  const level = d.level > 0 ? `, ${d.level} level` : "";
  if (d.call === "you") return `you took the compass, ${d.you}–${d.atlas}${level}`;
  if (d.call === "atlas") return `Atlas took the compass, ${d.atlas}–${d.you}${level}`;
  return `level with Atlas, ${d.you}–${d.atlas}${level}`;
}

/**
 * The run of days with all three finished, up to today, or up to yesterday while today's can
 * still be played. It can't reach past the day all three were first dealt.
 */
export function compassRun(tallies: readonly DayTally[]): FullDayStreak {
  return dayRun(tallies, compassFull);
}

/**
 * The run told on Today's card: "All three finished 3 days in a row.", with what today would make
 * it while today's are still to finish. Null when there is no run worth telling: none kept, or
 * today alone.
 */
export function compassRunWords({ days, orMore, today }: FullDayStreak): string | null {
  if (days === 0 || (today && days === 1)) return null;
  if (days === 1) return "All three finished yesterday. Finish today's to make it 2 days in a row.";
  const run = `All three finished ${days}${orMore ? "+" : ""} days in a row.`;
  return today || orMore ? run : `${run} Finish today's to make it ${days + 1}.`;
}
