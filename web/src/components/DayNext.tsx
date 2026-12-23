"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { runToday } from "@/lib/game/dailyRuns";
import { todayGames, type TodayGame } from "@/lib/game/today";
import { pickForMe } from "@/lib/game/todayFilter";

/**
 * From a daily game's result screen, the way on to another of the day's games still to play: the
 * same pick as Today's "Pick one for me" (`pickForMe`), so the day plays through without a stop
 * at Today's long list between games. The game just ended is already kept as finished, so it is
 * never the pick. Nothing shows once every game is finished, or when midnight UTC has passed
 * since this run was dealt and the pick would be from a new day.
 */
export default function DayNext({
  day,
  now,
  random = Math.random,
}: {
  /** The day the ended run was dealt for. */
  day: string;
  now?: () => Date;
  /** Draws the pick's roll, once per visit. */
  random?: () => number;
}) {
  const [next, setNext] = useState<TodayGame | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, and the run that just ended is already kept there.
    const games = day === runToday(now?.()) ? todayGames(day, []) : [];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNext(pickForMe(games, random()));
  }, [day, now, random]);

  if (!next) return null;
  return (
    <Link
      href={next.href}
      data-testid="day-next"
      className="rounded-full border border-gold px-5 py-3 font-semibold text-gold transition hover:bg-gold/10"
    >
      {`${next.status === "going" ? "Carry on" : "Next"}: ${next.name}`}
    </Link>
  );
}
