"use client";

import Link from "next/link";
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";

import { dayWords, shortDay } from "@/lib/dayWords";
import { inArchive, loadDailyScores } from "@/lib/game/dailyArchive";
import { formatPoints } from "@/lib/geo";
import {
  compassBrokeWords,
  compassDay,
  compassDayShare,
  compassDayWords,
  compassDone,
  compassRun,
  compassRunWords,
  compassStart,
  compassWeek,
  compassWeekDayWords,
  compassWeekWords,
  type CompassWeekDay,
} from "@/lib/game/compassDay";
import { nextRunClock, runToday, untilNextRun } from "@/lib/game/dailyRuns";
import {
  CALENDAR_WEEKS,
  TODAY_GAMES,
  atlasDay,
  atlasDayWords,
  bestFullDayDates,
  bestFullDays,
  yesterdayWords,
  calendarWeeks,
  dayNextGame,
  dayAtlasCall,
  dayPlayedWords,
  dayVersusWords,
  dayWinsWords,
  dayLossesWords,
  lastMonthAtlasWords,
  lastMonthBestGame,
  lastMonthWorstGame,
  lastMonthWords,
  lastYearWords,
  monthAtlasLead,
  monthBestGame,
  monthWorstGame,
  monthGameScores,
  monthGameScoreWords,
  type MonthGameScore,
  atlasDayRun,
  atlasRunWords,
  atlasRunAgainstWords,
  monthLastDayWords,
  monthAtlasWords,
  monthBestAtlasDay,
  monthBestAtlasRun,
  monthFullestDay,
  monthWords,
  dayTallies,
  fullDayStreak,
  fullDaysWords,
  gamesDone,
  todayGames,
  todayShare,
  type AtlasCall,
  type DayTally,
  type FullDayStreak,
  type TodayGame,
  type TodayGameInfo,
  type TodayStatus,
} from "@/lib/game/today";
import { keepDays } from "@/lib/game/dayLedger";
import {
  claimFullDayNote,
  gamesLeft,
  loadTodayList,
  QUICK_RUNS,
  pickForMe,
  pickFreeRun,
  pickPool,
  rollAgain,
  saveTodayList,
  type TodayList,
} from "@/lib/game/todayFilter";

import { ShareDay } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import ListSwitch from "./ListSwitch";

/** How often the page rereads the clock, for the countdown and a new day's deal. */
const TICK_MS = 30_000;

const systemNow = () => new Date();

const STATUS_STYLE: Record<TodayStatus, string> = {
  new: "border-graticule hover:border-chalk/50",
  going: "border-flare/60 hover:border-flare",
  done: "border-gold/60 bg-gold/5 hover:border-gold",
};

const STATUS_WORD: Record<TodayStatus, string> = {
  new: "Not started",
  going: "Under way",
  done: "Played",
};

const STATUS_TEXT: Record<TodayStatus, string> = {
  new: "text-chalk-dim",
  going: "text-flare",
  done: "text-gold",
};

function GameCard({
  info,
  game,
  month,
}: {
  info: TodayGameInfo;
  game?: TodayGame;
  /** Its score against Atlas this month, once a day of it can be called. */
  month?: MonthGameScore;
}) {
  const status = game?.status ?? "new";
  return (
    <li>
      <Link
        href={info.href}
        data-testid={`today-${info.id}`}
        data-status={game?.status}
        className={`block rounded-2xl border p-4 transition sm:p-5 ${STATUS_STYLE[status]}`}
      >
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-sign text-2xl font-bold">{info.name}</span>
          {game && (
            <span className={`text-sm font-semibold ${STATUS_TEXT[status]}`}>
              {STATUS_WORD[status]}
            </span>
          )}
        </span>
        {game && game.status !== "new" ? (
          <span className="mt-1 block text-lg font-semibold">
            {game.line}
            {game.atlas && (
              <span className="ml-2 text-sm font-normal text-chalk-dim">Atlas: {game.atlas}</span>
            )}
          </span>
        ) : (
          <span className="mt-1 block min-h-7 text-chalk-dim">{info.blurb}</span>
        )}
        {month && (
          <span
            className="mt-1 block text-sm text-chalk-dim"
            data-testid={`today-${info.id}-month`}
          >
            {monthGameScoreWords(month)}
          </span>
        )}
      </Link>
    </li>
  );
}

/** A compass game's standing on its tile: the run told short, as the card below tells it whole. */
function compassTile(game: TodayGame): string {
  if (game.status === "new") return "To play";
  return `${game.streak ?? 0} in a row${game.status === "going" ? " so far" : ""}`;
}

const WEEK_STYLE: Record<AtlasCall, string> = {
  you: "border-gold bg-gold font-semibold text-ocean-deep",
  atlas: "border-flare/60 bg-flare/20 text-chalk",
  level: "border-chalk/40 text-chalk",
};

/** A day's mark in the compass week: who took the set, or how much of it was finished. */
function weekMark({ call, done }: CompassWeekDay): string {
  if (call) return CALL_WORD[call];
  return done === 0 ? "–" : done === 3 ? "All" : `${done}/3`;
}

/**
 * How the set went on each of the last seven days, today last. Nothing until a day before today
 * has a run in it: until then the card above already tells all there is.
 */
