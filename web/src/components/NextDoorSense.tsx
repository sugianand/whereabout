"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  awayDecoyLine,
  awayDecoys,
  bandLabel,
  bandTallyLine,
  loadNextDoorRounds,
  nextDoorBands,
  nextDoorSenseLine,
  nextDoorTotals,
  nextDoorVerdict,
  type NextDoorRoundLog,
} from "@/lib/game/nextDoorSense";
import { useUnits } from "@/lib/useUnits";

const LINK =
  "rounded-full border border-chalk/30 px-4 py-2 font-semibold transition hover:border-chalk";

/** A share as a bar's width, so a band with no Atlas rounds draws no Atlas bar. */
const width = (n: number, of: number) => `${of === 0 ? 0 : Math.round((n / of) * 100)}%`;

/**
 * Your sense of distance on Your map: over every Next door round played in this browser, how often
 * you found the neighbour by how far away it was, beside Atlas, and how often a photo from another
 * continent drew a tap (`lib/game/nextDoorSense.ts`). Read after mount, so the static page never
 * guesses at it; nothing shows until a round has been tapped.
 */
export default function NextDoorSense() {
  const [log, setLog] = useState<NextDoorRoundLog[] | null>(null);
  const units = useUnits();

  useEffect(() => {
    // Storage only exists in the browser, so the rounds are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLog(loadNextDoorRounds());
  }, []);

  if (!log || log.length === 0) return null;
  const totals = nextDoorTotals(log);
  const verdict = nextDoorVerdict(totals);
  const bands = nextDoorBands(log);
  const decoys = awayDecoyLine(awayDecoys(log));

  return (
    <section
      className="mt-12"
      aria-labelledby="next-door-sense-heading"
      data-testid="next-door-sense"
    >
      <h2 id="next-door-sense-heading" className="font-sign text-3xl font-extrabold">
        Your sense of distance
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In Next door, one of three photos was taken near the first and the other two further off.
        This is how often you found the near one, free games, challenges and today&apos;s, by how
        far away it was, beside Atlas.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="next-door-sense-line">
        {nextDoorSenseLine(totals)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>

      <h3 id="next-door-bands-heading" className="mt-6 font-sign text-xl font-extrabold">
        By how far the neighbour was
      </h3>
      <ul
        className="mt-2 grid max-w-4xl gap-3 md:grid-cols-3"
        aria-labelledby="next-door-bands-heading"
      >
        {bands.map(({ band, tally }) => (
          <li
            key={band}
            className="rounded-2xl border border-graticule px-4 py-3"
            data-testid="next-door-band"
            data-band={band}
            data-rounds={tally.rounds}
            data-found={tally.found}
            data-atlas-played={tally.atlasPlayed}
            data-atlas-found={tally.atlasFound}
          >
            <span className="font-semibold">{bandLabel(band, units)}</span>
            <p className="mt-1 text-sm text-chalk-dim">{bandTallyLine(tally)}</p>
            {/* The bars only echo the line above, so screen readers skip them. */}
            <div
              className="mt-2 grid grid-cols-[3.5rem_1fr] items-center gap-x-2 gap-y-1 text-xs text-chalk-dim"
              aria-hidden="true"
            >
              <span>You</span>
              <div className="h-2 rounded-full bg-graticule">
                <div
                  className="h-2 rounded-full bg-sonar"
                  style={{ width: width(tally.found, tally.rounds) }}
                />
              </div>
              <span>Atlas</span>
              <div className="h-2 rounded-full bg-graticule">
                <div
                  className="h-2 rounded-full bg-chalk-dim"
                  style={{ width: width(tally.atlasFound, tally.atlasPlayed) }}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
      {decoys && (
        <p className="mt-4 max-w-2xl text-sm" data-testid="next-door-sense-decoys">
          {decoys}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href="/next-door" className={LINK}>
          Play Next door
        </Link>
      </div>
    </section>
  );
}
