"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  loadPbpCalls,
  pbpCallsLine,
  pbpCallsRows,
  pbpCallsTotal,
  pbpCallsVerdict,
  percent,
  sideAveragePhotos,
  sideCalls,
  sideRight,
  type PbpCalls as Calls,
  type PbpSide,
} from "@/lib/game/pbpCalls";
import { PBP_PHOTOS } from "@/lib/game/photoByPhoto";

const LINK = "rounded-full border border-chalk/30 px-3 py-1.5 transition hover:border-chalk";

/** "3 of 4 right" with its rate, or a dash for no names at that count. */
function cell(side: PbpSide, k: number): string {
  const calls = side.calls[k]!;
  if (calls === 0) return "–";
  return `${side.right[k]} of ${calls} right (${percent(side.right[k]!, calls)}%)`;
}

/** One side's names on a continent: how many, the photos they took and how often right. */
function sideWords(side: PbpSide): string {
  const n = sideCalls(side);
  if (n === 0) return "none played";
  const avg = Math.round(sideAveragePhotos(side) * 10) / 10;
  return `${n} named after ${avg} photo${avg === 1 ? "" : "s"}, ${percent(sideRight(side), n)}% right`;
}

/**
 * How early you call it on Your map: over every Photo by photo country named in this browser,
 * how many photos you took and how often you were right at each count, beside Atlas's pooled
 * calls, overall and by continent (`lib/game/pbpCalls.ts`). Read after mount, so the static page
 * never guesses at it; nothing shows until a country has been named.
 */
export default function PbpCalls() {
  const [calls, setCalls] = useState<Calls | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the counts are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCalls(loadPbpCalls());
  }, []);

  if (!calls) return null;
  const total = pbpCallsTotal(calls);
  if (sideCalls(total.you) === 0) return null;
  const rows = pbpCallsRows(calls);
  const verdict = pbpCallsVerdict(total);

  return (
    <section className="mt-12" aria-labelledby="pbp-calls-heading" data-testid="pbp-calls">
      <h2 id="pbp-calls-heading" className="font-sign text-3xl font-extrabold">
        How early you call it
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In Photo by photo, a country&apos;s photos come one at a time and an early name scores more.
        Here is how many photos you took before naming each country and how often you were right,
        beside Atlas, which names one once its reads of the photos so far, pooled, make it sure
        enough.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="pbp-calls-line">
        {pbpCallsLine(total)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>
      <div className="mt-4 max-w-2xl overflow-x-auto">
        <table className="w-full text-left text-sm" data-testid="pbp-calls-table">
          <caption className="sr-only">How often each side was right, by photos out</caption>
          <thead>
            <tr className="text-chalk-dim">
              <th scope="col" className="py-1 pr-3 font-normal">
                Named after
              </th>
              <th scope="col" className="py-1 pr-3 font-normal">
                You
              </th>
              <th scope="col" className="py-1 font-normal">
                Atlas
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: PBP_PHOTOS }, (_, k) => (
              <tr key={k} className="border-t border-graticule/60" data-testid="pbp-calls-row">
                <th scope="row" className="py-1.5 pr-3 font-semibold">
                  {`${k + 1} photo${k === 0 ? "" : "s"}`}
                </th>
                <td className="tabular py-1.5 pr-3">{cell(total.you, k)}</td>
                <td className="tabular py-1.5 text-gold">{cell(total.atlas, k)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ol
        className="mt-4 grid max-w-4xl gap-4 md:grid-cols-2 lg:grid-cols-3"
        aria-label="How early you call it, by continent"
      >
        {rows.map(({ continent, tally }) => (
          <li
            key={continent}
            className="rounded-2xl border border-graticule p-4"
            data-testid="pbp-calls-continent"
            data-continent={continent}
            data-countries={sideCalls(tally.you)}
          >
            <h3 className="font-sign text-xl font-extrabold">{continent}</h3>
            <p className="mt-1 text-sm">
              <span className="text-chalk-dim">You: </span>
              {sideWords(tally.you)}
            </p>
            <p className="text-sm">
              <span className="text-chalk-dim">Atlas: </span>
              <span className="text-gold">{sideWords(tally.atlas)}</span>
            </p>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link href="/photo-by-photo" className={LINK}>
          Play Photo by photo
        </Link>
        <Link href="/photo-by-photo/daily" className={LINK}>
          Today&apos;s Photo by photo
        </Link>
      </div>
    </section>
  );
}
