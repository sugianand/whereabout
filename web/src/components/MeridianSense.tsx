"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { MERIDIAN_SIDE_NAME } from "@/lib/game/eastWest";
import { latBandLine, latSenseLine, latSenseTotals } from "@/lib/game/latSense";
import {
  loadMeridianCalls,
  meridianLean,
  meridianLeanLine,
  meridianPracticeSide,
  meridianSenseSides,
  meridianSideWords,
  meridianSenseVerdict,
  type MeridianCallLog,
} from "@/lib/game/meridianSense";

const LINK =
  "rounded-full border border-chalk/30 px-4 py-2 font-semibold transition hover:border-chalk";

/** A share as a bar's width, so a side with no Atlas calls draws no Atlas bar. */
const width = (n: number, of: number) => `${of === 0 ? 0 : Math.round((n / of) * 100)}%`;

const SIDE_NOTE = { west: "west of Greenwich", east: "east of Greenwich" } as const;

/**
 * Your sense of the meridian on Your map: over every East or west? call made in this browser, how
 * often you put each side of Greenwich right beside Atlas, and which way your misses lean
 * (`lib/game/meridianSense.ts`). Read after mount, so the static page never guesses at it; nothing
 * shows until a call has been made.
 */
export default function MeridianSense() {
  const [log, setLog] = useState<MeridianCallLog[] | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the calls are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLog(loadMeridianCalls());
  }, []);

  if (!log || log.length === 0) return null;
  const totals = latSenseTotals(log);
  const verdict = meridianSenseVerdict(totals);
  const lean = meridianLeanLine(meridianLean(log));
  const practice = meridianPracticeSide(log);

  return (
    <section
      className="mt-12"
      aria-labelledby="meridian-sense-heading"
      data-testid="meridian-sense"
    >
      <h2 id="meridian-sense-heading" className="font-sign text-3xl font-extrabold">
        Your sense of the meridian
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In East or west?, you call which side of Greenwich a photo was taken on. This is how often
        you put each side right, free runs and today&apos;s, beside Atlas&apos;s own pins.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="meridian-sense-line">
        {latSenseLine(totals)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>

      <h3 id="meridian-sides-heading" className="mt-6 font-sign text-xl font-extrabold">
        By the photo&apos;s side of Greenwich
      </h3>
      <ul
        className="mt-2 grid max-w-2xl gap-3 sm:grid-cols-2"
        aria-labelledby="meridian-sides-heading"
      >
        {meridianSenseSides(log).map(({ side, tally }) => (
          <li
            key={side}
            className="rounded-2xl border border-graticule px-4 py-3"
            data-testid="meridian-sense-side"
            data-side={side}
            data-calls={tally.calls}
            data-right={tally.right}
          >
            <span className="font-semibold">{MERIDIAN_SIDE_NAME[side]}</span>
            <span className="block text-xs text-chalk-dim">{SIDE_NOTE[side]}</span>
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
      {lean && (
        <p className="mt-4 max-w-2xl text-sm" data-testid="meridian-sense-lean">
          {lean}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-start gap-3">
        {practice && (
          <span className="flex max-w-md flex-col gap-1">
            <Link
              href="/east-or-west/practice"
              className="self-start rounded-full bg-gold px-4 py-2 font-semibold text-ocean-deep transition hover:brightness-110"
              aria-describedby="meridian-practice-line"
            >
              Practise the side you miss
            </Link>
            <span id="meridian-practice-line" className="text-sm text-chalk-dim">
              {`A run of mostly ${meridianSideWords(practice)}: the side you miss most.`}
            </span>
          </span>
        )}
        <Link href="/east-or-west" className={LINK}>
          Play East or west?
        </Link>
      </div>
    </section>
  );
}
