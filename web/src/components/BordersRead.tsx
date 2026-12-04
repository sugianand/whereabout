"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  bordersContinents,
  bordersGroupLine,
  bordersLead,
  bordersLine,
  bordersSlipLine,
  bordersTotal,
  bordersVerdict,
  loadBorders,
  type BorderRead,
  type BorderTally,
} from "@/lib/game/sameBorders";

const LINK = "rounded-full border border-chalk/30 px-3 py-1.5 transition hover:border-chalk";

/** One group's card: its name, how many pairs, and how you and Atlas called them. */
function Group({
  title,
  note,
  slip,
  tally,
  testId,
  group,
}: {
  title: string;
  note?: string;
  slip?: string | null;
  tally: BorderTally;
  testId: string;
  group: string;
}) {
  const lead = bordersLead(tally);
  const tone = lead === "you" ? "text-sonar" : lead === "atlas" ? "text-flare" : "text-chalk-dim";
  return (
    <li
      className="rounded-2xl border border-graticule p-4"
      data-testid={testId}
      data-group={group}
      data-pairs={tally.pairs}
      data-right={tally.right}
      data-lead={lead ?? ""}
    >
      <h4 className="font-sign text-xl font-extrabold">
        {title}{" "}
        <span className="font-sans text-sm font-normal text-chalk-dim">
          {`${tally.pairs} pair${tally.pairs === 1 ? "" : "s"}`}
        </span>
      </h4>
      {note && <p className="text-xs text-chalk-dim">{note}</p>}
      <p className={`mt-1 text-sm ${tone}`}>{bordersGroupLine(tally)}</p>
      {slip && <p className="mt-1 text-sm text-chalk-dim">{slip}</p>}
    </li>
  );
}

/**
 * Where borders blur on Your map: over every Same country? pair called in this browser, how often
 * you and Atlas told the two places apart, by kind of pair and by continent
 * (`lib/game/sameBorders.ts`). Read after mount, so the static page never guesses at it; nothing
 * shows until a pair has been called.
 */
export default function BordersRead() {
  const [read, setRead] = useState<BorderRead | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the counts are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRead(loadBorders());
  }, []);

  if (!read) return null;
  const total = bordersTotal(read);
  if (total.pairs === 0) return null;
  const verdict = bordersVerdict(total);
  const kinds = [
    {
      key: "same",
      title: "One country",
      note: "both photos from the same country",
      tally: read.same,
      slip: bordersSlipLine(read.same, true),
    },
    {
      key: "different",
      title: "Two countries",
      note: "neighbours from one continent",
      tally: read.different,
      slip: bordersSlipLine(read.different, false),
    },
  ].filter((k) => k.tally.pairs > 0);
  const continents = bordersContinents(read);

  return (
    <section className="mt-12" aria-labelledby="borders-heading" data-testid="borders">
      <h2 id="borders-heading" className="font-sign text-3xl font-extrabold">
        Where borders blur
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In Same country?, you call whether two photos were taken in one country or in two
        neighbours, and Atlas calls it from its own country picks. Here is how often each of you
        told the places apart, by kind of pair and by continent.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="borders-line">
        {bordersLine(total)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>
      <h3 className="mt-6 font-sign text-2xl font-extrabold">By kind of pair</h3>
      <ol className="mt-2 grid max-w-4xl gap-4 md:grid-cols-2" aria-label="By kind of pair">
        {kinds.map((k) => (
          <Group
            key={k.key}
            title={k.title}
            note={k.note}
            slip={k.slip}
            tally={k.tally}
            testId="borders-kind"
            group={k.key}
          />
        ))}
      </ol>
      {continents.length > 0 && (
        <>
          <h3 className="mt-6 font-sign text-2xl font-extrabold">By continent</h3>
          <ol
            className="mt-2 grid max-w-4xl gap-4 md:grid-cols-2 lg:grid-cols-3"
            aria-label="By continent"
          >
            {continents.map(({ continent, tally }) => (
              <Group
                key={continent}
                title={continent}
                tally={tally}
                testId="borders-continent"
                group={continent}
              />
            ))}
          </ol>
        </>
      )}
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link href="/same-country" className={LINK}>
          Play Same country?
        </Link>
        <Link href="/same-country/daily" className={LINK}>
          Today&apos;s Same country?
        </Link>
      </div>
    </section>
  );
}
