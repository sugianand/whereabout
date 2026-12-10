"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { LAT_NAME, latSpan, type LatBand } from "@/lib/game/equator";
import {
  canPractiseLat,
  latBandLine,
  latLean,
  latLeanLine,
  latPractice,
  latPracticeLine,
  latSenseBands,
  latSenseLine,
  latSenseTotals,
  latSenseVerdict,
  loadLatCalls,
  type LatCallLog,
} from "@/lib/game/latSense";

const LINK =
  "rounded-full border border-chalk/30 px-4 py-2 font-semibold transition hover:border-chalk";

/** A share as a bar's width, so a band with no Atlas calls draws no Atlas bar. */
const width = (n: number, of: number) => `${of === 0 ? 0 : Math.round((n / of) * 100)}%`;

/**
 * Your sense of latitude on Your map: over every How far from the equator? call made in this
 * browser, how often you put each band right beside Atlas, and which way your misses lean
 * (`lib/game/latSense.ts`). Read after mount, so the static page never guesses at it; nothing
 * shows until a call has been made.
 */
export default function LatSense({ counts }: { counts: Record<LatBand, number> }) {
  const [log, setLog] = useState<LatCallLog[] | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the calls are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLog(loadLatCalls());
  }, []);

  if (!log || log.length === 0) return null;
  const totals = latSenseTotals(log);
  const verdict = latSenseVerdict(totals);
  const lean = latLeanLine(latLean(log));
  const practice = latPractice(log);

  return (
    <section className="mt-12" aria-labelledby="lat-sense-heading" data-testid="lat-sense">
      <h2 id="lat-sense-heading" className="font-sign text-3xl font-extrabold">
        Your sense of latitude
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In How far from the equator?, you call how far north or south of the equator a photo was
        taken. This is how often you put each band right, free games, challenges and today&apos;s,
        beside Atlas&apos;s own pins.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="lat-sense-line">
        {latSenseLine(totals)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>

      <h3 id="lat-bands-heading" className="mt-6 font-sign text-xl font-extrabold">
        By the photo&apos;s band of latitude
      </h3>
      <ul
        className="mt-2 grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-labelledby="lat-bands-heading"
      >
        {latSenseBands(log).map(({ band, tally }) => (
          <li
            key={band}
            className="rounded-2xl border border-graticule px-4 py-3"
            data-testid="lat-sense-band"
            data-band={band}
            data-calls={tally.calls}
            data-right={tally.right}
          >
            <span className="font-semibold">{LAT_NAME[band]}</span>
            <span className="block text-xs text-chalk-dim">{latSpan(band)}</span>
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
        <p className="mt-4 max-w-2xl text-sm" data-testid="lat-sense-lean">
          {lean}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-start gap-3">
        {practice && canPractiseLat(counts, practice) && (
          <span className="flex max-w-md flex-col gap-1">
            <Link
              href="/equator/practice"
              className="self-start rounded-full bg-gold px-4 py-2 font-semibold text-ocean-deep transition hover:brightness-110"
              aria-describedby="lat-practice-line"
            >
              Practise the band you miss
            </Link>
            <span id="lat-practice-line" className="text-sm text-chalk-dim">
              {latPracticeLine(practice)}
            </span>
          </span>
        )}
        <Link href="/equator" className={LINK}>
          Play How far from the equator?
        </Link>
      </div>
    </section>
  );
}
