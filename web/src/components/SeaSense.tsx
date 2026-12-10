"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  canPractiseSea,
  loadSeaCalls,
  seaBandLine,
  seaLean,
  seaLeanLine,
  seaPractice,
  seaPracticeLine,
  seaSenseBands,
  seaSenseLine,
  seaSenseTotals,
  seaSenseVerdict,
  type SeaCallLog,
} from "@/lib/game/seaSense";
import { SEA_NAME, seaSpan, type SeaBand } from "@/lib/game/toTheSea";
import { useUnits } from "@/lib/useUnits";

const LINK =
  "rounded-full border border-chalk/30 px-4 py-2 font-semibold transition hover:border-chalk";

/** A share as a bar's width, so a band with no Atlas calls draws no Atlas bar. */
const width = (n: number, of: number) => `${of === 0 ? 0 : Math.round((n / of) * 100)}%`;

/**
 * Your sense of the sea on Your map: over every How far to the sea? call made in this browser, how
 * often you put each band right beside Atlas, and which way your misses lean
 * (`lib/game/seaSense.ts`). Read after mount, so the static page never guesses at it; nothing
 * shows until a call has been made.
 */
export default function SeaSense({ counts }: { counts: Record<SeaBand, number> }) {
  const [log, setLog] = useState<SeaCallLog[] | null>(null);
  const units = useUnits();

  useEffect(() => {
    // Storage only exists in the browser, so the calls are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLog(loadSeaCalls());
  }, []);

  if (!log || log.length === 0) return null;
  const totals = seaSenseTotals(log);
  const verdict = seaSenseVerdict(totals);
  const lean = seaLeanLine(seaLean(log));
  const practice = seaPractice(log);

  return (
    <section className="mt-12" aria-labelledby="sea-sense-heading" data-testid="sea-sense">
      <h2 id="sea-sense-heading" className="font-sign text-3xl font-extrabold">
        Your sense of the sea
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In How far to the sea?, you call how far a photo was taken from the coast. This is how often
        you put each band right, free games, challenges and today&apos;s, beside Atlas&apos;s own
        pins.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="sea-sense-line">
        {seaSenseLine(totals)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>

      <h3 id="sea-bands-heading" className="mt-6 font-sign text-xl font-extrabold">
        By how far the photo was from the sea
      </h3>
      <ul
        className="mt-2 grid max-w-4xl gap-3 sm:grid-cols-2 lg:grid-cols-4"
        aria-labelledby="sea-bands-heading"
      >
        {seaSenseBands(log).map(({ band, tally }) => (
          <li
            key={band}
            className="rounded-2xl border border-graticule px-4 py-3"
            data-testid="sea-sense-band"
            data-band={band}
            data-calls={tally.calls}
            data-right={tally.right}
          >
            <span className="font-semibold">{SEA_NAME[band]}</span>
            <span className="block text-xs text-chalk-dim">{seaSpan(band, units)}</span>
            <p className="mt-1 text-sm text-chalk-dim">{seaBandLine(tally)}</p>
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
        <p className="mt-4 max-w-2xl text-sm" data-testid="sea-sense-lean">
          {lean}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-start gap-3">
        {practice && canPractiseSea(counts, practice) && (
          <span className="flex max-w-md flex-col gap-1">
            <Link
              href="/to-the-sea/practice"
              className="self-start rounded-full bg-gold px-4 py-2 font-semibold text-ocean-deep transition hover:brightness-110"
              aria-describedby="sea-practice-line"
            >
              Practise the band you miss
            </Link>
            <span id="sea-practice-line" className="text-sm text-chalk-dim">
              {seaPracticeLine(practice)}
            </span>
          </span>
        )}
        <Link href="/to-the-sea" className={LINK}>
          Play How far to the sea?
        </Link>
      </div>
    </section>
  );
}