function CompassWeek({ week, today }: { week: readonly CompassWeekDay[]; today: string }) {
  if (!week.some((d) => d.day !== today && d.done > 0)) return null;
  const words = compassWeekWords(week);
  // The latest run to end, told in words: a dash on its own doesn't say what it cost.
  const broke = week.findLast((d) => d.broke);
  return (
    <div className="mt-4" data-testid="compass-week">
      <h3 id="compass-week" className="text-sm font-semibold">
        Last seven days
      </h3>
      {words && (
        <p className="text-sm text-chalk-dim" data-testid="compass-week-line">
          {`Days taken: ${words}.`}
        </p>
      )}
      <ol aria-labelledby="compass-week" className="mt-2 grid grid-cols-7 gap-1 sm:gap-1.5">
        {week.map((d) => {
          const name = d.day === today ? "Today" : dayWords(d.day, { weekday: "long" });
          const style = d.call
            ? WEEK_STYLE[d.call]
            : d.done > 0
              ? "border-gold/40 text-chalk"
              : "border-chalk/15 text-chalk-dim";
          return (
            <li
              key={d.day}
              data-testid={`compass-week-${d.day}`}
              data-call={d.call ?? undefined}
              aria-current={d.day === today ? "date" : undefined}
              aria-label={`${name}: ${compassWeekDayWords(d)}`}
              className={`flex h-12 flex-col items-center justify-center rounded-lg border text-xs leading-tight ${style} ${
                d.day === today ? "ring-2 ring-flare" : ""
              }`}
            >
              <span>{dayWords(d.day, { weekday: "short" })}</span>
              <span className="tabular mt-0.5">{weekMark(d)}</span>
            </li>
          );
        })}
      </ol>
      {broke && (
        <p className="mt-2 text-sm text-chalk-dim" data-testid="compass-week-broke">
          {`${dayWords(broke.day, { weekday: "long" })}${
            broke.done === 0 ? " went unplayed and" : `, with ${broke.done} of 3 finished,`
          } ${compassBrokeWords(broke)}.`}
        </p>
      )}
    </div>
  );
}

/**
 * The day's three compass games side by side above the list, each done or still to play, under one
 * button that opens the game to play first or carry on with (`compassStart`), and once all three
 * have ended who took the set and one share for the three (`lib/game/compassDay.ts`). A run of
 * days with all three finished is counted under the heading, and the last seven days follow.
 */
