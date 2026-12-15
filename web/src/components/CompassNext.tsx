"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  compassDay,
  compassDayWords,
  compassDone,
  compassNext,
  compassRun,
  compassRunWords,
} from "@/lib/game/compassDay";
import type { CompassGame } from "@/lib/game/compassSense";
import { runToday } from "@/lib/game/dailyRuns";
import { dayTallies, todayGames, type TodayGame } from "@/lib/game/today";

const PILL =
  "rounded-full border border-gold px-5 py-3 font-semibold text-gold transition hover:bg-gold/10";

/**
 * From a compass daily that has ended, the way straight on to the next of the day's three still to
 * finish (`compassNext`), so the set plays through without going back to Today between runs.
 * Once all three have ended it says who took the set instead, with the run of days in a row all
 * three were finished once today makes it two or more (`compassRun`, as Today's card counts it),
 * and leads to Today, where the three share as one. Nothing shows when midnight UTC has passed since this run was dealt: the next game
 * and Today would both open on a new day, not on this set.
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
  const [set, setSet] = useState<readonly TodayGame[]>([]);
  const [runWords, setRunWords] = useState<string | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, and the run that just ended is already kept there.
    const games = day === runToday(now?.()) ? compassDay(todayGames(day, [])) : [];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSet(games);
    // The days before are only worth reading once today's set has ended and can extend them.
    setRunWords(
      compassDone(games) ? compassRunWords(compassRun(dayTallies(day, [], now?.()))) : null,
    );
  }, [day, now]);

  if (compassDone(set)) {
    const words = compassDayWords(set);
    return (
      <>
        <Link href="/today" data-testid="compass-set" className={PILL}>
          See the compass on Today
        </Link>
        {/* First in the row and the full width of it, so the result reads above the buttons. */}
        <div className="order-first w-full font-semibold">
          <p data-testid="compass-set-line">
            {`All three compass games played.${words ? ` ${words}.` : ""}`}
          </p>
          {runWords && (
            <p className="mt-1 text-gold" data-testid="compass-set-run">
              {runWords}
            </p>
          )}
        </div>
      </>
    );
  }
  const next = compassNext(set, after);
  if (!next) return null;
  return (
    <Link href={next.href} data-testid="compass-next" className={PILL}>
      {`${next.status === "going" ? "Carry on" : "Next"}: ${next.name}`}
    </Link>
  );
}
