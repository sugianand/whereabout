"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { HEMI_NAME } from "@/lib/game/hemisphere";
import {
  hemiLean,
  hemiLeanLine,
  hemiPracticeSide,
  hemiSideWords,
  hemiSenseSides,
  hemiSenseVerdict,
  loadHemiCalls,
  type HemiCallLog,
} from "@/lib/game/hemiSense";
import { latBandLine, latSenseLine, latSenseTotals } from "@/lib/game/latSense";

const LINK =
  "rounded-full border border-chalk/30 px-4 py-2 font-semibold transition hover:border-chalk";

/** A share as a bar's width, so a side with no Atlas calls draws no Atlas bar. */
const width = (n: number, of: number) => `${of === 0 ? 0 : Math.round((n / of) * 100)}%`;

const SIDE_NOTE = { north: "north of the equator", south: "south of the equator" } as const;

/**
 * Your sense of the hemispheres on Your map: over every North or south? call made in this
 * browser, how often you put each side of the equator right beside Atlas, and which way your
 * misses lean (`lib/game/hemiSense.ts`). Read after mount, so the static page never guesses at
 * it; nothing shows until a call has been made.
 */
export default function HemiSense() {
  const [log, setLog] = useState<HemiCallLog[] | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the calls are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLog(loadHemiCalls());
  }, []);

  if (!log || log.length === 0) return null;
  const totals = latSenseTotals(log);
  const verdict = hemiSenseVerdict(totals);
  const lean = hemiLeanLine(hemiLean(log));
  const practice = hemiPracticeSide(log);

  return (
    <section className="mt-12" aria-labelledby="hemi-sense-heading" data-testid="hemi-sense">
      <h2 id="hemi-sense-heading" className="font-sign text-3xl font-extrabold">
        Your sense of the hemispheres
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In North or south?, you call which side of the equator a photo was taken on. This is how
        often you put each side right, free runs and today&apos;s, beside Atlas&apos;s own pins.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="hemi-sense-line">
        {latSenseLine(totals)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>

      <h3 id="hemi-sides-heading" className="mt-6 font-sign text-xl font-extrabold">
        By the photo&apos;s side of the equator
      </h3>
      <ul className="mt-2 grid max-w-2xl gap-3 sm:grid-cols-2" aria-labelledby="hemi-sides-heading">
        {hemiSenseSides(log).map(({ side, tally }) => (
          <li
            key={side}
            className="rounded-2xl border border-graticule px-4 py-3"
            data-testid="hemi-sense-side"
            data-side={side}
            data-calls={tally.calls}
            data-right={tally.right}
          >
            <span className="font-semibold">{HEMI_NAME[side]}</span>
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
        <p className="mt-4 max-w-2xl text-sm" data-testid="hemi-sense-lean">
          {lean}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-start gap-3">
        {practice && (
          <span className="flex max-w-md flex-col gap-1">
            <Link
              href="/north-or-south/practice"
              className="self-start rounded-full bg-gold px-4 py-2 font-semibold text-ocean-deep transition hover:brightness-110"
              aria-describedby="hemi-practice-line"
            >
              Practise the side you miss
            </Link>
            <span id="hemi-practice-line" className="text-sm text-chalk-dim">
              {`A run of mostly ${hemiSideWords(practice)}: the side you miss most.`}
            </span>
          </span>
        )}
        <Link href="/north-or-south" className={LINK}>
          Play North or south?
        </Link>
      </div>
    </section>
  );
}
