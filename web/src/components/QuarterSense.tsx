"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { CORNER_NAME } from "@/lib/game/fourCorners";
import { latBandLine, latSenseLine, latSenseTotals } from "@/lib/game/latSense";
import {
  loadQuarterCalls,
  quarterMisses,
  quarterMissesLine,
  quarterPracticeCorner,
  quarterSenseQuarters,
  quarterSenseVerdict,
  quarterWords,
  type QuarterCallLog,
} from "@/lib/game/quarterSense";

const LINK =
  "rounded-full border border-chalk/30 px-4 py-2 font-semibold transition hover:border-chalk";

/** A share as a bar's width, so a quarter with no Atlas calls draws no Atlas bar. */
const width = (n: number, of: number) => `${of === 0 ? 0 : Math.round((n / of) * 100)}%`;

const QUARTER_NOTE = {
  nw: "north of the equator, west of Greenwich",
  ne: "north of the equator, east of Greenwich",
  sw: "south of the equator, west of Greenwich",
  se: "south of the equator, east of Greenwich",
} as const;

/**
 * Your sense of the quarters on Your map: over every Four corners call made in this browser, how
 * often you put each quarter of the globe right beside Atlas, and which line your misses cross
 * most (`lib/game/quarterSense.ts`). Read after mount, so the static page never guesses at it;
 * nothing shows until a call has been made.
 */
export default function QuarterSense() {
  const [log, setLog] = useState<QuarterCallLog[] | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the calls are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLog(loadQuarterCalls());
  }, []);

  if (!log || log.length === 0) return null;
  const totals = latSenseTotals(log);
  const verdict = quarterSenseVerdict(totals);
  const misses = quarterMissesLine(quarterMisses(log));
  const practice = quarterPracticeCorner(log);

  return (
    <section className="mt-12" aria-labelledby="quarter-sense-heading" data-testid="quarter-sense">
      <h2 id="quarter-sense-heading" className="font-sign text-3xl font-extrabold">
        Your sense of the quarters
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In Four corners, you call which quarter of the globe a photo was taken in. This is how often
        you put each quarter right, free runs, near the cross and today&apos;s, beside Atlas&apos;s
        own pins.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="quarter-sense-line">
        {latSenseLine(totals)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>

      <h3 id="quarter-sense-quarters-heading" className="mt-6 font-sign text-xl font-extrabold">
        By the photo&apos;s quarter
      </h3>
      <ul
        className="mt-2 grid max-w-2xl gap-3 sm:grid-cols-2"
        aria-labelledby="quarter-sense-quarters-heading"
      >
        {quarterSenseQuarters(log).map(({ corner, tally }) => (
          <li
            key={corner}
            className="rounded-2xl border border-graticule px-4 py-3"
            data-testid="quarter-sense-quarter"
            data-corner={corner}
            data-calls={tally.calls}
            data-right={tally.right}
          >
            <span className="font-semibold">{CORNER_NAME[corner]}</span>
            <span className="block text-xs text-chalk-dim">{QUARTER_NOTE[corner]}</span>
            <p className="mt-1 text-sm text-chalk-dim">{latBandLine(tally)}</p>
            {/* The bars only echo the line above, so screen readers skip them. */}
            <div
              className="mt-2 grid grid-cols-[3.5rem_1fr] items-center gap-x-2 gap-y-1 text-xs text-chalk-dim"
              aria-hidden="true"
            >
              <span>You</span>
              <div className="h-2 rounded-full bg-graticule">
                <div
                  className="h-2 rounded-full bg-sonar"
                  style={{ width: width(tally.right, tally.calls) }}
                />
              </div>
              <span>Atlas</span>
              <div className="h-2 rounded-full bg-graticule">
                <div
                  className="h-2 rounded-full bg-chalk-dim"
                  style={{ width: width(tally.atlasRight, tally.atlasPlayed) }}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
      {misses && (
        <p className="mt-4 max-w-2xl text-sm" data-testid="quarter-sense-misses">
          {misses}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-start gap-3">
        {practice && (
          <span className="flex max-w-md flex-col gap-1">
            <Link
              href="/four-corners/practice"
              className="self-start rounded-full bg-gold px-4 py-2 font-semibold text-ocean-deep transition hover:brightness-110"
              aria-describedby="quarter-practice-line"
            >
              Practise the quarter you miss
            </Link>
            <span id="quarter-practice-line" className="text-sm text-chalk-dim">
              {`A run of mostly ${quarterWords(practice)}: the quarter you miss most.`}
            </span>
          </span>
        )}
        <Link href="/four-corners" className={LINK}>
          Play Four corners
        </Link>
      </div>
    </section>
  );
}
