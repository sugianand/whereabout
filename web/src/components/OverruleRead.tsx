"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  loadOverrule,
  overruleBands,
  overruleContinents,
  overruleGroupLine,
  overruleLine,
  overrulePaid,
  overruleTotal,
  overruleVerdict,
  type OverruleRead as Read,
  type OverruleTally,
} from "@/lib/game/secondOverrule";

const LINK = "rounded-full border border-chalk/30 px-3 py-1.5 transition hover:border-chalk";

/** One group's card: its name, how many photos, and how moving pins went there. */
function Group({
  title,
  note,
  tally,
  testId,
  group,
}: {
  title: string;
  note?: string;
  tally: OverruleTally;
  testId: string;
  group: string;
}) {
  const paid = overrulePaid(tally);
  const tone = paid === null ? "text-chalk-dim" : paid ? "text-sonar" : "text-flare";
  return (
    <li
      className="rounded-2xl border border-graticule p-4"
      data-testid={testId}
      data-group={group}
      data-photos={tally.photos}
      data-moved={tally.moved}
      data-paid={paid === null ? "" : String(paid)}
    >
      <h4 className="font-sign text-xl font-extrabold">
        {title}{" "}
        <span className="font-sans text-sm font-normal text-chalk-dim">
          {`${tally.photos} photo${tally.photos === 1 ? "" : "s"}`}
        </span>
      </h4>
      {note && <p className="text-xs text-chalk-dim">{note}</p>}
      <p className={`mt-1 text-sm ${tone}`}>{overruleGroupLine(tally)}</p>
    </li>
  );
}

/**
 * When to overrule on Your map: over every Second opinion photo played in this browser, how often
 * moving Atlas's pin helped, by how sure Atlas was and by continent, beside what keeping every one
 * of its pins would have scored (`lib/game/secondOverrule.ts`). Read after mount, so the static
 * page never guesses at it; nothing shows until a photo has been answered.
 */
export default function OverruleRead() {
  const [read, setRead] = useState<Read | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the counts are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRead(loadOverrule());
  }, []);

  if (!read) return null;
  const total = overruleTotal(read);
  if (total.photos === 0) return null;
  const verdict = overruleVerdict(total);
  const continents = overruleContinents(read);

  return (
    <section className="mt-12" aria-labelledby="overrule-heading" data-testid="overrule">
      <h2 id="overrule-heading" className="font-sign text-3xl font-extrabold">
        When to overrule
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In Second opinion, Atlas pins first and you keep its pin or move it. A kept pin scores what
        Atlas&apos;s does, so only the pins you moved can win or lose points against keeping every
        one. Here is how moving went, by how sure Atlas was of its country and by continent.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="overrule-line">
        {overruleLine(total)}
        {verdict && <span className="block text-base font-normal">{verdict}</span>}
      </p>
      <h3 className="mt-6 font-sign text-2xl font-extrabold">By how sure Atlas was</h3>
      <ol className="mt-2 grid max-w-4xl gap-4 md:grid-cols-3" aria-label="By how sure Atlas was">
        {overruleBands(read).map(({ band, tally }) => (
          <Group
            key={band.key}
            title={band.name}
            note={band.label}
            tally={tally}
            testId="overrule-band"
            group={band.key}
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
                testId="overrule-continent"
                group={continent}
              />
            ))}
          </ol>
        </>
      )}
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link href="/second-opinion" className={LINK}>
          Play Second opinion
        </Link>
        <Link href="/second-opinion/daily" className={LINK}>
          Today&apos;s Second opinion
        </Link>
      </div>
    </section>
  );
}
