"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { compassDay, compassNext } from "@/lib/game/compassDay";
import type { CompassGame } from "@/lib/game/compassSense";
import { runToday } from "@/lib/game/dailyRuns";
import { todayGames, type TodayGame } from "@/lib/game/today";

/**
 * From a compass daily that has ended, the way straight on to the next of the day's three still to
 * finish (`compassNext`), so the set plays through without going back to Today between runs.
 * Nothing shows once the other two have ended, or when midnight UTC has passed since this run was
 * dealt: the next game would open on a new day, not on this set.
 */
export default function CompassNext({
  after,
  day,
  now,
}: {
  after: CompassGame;
  /** The day the ended run was dealt for. */
  day: string;
  now?: () => Date;
}) {
  const [next, setNext] = useState<TodayGame | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, and the run that just ended is already kept there.
    const set = day === runToday(now?.()) ? compassDay(todayGames(day, [])) : [];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNext(compassNext(set, after));
  }, [after, day, now]);

  if (!next) return null;
  return (
    <Link
      href={next.href}
      data-testid="compass-next"
      className="rounded-full border border-gold px-5 py-3 font-semibold text-gold transition hover:bg-gold/10"
    >
      {`${next.status === "going" ? "Carry on" : "Next"}: ${next.name}`}
    </Link>
  );
}
