"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { DAY_LEDGER_KEY, parseDayLedger, withLedger } from "@/lib/game/dayLedger";
import {
  type AtlasMonth,
  atlasMonthWords,
  atlasMonths,
  bestAtlasMonth,
  bestAtlasMonthWords,
} from "@/lib/game/today";

function readMonths(): AtlasMonth[] {
  try {
    return atlasMonths(withLedger([], parseDayLedger(window.localStorage.getItem(DAY_LEDGER_KEY))));
  } catch {
    return []; // Blocked storage: nothing kept to show.
  }
}

/**
 * The months kept against Atlas, newest first, from the day ledger Today keeps (`keepDays`): a
 * month you took more days in than Atlas is marked in gold, and your best month (`bestAtlasMonth`)
 * is named above them. Nothing until a day can be called.
 */
export default function AtlasMonths() {
  const [months, setMonths] = useState<AtlasMonth[]>([]);
  useEffect(() => {
    // localStorage is only readable after hydration; the static page renders without it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMonths(readMonths());
  }, []);
  if (months.length === 0) return null;
  const best = bestAtlasMonth(months);
  return (
    <section aria-labelledby="atlas-months" className="mt-16 max-w-2xl" data-testid="atlas-months">
      <h2 id="atlas-months" className="font-sign text-3xl font-extrabold tracking-tight">
        Your months against Atlas
      </h2>
      <p className="mt-2 text-sm text-chalk-dim">
        Days taken on{" "}
        <Link href="/today" className="underline underline-offset-2 hover:text-chalk">
          Today
        </Link>
        &apos;s games, kept for a little over a year.
      </p>
      {best && (
        <p className="mt-4 break-words font-semibold text-gold" data-testid="atlas-best-month">
          {bestAtlasMonthWords(best)}
        </p>
      )}
      <ul className="mt-4 space-y-2">
        {months.map((m) => {
          const won = m.you > m.atlas;
          return (
            <li
              key={m.month}
              data-won={won ? "true" : undefined}
              className={`break-words rounded-md border px-3 py-2 ${
                won ? "border-gold/60 bg-gold/5 text-gold" : "border-chalk/30 text-chalk"
              }`}
            >
              {won && <span className="sr-only">Won: </span>}
              {atlasMonthWords(m)}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
