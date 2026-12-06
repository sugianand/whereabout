"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { countryName } from "@/lib/countries";
import {
  findCountryTallies,
  findLogLine,
  findLogTotals,
  findMixUpLine,
  findMixUpNames,
  findMixUps,
  findTallyLine,
  findVerdict,
  loadFindRounds,
  type FindMixUp,
  type FindRoundLog,
} from "@/lib/game/findMixUps";

const LINK =
  "rounded-full border border-chalk/30 px-4 py-2 font-semibold transition hover:border-chalk";

/** How many countries show before *Show every country*. */
const FIRST_COUNTRIES = 8;

function MixUpList({
  mixUps,
  who,
  label,
}: {
  mixUps: FindMixUp[];
  who: "you" | "atlas";
  label: string;
}) {
  return (
    <ol className="mt-2 grid gap-3" aria-label={label}>
      {mixUps.map((m) => (
        <li
          key={`${m.named}|${m.tapped}`}
          className="rounded-2xl border border-graticule px-4 py-3"
          data-testid={`find-mix-up-${who}`}
          data-named={m.named}
          data-tapped={m.tapped}
          data-rounds={m.rounds}
          data-you={m.you}
          data-atlas={m.atlas}
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="min-w-0 font-semibold">{findMixUpNames(m)}</span>
            <span className="font-sign text-2xl font-extrabold">
              {who === "you" ? `${m.you} of ${m.rounds}` : `${m.atlas} of ${m.atlasPlayed}`}
            </span>
          </div>
          <p className="mt-1 text-sm text-chalk-dim">{findMixUpLine(m, who)}</p>
        </li>
      ))}
    </ol>
  );
}

/**
 * Who you mistake for whom on Your map: over every Find the country round played in this browser,
 * the countries you tapped instead of the one named and the ones Atlas did, most often first, and
 * how often each named country was found (`lib/game/findMixUps.ts`). Read after mount, so the
 * static page never guesses at it; nothing shows until a round has been tapped.
 */
export default function FindMixUps() {
  const [log, setLog] = useState<FindRoundLog[] | null>(null);
  const [allCountries, setAllCountries] = useState(false);

  useEffect(() => {
    // Storage only exists in the browser, so the rounds are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLog(loadFindRounds());
  }, []);

  if (!log || log.length === 0) return null;
  const totals = findLogTotals(log);
  const verdict = findVerdict(totals);
  const yours = findMixUps(log, "you");
  const atlases = findMixUps(log, "atlas");
  const tallies = findCountryTallies(log);
  const shownTallies = allCountries ? tallies : tallies.slice(0, FIRST_COUNTRIES);

  return (
    <section className="mt-12" aria-labelledby="find-mix-ups-heading" data-testid="find-mix-ups">
      <h2 id="find-mix-ups-heading" className="font-sign text-3xl font-extrabold">
        Who you mistake for whom
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In Find the country, one country is named and the other three photos come from its
        neighbours. These are the countries you tapped instead, free games, challenges and
        today&apos;s, beside the ones Atlas did, and how often each country was found.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="find-mix-ups-line">
        {findLogLine(totals)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>

      <div className="mt-6 grid max-w-4xl gap-6 md:grid-cols-2">
        <div>
          <h3 className="font-sign text-xl font-extrabold">Your mistakes</h3>
          {yours.length > 0 ? (
            <MixUpList mixUps={yours} who="you" label="Your mistakes" />
          ) : (
            <p className="mt-2 text-sm text-chalk-dim" data-testid="find-mix-ups-none-you">
              Not one wrong tap yet.
            </p>
          )}
        </div>
        <div>
          <h3 className="font-sign text-xl font-extrabold">Atlas&apos;s mistakes</h3>
          {atlases.length > 0 ? (
            <MixUpList mixUps={atlases} who="atlas" label="Atlas's mistakes" />
          ) : (
            <p className="mt-2 text-sm text-chalk-dim" data-testid="find-mix-ups-none-atlas">
              {totals.atlasPlayed === 0
                ? "Atlas hasn't played a round of yours yet."
                : "Atlas hasn't tapped a wrong photo yet."}
            </p>
          )}
        </div>
      </div>

      <h3 id="find-countries-heading" className="mt-8 font-sign text-xl font-extrabold">
        How often each country was found
      </h3>
      <p className="text-sm text-chalk-dim">Hardest for you first.</p>
      <ul
        className="mt-2 grid max-w-4xl gap-2 sm:grid-cols-2"
        aria-labelledby="find-countries-heading"
      >
        {shownTallies.map(({ country, tally }) => (
          <li
            key={country}
            className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl border border-graticule px-3 py-2"
            data-testid="find-country-tally"
            data-country={country}
            data-rounds={tally.rounds}
            data-found={tally.found}
          >
            <span className="min-w-0 font-semibold">{countryName(country)}</span>
            <span className="text-sm text-chalk-dim">{findTallyLine(tally)}</span>
          </li>
        ))}
      </ul>
      {tallies.length > FIRST_COUNTRIES && (
        <button
          type="button"
          className="mt-3 text-sm font-semibold underline underline-offset-4"
          aria-expanded={allCountries}
          onClick={() => setAllCountries((v) => !v)}
        >
          {allCountries ? "Show fewer countries" : `Show all ${tallies.length} countries`}
        </button>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href="/find-country" className={LINK}>
          Play Find the country
        </Link>
      </div>
    </section>
  );
}
