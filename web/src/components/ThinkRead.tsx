"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { formatDistance } from "@/lib/geo";
import {
  loadThinkRead,
  thinkAverages,
  thinkReadLine,
  thinkReadRows,
  thinkReadTotal,
  thinkReadVerdict,
  type ThinkRead as Read,
} from "@/lib/game/thinkRead";
import { useUnits } from "@/lib/useUnits";

const LINK = "rounded-full border border-chalk/30 px-3 py-1.5 transition hover:border-chalk";

/** One side's average as a bar, out of the longest average on the chart. */
function Bar({
  who,
  km,
  max,
  color,
  testId,
}: {
  who: string;
  km: number;
  max: number;
  color: string;
  testId: string;
}) {
  const units = useUnits();
  const width = max > 0 ? Math.max(2, Math.round((km / max) * 100)) : 0;
  return (
    <div data-testid={testId}>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-chalk-dim">{who}</span>
        <span className="tabular font-semibold">{formatDistance(km, units)}</span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-graticule/40" aria-hidden="true">
        <div className={`h-2 rounded-full ${color}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

/**
 * How you read Atlas on Your map: over every Think like Atlas photo played in this browser, how
 * far your pins landed from Atlas's beside how far Atlas's landed from the real places, overall
 * and by continent (`lib/game/thinkRead.ts`). Read after mount, so the static page never guesses
 * at it; nothing shows until a photo has been guessed.
 */
export default function ThinkRead() {
  const [read, setRead] = useState<Read | null>(null);
  const units = useUnits();

  useEffect(() => {
    // Storage only exists in the browser, so the counts are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRead(loadThinkRead());
  }, []);

  if (!read) return null;
  const total = thinkReadTotal(read);
  if (total.photos === 0) return null;
  const rows = thinkReadRows(read);
  const max = Math.max(
    ...rows.flatMap(({ tally }) => {
      const { you, miss } = thinkAverages(tally);
      return [you, miss];
    }),
  );

  return (
    <section className="mt-12" aria-labelledby="think-read-heading" data-testid="think-read">
      <h2 id="think-read-heading" className="font-sign text-3xl font-extrabold">
        How you read Atlas
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In Think like Atlas, every photo is one Atlas got wrong, and you pin where it guessed. A
        short bar for you means your pins land near Atlas&apos;s guesses; Atlas&apos;s bar is how
        far its guesses were from the real places, which is how near a pin on the right answer
        lands.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="think-read-line">
        {thinkReadLine(total, units)}
        <span className="block text-base font-normal">{thinkReadVerdict(total)}</span>
      </p>
      <ol
        className="mt-4 grid max-w-4xl gap-4 md:grid-cols-2 lg:grid-cols-3"
        aria-label="How near your pins landed to Atlas's, by continent"
      >
        {rows.map(({ continent, tally }) => {
          const { you, miss } = thinkAverages(tally);
          return (
            <li
              key={continent}
              className="rounded-2xl border border-graticule p-4"
              data-testid="think-read-continent"
              data-continent={continent}
              data-photos={tally.photos}
              data-nearer={tally.nearer}
            >
              <h3 className="font-sign text-xl font-extrabold">
                {continent}{" "}
                <span className="font-sans text-sm font-normal text-chalk-dim">
                  {`${tally.photos} photo${tally.photos === 1 ? "" : "s"}, ${tally.nearer} read nearer`}
                </span>
              </h3>
              <div className="mt-2 space-y-2">
                <Bar
                  who="Your pins from Atlas's"
                  km={you}
                  max={max}
                  color="bg-flare"
                  testId="think-read-you"
                />
                <Bar
                  who="Atlas's from the truth"
                  km={miss}
                  max={max}
                  color="bg-sonar"
                  testId="think-read-atlas"
                />
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link href="/think-like-atlas" className={LINK}>
          Play Think like Atlas
        </Link>
        <Link href="/think-like-atlas/daily" className={LINK}>
          Today&apos;s Think like Atlas
        </Link>
      </div>
    </section>
  );
}
