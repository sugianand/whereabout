"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { runToday } from "@/lib/game/dailyRuns";
import { gamesDone, todayGames } from "@/lib/game/today";
import { pickForMe } from "@/lib/game/todayFilter";

/**
 * The way to Today, on the results screen and in the Games menu, saying how many of the day's
 * games are finished. No photo ids here: a Daily Five in progress counts as not finished either
 * way, so the count needs none. Read after mount, so the static page never guesses at it.
 *
 * In the Games menu (`compact`, away from Today) it also offers Today's "Pick one for me": a game
 * still to play today, one tap from any screen (`pickForMe`).
 */
export default function TodayLink({
  compact = false,
  current = false,
  random = Math.random,
}: {
  compact?: boolean;
  /** On Today itself: the card says so and isn't a link. */
  current?: boolean;
  /** Draws the pick's roll. */
  random?: () => number;
}) {
  const [day, setDay] = useState<{ done: number; total: number; pick: string | null } | null>(null);

  useEffect(() => {
    // Storage and the day only exist in the browser, so both are read once the page is mounted:
    // a game that joins Today on a later day isn't counted before then.
    const games = todayGames(runToday(), []);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDay({
      done: gamesDone(games),
      total: games.length,
      pick: pickForMe(games, random())?.href ?? null,
    });
  }, [random]);

  // Every game finished: the card turns gold, as Today's own bar does.
  const full = day !== null && day.total > 0 && day.done === day.total;
  const line =
    day === null
      ? "Every daily game"
      : full
        ? `All ${day.total} played, a full day`
        : day.done === 0
          ? `${day.total} daily games`
          : `${day.done} of ${day.total} played`;
  const box = compact ? "mt-4 rounded-xl px-4 py-3" : "mt-4 rounded-2xl p-5";
  const title = `block font-sign font-bold ${compact ? "text-xl" : "text-2xl"}`;
  const body = (
    <>
      <span className={`${title} ${current ? "text-chalk" : "text-gold"}`}>
        Today
        {current && (
          <span className="ml-2 align-middle font-sans text-xs font-semibold text-chalk-dim">
            You&apos;re here
          </span>
        )}
      </span>
      <span className={`mt-1 block text-chalk-dim ${compact ? "text-sm" : ""}`}>
        {line}: everyone gets the same deal, and one line shares your whole day.
      </span>
    </>
  );

  if (current) {
    return (
      <div
        aria-current="page"
        data-full={full}
        className={`${box} block border ${full ? "border-gold bg-gold/10" : "border-chalk/30 bg-chalk/5"}`}
      >
        {body}
      </div>
    );
  }
  const card = (
    <Link
      href="/today"
      data-full={full}
      className={`${box} block border transition hover:border-gold ${full ? "border-gold bg-gold/10" : "border-gold/40 hover:bg-gold/5"}`}
    >
      {body}
    </Link>
  );
  if (!compact || !day?.pick) return card;
  return (
    <>
      {card}
      <Link
        href={day.pick}
        data-testid="menu-today-pick"
        className="mt-2 inline-flex min-h-11 items-center rounded-full border border-gold/60 px-4 text-sm font-semibold text-gold transition hover:border-gold hover:bg-gold/5"
      >
        Pick one for me
      </Link>
    </>
  );
}