function CompassDayCard({
  day,
  set,
  tallies,
}: {
  day: string;
  set: readonly TodayGame[];
  tallies: readonly DayTally[];
}) {
  const left = set.length - gamesDone(set);
  const done = compassDone(set);
  const words = compassDayWords(set);
  const start = compassStart(set);
  const run = compassRun(tallies);
  const runWords = compassRunWords(run);
  return (
    <section
      aria-labelledby="compass-day"
      data-testid="compass-day"
      className="mt-6 rounded-2xl border border-graticule p-4 sm:p-5"
    >
      <h2 id="compass-day" className="font-sign text-2xl font-bold">
        The compass
      </h2>
      <p className="mt-1 text-chalk-dim" data-testid="compass-day-line">
        {done
          ? words
            ? `${words}.`
            : "All three played."
          : `Three quick runs, each until your first miss. ${left} left to finish.`}
      </p>
      {runWords && (
        <p className="mt-1 font-semibold text-gold" data-testid="compass-day-run">
          {runWords}
        </p>
      )}
      {start && (
        <Link
          href={start.href}
          data-testid="compass-day-start"
          className="mt-3 inline-block rounded-full bg-flare px-5 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
        >
          {`${start.status === "going" ? "Carry on" : left === set.length ? "Start" : "Next"}: ${start.name}`}
        </Link>
      )}
      {/* One column on a narrow phone with large text, three side by side on any other. */}
      <ul className="mt-3 grid gap-2 min-[20rem]:grid-cols-3" aria-label="Today's compass games">
        {set.map((g) => (
          <li key={g.id}>
            <Link
              href={g.href}
              data-testid={`compass-day-${g.id}`}
              data-status={g.status}
              className={`flex h-full flex-col justify-between gap-1 rounded-xl border p-3 transition ${STATUS_STYLE[g.status]}`}
            >
              <span className="font-sign text-lg font-bold leading-tight">{g.name}</span>
              <span className={`text-sm font-semibold ${STATUS_TEXT[g.status]}`}>
                {compassTile(g)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {done && (
        <ShareDay
          label="Share the compass"
          squares={false}
          shareText={(href) => compassDayShare(day, set, href, run)}
        />
      )}
      <CompassWeek week={compassWeek(tallies)} today={day} />
    </section>
  );
}

const CALL_WORD: Record<AtlasCall, string> = { you: "You", atlas: "Atlas", level: "Level" };

const CALL_STYLE: Record<AtlasCall, string> = {
  you: "bg-gold text-ocean-deep",
  atlas: "bg-flare/20 text-chalk",
  level: "bg-chalk/10 text-chalk",
};

function tally(n: number, unit: string): string {
  return unit === "points" ? formatPoints(n) : String(n);
}

/**
 * You against Atlas on the day's finished games: who took each one, and who took the day. A game
 * Atlas sat part of out is listed without a call, so the count is only over like for like.
 */
function AtlasDayCard({ games }: { games: readonly TodayGame[] }) {
  const day = atlasDay(games);
  const words = atlasDayWords(day);
  return (
    <section
      aria-labelledby="atlas-day"
      data-testid="atlas-day"
      data-call={day.call ?? undefined}
      className="mt-6 rounded-2xl border border-graticule p-4 sm:p-5"
    >
      <h2 id="atlas-day" className="font-sign text-2xl font-bold">
        Atlas&apos;s day
      </h2>
      <p className="mt-1 text-lg font-semibold" data-testid="atlas-day-call">
        {words
          ? `${words}.`
          : "Finish a game Atlas played all the way through to see who takes the day."}
      </p>
      {day.called.length > 0 && (
        <ul className="mt-3 divide-y divide-chalk/10" aria-label="Game by game">
          {day.called.map((g) => {
            const v = g.versus!;
            return (
              <li
                key={g.id}
                data-testid={`atlas-day-${g.id}`}
                data-call={v.call}
                className="flex items-center justify-between gap-3 py-2"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{g.name}</span>
                  <span className="tabular block text-sm text-chalk-dim">
                    {`You ${tally(v.you, v.unit)} · Atlas ${tally(v.atlas, v.unit)} ${v.unit}`}
                  </span>
                </span>
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold ${CALL_STYLE[v.call]}`}
                >
                  {CALL_WORD[v.call]}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {day.uncalled.length > 0 && (
        <p className="mt-3 text-sm text-chalk-dim" data-testid="atlas-day-uncalled">
          {`No call on ${day.uncalled.map((g) => g.name).join(", ")}: `}
          {day.uncalled.every((g) => g.id === "daily-five")
            ? "its score against Atlas isn't kept here."
            : "Atlas played only some of the photos, or its score isn't kept here."}
        </p>
      )}
    </section>
  );
}

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** How far each arrow key moves on the calendar: a day across, a week up or down. */
const ARROW_STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

function streakLine(streak: FullDayStreak, left: number, total: number): string {
  if (streak.days === 0) return `Finish all ${total} in one day to start a run of full days.`;
  const run = `${fullDaysWords(streak)} in a row.`;
  if (streak.today || streak.orMore) return run;
  return `${run} Finish today's ${left} to make it ${streak.days + 1}.`;
}

/**
 * What a day on the calendar says, aloud and on a tap: "November 2: 2 of 7 finished", or "November
 * 2: every game finished, in your best run" for a day of the best run to win back. A day where you
 * beat Atlas at more games than it beat you adds "you took the day from Atlas".
 */
function dayCellWords(tally: DayTally, today: boolean, best = false): string {
  const name = today ? "Today" : dayWords(tally.day);
  const full = tally.done >= tally.of;
  const count = full ? "every game finished" : `${tally.done} of ${tally.of} finished`;
  const won = dayAtlasCall(tally) === "you" ? ", you took the day from Atlas" : "";
  return `${name}: ${count}${best ? ", in your best run" : ""}${won}`;
}

/**
 * One day on the calendar: gold when every game was finished, else how many were. A button, so a
 * tap says the day in words under the calendar where a hover only shows its title. A day of the
 * best run, while the run now is shorter, has a gold line under it; a day taken from Atlas, a
 * small dot in its corner.
 */
function DayCell({
  tally,
  today,
  first,
  picked,
  best,
  onPick,
}: {
  tally: DayTally;
  today: boolean;
  first: boolean;
  picked: boolean;
  best: boolean;
  onPick: (day: string) => void;
}) {
  const { done, of: total } = tally;
  const full = done >= total;
  const month = first || tally.day.endsWith("-01");
  const words = dayCellWords(tally, today, best);
  const style = full
    ? "border-gold bg-gold font-semibold text-ocean-deep"
    : done > 0
      ? "border-gold/40 text-chalk"
      : "border-chalk/15 text-chalk-dim";
  return (
    <li>
      <button
        type="button"
        data-testid={`day-${tally.day}`}
        data-done={done}
        data-best={best || undefined}
        aria-current={today ? "date" : undefined}
        aria-pressed={picked}
        title={words}
        onClick={() => onPick(tally.day)}
        className={`relative flex h-12 w-full flex-col items-center justify-center rounded-lg border text-xs leading-tight ${style} ${
          today ? "ring-2 ring-flare" : ""
        } ${picked ? "outline-2 outline-offset-2 outline-chalk" : ""}`}
      >
        {/* Named by its words rather than an aria-label, so the name holds what the cell shows. */}
        <span className="sr-only">{words}</span>
        <span aria-hidden="true">
          {month ? shortDay(tally.day) : dayWords(tally.day, { day: "numeric" })}
        </span>
        <span aria-hidden="true" className="tabular mt-0.5">
          {full ? "All" : done > 0 ? done : ""}
        </span>
        {dayAtlasCall(tally) === "you" && (
          <span
            aria-hidden="true"
            data-testid="took-day-dot"
            className={`absolute top-1 right-1 size-1.5 rounded-full ${full ? "bg-ocean-deep" : "bg-gold"}`}
          />
        )}
        {best && (
          <span
            aria-hidden="true"
            data-testid="best-run-line"
            className="absolute inset-x-1 -bottom-1 h-0.5 rounded-full bg-gold"
          />
        )}
      </button>
    </li>
  );
}

/**
 * The run of full days, and the last weeks with how much of each day was finished. `share` builds
 * a past day's share line from the page's address, so a tapped day can be passed on by itself.
 */
function FullDays({
  tallies,
  history = tallies,
  today,
  share,
}: {
  tallies: readonly DayTally[];
  /**
   * The days the games keep and, after them, older days from the day ledger (`keepDays`), so
   * last month's lines count the whole of last month.
   */
  history?: readonly DayTally[];
  today: string;
  share: (day: string, href: string) => string;
}) {
  const streak = fullDayStreak(tallies);
  // The longest run kept, when it is longer than the one now: something to win back.
  const best = bestFullDays(tallies);
  // Its days, marked on the calendar only while there is a longer run to win back.
  const bestDays = new Set(best.days > streak.days ? bestFullDayDates(tallies) : []);
  // What the player left yesterday, so a new day opens on how the last one went.
  const yesterday = yesterdayWords(tallies);
  // The month so far, under the calendar.
  const month = monthWords(tallies, today);
  // Its fullest day, a tap away from being opened on the calendar.
  const fullest = monthFullestDay(tallies, today);
  // And how the month's days have gone against Atlas, once one can be called.
  const monthAtlas = monthAtlasWords(tallies, today);
  // Who leads the month, so a player behind has a reason to come back tomorrow.
  const monthLead = monthAtlasLead(tallies, today);
  // A run of days taken from Atlas, so a player on one has a reason to keep it going; or Atlas's
  // own run, so a player on the wrong end of one has a reason to break it.
  const atlasRun = atlasRunWords(atlasDayRun(tallies)) ?? atlasRunAgainstWords(tallies);
  // The month's longest run when the one now falls short of it, so there is a mark to beat.
  const bestRun = monthBestAtlasRun(tallies, today);
  // The game the month's wins against Atlas come from most, a tap from playing it again.
  const bestGame = monthBestGame(tallies, today);
  // And the game Atlas wins most this month, a tap from winning it back.
  const worstGame = monthWorstGame(tallies, today);
  // On the month's last day, what today decides: the contest's final stakes.
  const lastDay = monthLastDayWords(tallies, today);
  // Its best day against Atlas, a tap away from being opened on the calendar.
  const monthBest = monthBestAtlasDay(tallies, today);
  // In a new month's first week, how the last one ended, so its days aren't lost from sight.
  const lastMonth = lastMonthWords(history, today);
  // And how it went against Atlas, so last month's contest has a result.
  const lastMonthAtlas = lastMonth ? lastMonthAtlasWords(history, today) : null;
  // And the game last month was won on most against Atlas, a tap from playing it again.
  const lastMonthGame = lastMonthBestGame(history, today);
  // And the game Atlas won most last month, a tap from winning it back in the new one.
  const lastMonthAtlasGame = lastMonthWorstGame(history, today);
  // In a new year's first week, how last year went, from the day ledger.
  const lastYear = lastYearWords(history, today);
  const total = tallies[0]?.of ?? TODAY_GAMES.length;
  const left = total - (tallies[0]?.done ?? 0);
  const cells = calendarWeeks(tallies).flat();
  // The marks on the calendar's days, explained under it while one is there to read.
  const keyDot = cells.some((t) => t && dayAtlasCall(t) === "you");
  const keyLine = cells.some((t) => t && bestDays.has(t.day));
  // The day last tapped, said in words under the calendar; a second tap puts it away.
  const [picked, setPicked] = useState<string | null>(null);
  const pickedTally = tallies.find((t) => t.day === picked);
  const pickedPlayed = pickedTally ? dayPlayedWords(pickedTally, pickedTally.day === today) : null;
  const pickedVersus = pickedTally ? dayVersusWords(pickedTally) : null;
  // And which games it was won on, so a good day against Atlas says where it was good.
  const pickedWins = pickedTally ? dayWinsWords(pickedTally) : null;
  // And which Atlas took, so the player knows where to win days back.
  const pickedLosses = pickedTally ? dayLossesWords(pickedTally) : null;
  // A past day both full and taken from Atlas went as well as a day can: said in gold.
  const pickedBest =
    pickedTally &&
    pickedTally.day !== today &&
    pickedTally.done >= pickedTally.of &&
    dayAtlasCall(pickedTally) === "you";
  // Today, still under way: the first game left leads on into the day.
  const nextGame = pickedTally && pickedTally.day === today ? dayNextGame(pickedTally) : null;
  // A past day whose Daily Five was missed on the day: played since from the archive, it says the
  // score; otherwise it can still be played. Read on the tap, since storage only exists in the
  // browser.
  const missed =
    pickedTally &&
    pickedTally.day !== today &&
    inArchive(pickedTally.day, today) &&
    !pickedTally.finished?.includes("daily-five")
      ? pickedTally.day
      : null;
  const playedLater = missed ? loadDailyScores(today)[missed] : undefined;
  const makeUp = missed && playedLater === undefined ? missed : null;
  // A past day with a game finished can be shared on its own; today has its own share above.
  const sharePast =
    pickedTally && pickedTally.day !== today && pickedTally.done > 0 ? pickedTally.day : null;
  const pick = (day: string) => setPicked((p) => (p === day ? null : day));
  const calendar = useRef<HTMLDivElement>(null);
  // Arriving from an archived Daily Five's results (`/today?day=2026-11-02`), that day opens
  // already tapped and is brought into view, so the player lands back where they left.
  useEffect(() => {
    const day = new URLSearchParams(window.location.search).get("day");
    if (!day || !tallies.some((t) => t.day === day)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPicked(day);
    calendar.current
      ?.querySelector<HTMLElement>(`[data-testid="day-${day}"]`)
      ?.scrollIntoView?.({ block: "center" });
    // Read once, on arrival: later taps choose the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A tapped day's words and its button sit under the calendar, which on a phone can be below the
  // screen's edge: bring them up just far enough to read, and not at all when already in view.
  const said = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (picked !== null) said.current?.scrollIntoView?.({ block: "nearest" });
  }, [picked]);
  // Escape, or a tap anywhere outside the calendar and its words, puts a tapped day away.
  useEffect(() => {
    if (picked === null) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setPicked(null);
    };
    const onPointer = (event: PointerEvent) => {
      if (!calendar.current?.contains(event.target as Node)) setPicked(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [picked]);
  // The arrow keys step a day, or a week up and down; Home and End jump to the first day shown
  // and to today. Each says the day reached as a tap does.
  const step = (event: KeyboardEvent<HTMLOListElement>) => {
    const by = ARROW_STEPS[event.key];
    const jump = event.key === "Home" || event.key === "End";
    const from = (event.target as HTMLElement).closest("button");
    const at = cells.findIndex((t) => t && from?.dataset.testid === `day-${t.day}`);
    if ((by === undefined && !jump) || at < 0) return;
    event.preventDefault();
    const to =
      event.key === "Home"
        ? cells.find((t) => t)
        : event.key === "End"
          ? cells.find((t) => t?.day === today)
          : cells[at + by];
    if (!to) return;
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-testid="day-${to.day}"]`)?.focus();
    setPicked(to.day);
  };
  return (
    <section aria-labelledby="full-days" className="mt-10">
      <h2 id="full-days" className="font-sign text-2xl font-bold">
        Full days
      </h2>
      <p className="mt-1 text-chalk-dim" data-testid="full-day-streak">
        {streakLine(streak, left, total)}
      </p>
      {yesterday && (
        <p className="mt-1 text-sm text-chalk-dim" data-testid="full-day-yesterday">
          {yesterday}
        </p>
      )}
      {best.days > streak.days && (
        <p className="mt-1 text-sm text-gold" data-testid="full-day-best">
          {`Best run: ${fullDaysWords(best)}.`}
        </p>
      )}
      <div
        aria-hidden="true"
        className="mt-4 grid grid-cols-7 gap-1.5 text-center text-xs text-chalk-dim"
      >
        {WEEKDAYS.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div ref={calendar}>
        <ol
          aria-label={`The last ${CALENDAR_WEEKS} weeks`}
          className="mt-1.5 grid grid-cols-7 gap-1.5"
          onKeyDown={step}
        >
          {cells.map((tally, i) =>
            tally ? (
              <DayCell
                key={tally.day}
                tally={tally}
                today={tally.day === today}
                first={i === 0}
                picked={tally.day === picked}
                best={bestDays.has(tally.day)}
                onPick={pick}
              />
            ) : (
              <li key={`to-come-${i}`} aria-hidden="true" />
            ),
          )}
        </ol>
        {(keyDot || keyLine) && (
          <ul
            aria-label="Key"
            className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-chalk-dim"
            data-testid="calendar-key"
          >
            {keyDot && (
              <li className="flex items-center gap-1.5" data-testid="calendar-key-dot">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-gold" />a day you took
                from Atlas
              </li>
            )}
            {keyLine && (
              <li className="flex items-center gap-1.5" data-testid="calendar-key-line">
                <span aria-hidden="true" className="h-0.5 w-4 rounded-full bg-gold" />
                your best run of full days
              </li>
            )}
          </ul>
        )}
        {month && (
          <p className="mt-2 text-sm text-chalk-dim" data-testid="full-day-month">
            {month}
            {fullest && (
              <>
                {` Most games in a day: ${fullest.games}, on `}
                <button
                  type="button"
                  data-testid="full-day-month-fullest"
                  aria-pressed={picked === fullest.day}
                  onClick={() => setPicked(fullest.day)}
                  className="-my-3 inline-block py-3 font-semibold text-chalk underline decoration-chalk/40 underline-offset-2 hover:decoration-chalk"
                >
                  {dayWords(fullest.day)}
                </button>
                .
              </>
            )}
          </p>
        )}
        {monthAtlas && (
          <p className="mt-1 text-sm text-chalk-dim" data-testid="full-day-month-atlas">
            {monthAtlas}
            {monthLead && (
              <>
                {" "}
                <span className="font-semibold text-chalk" data-testid="full-day-month-lead">
                  {monthLead}
                </span>
              </>
            )}
            {monthBest && (
              <>
                {" Best day: "}
                <button
                  type="button"
                  data-testid="full-day-month-best"
                  aria-pressed={picked === monthBest}
                  onClick={() => setPicked(monthBest)}
                  className="-my-3 inline-block py-3 font-semibold text-gold underline decoration-gold/40 underline-offset-2 hover:decoration-gold"
                >
                  {dayWords(monthBest)}
                </button>
                .
              </>
            )}
          </p>
        )}
        {atlasRun && (
          <p className="mt-1 text-sm text-gold" data-testid="full-day-atlas-run">
            {atlasRun}
          </p>
        )}
        {bestRun && (
          <p className="mt-1 text-sm text-chalk-dim" data-testid="full-day-atlas-best-run">
            {`Longest run this month: ${bestRun.days} days taken from Atlas, from `}
            <button
              type="button"
              data-testid="full-day-atlas-best-run-day"
              aria-pressed={picked === bestRun.first}
              onClick={() => setPicked(bestRun.first)}
              className="-my-3 inline-block py-3 font-semibold text-chalk underline decoration-chalk/40 underline-offset-2 hover:decoration-chalk"
            >
              {dayWords(bestRun.first)}
            </button>
            .
          </p>
        )}
        {bestGame && (
          <p className="mt-1 text-sm text-chalk-dim" data-testid="full-day-month-best-game">
            {"Your best game against Atlas: "}
            <Link
              href={bestGame.game.href}
              data-testid="full-day-month-best-game-link"
              className="-my-3 inline-block py-3 font-semibold text-gold underline decoration-gold/40 underline-offset-2 hover:decoration-gold"
            >
              {bestGame.game.name}
            </Link>
            {`, ${bestGame.wins} ${bestGame.wins === 1 ? "win" : "wins"}.`}
          </p>
        )}
        {worstGame && (
          <p className="mt-1 text-sm text-chalk-dim" data-testid="full-day-month-worst-game">
            {"Atlas's best game against you: "}
            <Link
              href={worstGame.game.href}
              data-testid="full-day-month-worst-game-link"
              className="-my-3 inline-block py-3 font-semibold text-chalk underline decoration-chalk/40 underline-offset-2 hover:decoration-chalk"
            >
              {worstGame.game.name}
            </Link>
            {`, ${worstGame.wins} ${worstGame.wins === 1 ? "win" : "wins"}.`}
          </p>
        )}
        {lastDay && (
          <p className="mt-1 text-sm font-semibold text-gold" data-testid="full-day-month-last-day">
            {lastDay}
          </p>
        )}
        {lastYear && (
          <p className="mt-1 text-sm text-chalk-dim" data-testid="full-day-last-year">
            {lastYear}
          </p>
        )}
        {lastMonth && (
          <p className="mt-1 text-sm text-chalk-dim" data-testid="full-day-last-month">
            {lastMonth}
            {lastMonthAtlas && (
              <span data-testid="full-day-last-month-atlas">{` ${lastMonthAtlas}`}</span>
            )}
          </p>
        )}
        {lastMonthGame && (
          <p className="mt-1 text-sm text-chalk-dim" data-testid="full-day-last-month-best-game">
            {`Your best game against Atlas in ${lastMonthGame.month}: `}
            <Link
              href={lastMonthGame.game.href}
              data-testid="full-day-last-month-best-game-link"
              className="-my-3 inline-block py-3 font-semibold text-gold underline decoration-gold/40 underline-offset-2 hover:decoration-gold"
            >
              {lastMonthGame.game.name}
            </Link>
            {`, ${lastMonthGame.wins} ${lastMonthGame.wins === 1 ? "win" : "wins"}.`}
          </p>
        )}
        {lastMonthAtlasGame && (
          <p className="mt-1 text-sm text-chalk-dim" data-testid="full-day-last-month-worst-game">
            {`Atlas's best game against you in ${lastMonthAtlasGame.month}: `}
            <Link
              href={lastMonthAtlasGame.game.href}
              data-testid="full-day-last-month-worst-game-link"
              className="-my-3 inline-block py-3 font-semibold text-chalk underline decoration-chalk/40 underline-offset-2 hover:decoration-chalk"
            >
              {lastMonthAtlasGame.game.name}
            </Link>
            {`, ${lastMonthAtlasGame.wins} ${lastMonthAtlasGame.wins === 1 ? "win" : "wins"}.`}
          </p>
        )}
        <div ref={said}>
          <p
            aria-live="polite"
            className="mt-2 min-h-5 text-sm text-chalk"
            data-testid="full-day-picked"
          >
            {pickedTally
              ? dayCellWords(pickedTally, pickedTally.day === today, bestDays.has(pickedTally.day))
              : ""}
            {pickedBest && (
              <span className="block font-semibold text-gold" data-testid="full-day-crowned">
                A full day, and taken from Atlas.
              </span>
            )}
            {pickedPlayed && (
              <span className="block text-chalk-dim" data-testid="full-day-played">
                {pickedPlayed}
              </span>
            )}
            {pickedVersus && (
              <span className="block text-chalk-dim" data-testid="full-day-versus">
                {pickedVersus}
              </span>
            )}
            {pickedWins && (
              <span className="block text-gold" data-testid="full-day-wins">
                {pickedWins}
              </span>
            )}
            {pickedLosses && (
              <span className="block text-chalk-dim" data-testid="full-day-losses">
                {pickedLosses}
              </span>
            )}
            {playedLater !== undefined && (
              <span className="block text-chalk-dim" data-testid="full-day-played-later">
                {`Daily Five, played later: ${formatPoints(playedLater)}`}
              </span>
            )}
          </p>
          {/* Inside the calendar's box, so the tap that follows it isn't taken as a tap outside. */}
          {makeUp && (
            <Link
              href={`/?daily=${makeUp}`}
              data-testid="full-day-make-up"
              className="mt-2 inline-flex min-h-11 items-center rounded-full border border-gold/60 px-4 text-sm font-semibold text-gold transition hover:border-gold"
            >
              {`Play ${dayWords(makeUp)}'s Daily Five`}
            </Link>
          )}
          {nextGame && (
            <Link
              href={nextGame.href}
              data-testid="full-day-next"
              className="mt-2 inline-flex min-h-11 items-center rounded-full border border-gold/60 px-4 text-sm font-semibold text-gold transition hover:border-gold"
            >
              {`Play ${nextGame.name}`}
            </Link>
          )}
          {sharePast && (
            <div data-testid="full-day-share">
              <ShareDay
                key={sharePast}
                label={`Share ${dayWords(sharePast)}`}
                squares={false}
                shareText={(href) => share(sharePast, href)}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Today: every daily game on one page, each showing how it stands in this browser, with the time
 * to the next deal, one share line for the whole day and the run of days with every game finished
 * (`lib/game/today.ts`). Read after mount,
 * so the static page never guesses at it, and again when a page comes back into view or the
 * clock passes midnight UTC.
 */
export default function Today({
  deckIds,
  now = systemNow,
  random = Math.random,
}: {
  deckIds: readonly string[];
  now?: () => Date;
  /** Draws the pick's roll, once per visit and again for each "Pick another". */
  random?: () => number;
}) {
  const [view, setView] = useState<{
    day: string;
    games: TodayGame[];
    tallies: DayTally[];
    /** `tallies` with the day ledger's older days after them. */
    history: DayTally[];
    until: string;
    /** The next deal on the player's own clock. */
    at: string;
  } | null>(null);

  const [list, setList] = useState<TodayList>("all");
  // One roll per visit: the pick holds while the clock is reread, and moves on only when the
  // game it named is played or the player asks for another.
  const [roll, setRoll] = useState(random);

  const read = useCallback(() => {
    const at = now();
    const day = runToday(at);
    const tallies = dayTallies(day, deckIds, at);
    setView({
      day,
      games: todayGames(day, deckIds, at),
      tallies,
      history: keepDays(tallies, day),
      until: untilNextRun(at),
      at: nextRunClock(at),
    });
  }, [deckIds, now]);

  useEffect(() => {
    // Storage only exists in the browser, so the day is read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    read();
    setList(loadTodayList());
    const tick = window.setInterval(read, TICK_MS);
    const onShow = () => {
      if (document.visibilityState === "visible") read();
    };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pageshow", onShow);
    };
  }, [read]);

  const total = view?.games.length ?? TODAY_GAMES.length;
  const done = view ? gamesDone(view.games) : 0;
  // With nothing finished, or everything, the two lists would be the same or one of them empty.
  const narrows = done > 0 && done < total;
  // Each game's month against Atlas, shown on its card once a day of it can be called.
  const monthScores = view ? monthGameScores(view.tallies, view.day) : null;
  const listed = view && narrows && list === "left" ? gamesLeft(view.games) : view?.games;
  // The tab tells how far through the day the player is, for a pinned or background tab. The
  // page's own <title> is React's to render, and hydrating it can write its words back after this
  // has run, so the count is put back whenever the title changes while Today is open.
  useEffect(() => {
    if (!view) return;
    const before = document.title;
    const mine = `Today · ${done === total ? `all ${total}` : `${done} of ${total}`} played — Whereabout`;
    const keep = () => {
      if (document.title !== mine) document.title = mine;
    };
    keep();
    const watch = new MutationObserver(keep);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => {
      watch.disconnect();
      // Leaving for another page, whose own title may already be set: only take back our own.
      if (document.title === mine) document.title = before;
    };
  }, [view, done, total]);

  // The day just made full is marked once, on the first visit that finds it so; the note then
  // stays for that visit and isn't shown again on the next.
  const [fullNote, setFullNote] = useState<string | null>(null);
  const fullDay = view && total > 0 && done === total ? view.day : null;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (fullDay && claimFullDayNote(fullDay)) setFullNote(fullDay);
  }, [fullDay]);
  const streakNow = view ? fullDayStreak(view.tallies) : null;
  const noteShown = view !== null && fullNote === view.day;
  // The day's one share: in the "Full day" note while it shows, since the moment the day is made
  // full is the moment to share it, and below the list otherwise.
  const shareDay = view && done > 0 && (
    <ShareDay
      label="Share your day"
      squares={false}
      shareText={(href) =>
        todayShare(
          view.day,
          view.games,
          href,
          fullDayStreak(view.tallies),
          monthAtlasLead(view.tallies, view.day),
          atlasDayRun(view.tallies),
          monthBestGame(view.tallies, view.day),
        )
      }
    />
  );

  const compass = view ? compassDay(view.games) : [];
  const pick = view ? pickForMe(view.games, roll) : null;
  const freeRun = view ? pickFreeRun(view.games, roll) : null;
  // How many games the pick on show is drawn from, so "Pick another" can land on a different one.
  const pool = pick ? pickPool(view!.games).length : freeRun ? QUICK_RUNS.length : 0;
  const again = pool > 1 && (
    <button
      type="button"
      data-testid="today-pick-again"
      onClick={() => setRoll((r) => rollAgain(r, pool, random()))}
      className="min-h-11 rounded-full border border-chalk/30 px-4 text-sm font-semibold text-chalk transition hover:border-chalk/60"
    >
      Pick another
    </button>
  );

  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="font-sign text-3xl font-extrabold tracking-tight">
          Whereabout
        </Link>
        <GamesMenu screen="today" streakHref="/streak" />
      </div>
      <h1 className="mt-8 font-sign text-6xl font-extrabold leading-none tracking-tight">Today</h1>
      <p className="mt-2 min-h-7 text-sm text-gold">
        {view && dayWords(view.day, { weekday: "long", month: "long", day: "numeric" })}
      </p>
      <p className="mt-1 text-lg text-chalk-dim" role="status" data-testid="today-standing">
        {view
          ? done === total
            ? `All ${total} played. The next deal is in ${view.until}, at ${view.at}.`
            : `${done} of ${total} played. The next deal is in ${view.until}, at ${view.at}.`
          : `${total} games, the same deal for everyone.`}
      </p>
      {view && (
        <div
          className="mt-2 h-2.5 overflow-hidden rounded-full bg-ocean-deep"
          role="meter"
          aria-label="Today's games finished"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          aria-valuetext={`${done} of ${total} played`}
          data-testid="today-progress"
        >
          <div
            className={`h-full rounded-full transition-[width] ${done === total ? "bg-gold" : "bg-flare"}`}
            style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
          />
        </div>
      )}

      {noteShown && (
        <div
          className="mt-4 rounded-2xl border border-gold bg-gold/10 p-4 text-chalk"
          data-testid="today-full-day"
        >
          <span className="block font-sign text-2xl font-bold text-gold">Full day</span>
          <span className="mt-1 block">
            {`Every game played today.${
              streakNow?.today && (streakNow.days > 1 || streakNow.orMore)
                ? ` ${fullDaysWords(streakNow)} in a row.`
                : ""
            }`}
          </span>
          {shareDay}
        </div>
      )}

      {pick && (
        <div className="mt-4">
          <p className="text-sm text-chalk-dim">Picked for you</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span aria-live="polite">
              <Link
                href={pick.href}
                data-testid="today-pick"
                className="inline-flex min-h-11 items-center rounded-full border border-gold/60 px-5 font-semibold text-gold transition hover:border-gold hover:bg-gold/5"
              >
                {`${pick.status === "going" ? "Carry on" : "Play"}: ${pick.name}`}
              </Link>
            </span>
            {again}
          </div>
        </div>
      )}

      {freeRun && (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="today-free">
          <span aria-live="polite">
            <Link
              href={freeRun.free}
              data-testid="today-free-run"
              className="inline-flex min-h-11 items-center rounded-full border border-gold/60 px-5 font-semibold text-gold transition hover:border-gold hover:bg-gold/5"
            >
              {`Free run: ${freeRun.name}`}
            </Link>
          </span>
          {again}
          <span className="text-sm text-chalk-dim">
            Just for fun: today&apos;s results stay as they are.
          </span>
        </p>
      )}

      {view && compass.length > 0 && (
        <CompassDayCard day={view.day} set={compass} tallies={view.tallies} />
      )}

      {narrows && (
        <ListSwitch
          label="Games to list"
          choices={[
            ["all", `All ${total}`],
            ["left", `Still to play: ${total - done}`],
          ]}
          chosen={list}
          onChange={(next) => {
            setList(next);
            saveTodayList(next);
          }}
        />
      )}

      <ul className={`${narrows ? "mt-4" : "mt-6"} space-y-3`} aria-label="Today's games">
        {(listed ?? TODAY_GAMES).map((info) => (
          <GameCard
            key={info.id}
            info={info}
            game={view?.games.find((g) => g.id === info.id)}
            month={monthScores?.[info.id]}
          />
        ))}
      </ul>

      {view && done > 0 && <AtlasDayCard games={view.games} />}

      {shareDay && !noteShown && <div className="mt-6">{shareDay}</div>}

      {view && (
        <FullDays
          tallies={view.tallies}
          history={view.history}
          today={view.day}
          share={(day, href) => todayShare(day, todayGames(day, deckIds, now()), href)}
        />
      )}

      <Link
        href="/stamps"
        className="mt-6 block rounded-2xl border border-gold/40 p-4 transition hover:border-gold hover:bg-gold/5 sm:p-5"
      >
        <span className="block font-sign text-2xl font-bold text-gold">Stamps</span>
        <span className="mt-1 block text-chalk-dim">
          A full day, a full week and beating Atlas at each game are stamps to collect, with badges
          and continents cleared.
        </span>
      </Link>

      <p className="mt-8 text-sm text-chalk-dim">
        Each game deals once a day at midnight UTC, the same for everyone. What you&apos;ve played
        is kept in this browser. A Daily Five played later from its archive counts for its own day.
      </p>
    </main>
  );
}
