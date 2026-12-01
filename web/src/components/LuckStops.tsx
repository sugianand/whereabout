"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  loadLuckStops,
  luckStepLine,
  luckSteps,
  luckStopsLine,
  percent,
  wentOnPaid,
  type LuckSide,
  type LuckStepRead,
  type LuckStops as Stops,
} from "@/lib/game/luckStops";

const LINK = "rounded-full border border-chalk/30 px-3 py-1.5 transition hover:border-chalk";

const STEPS = [
  { key: "country", title: "On past the continent", to: "the country" },
  { key: "pin", title: "On past the country", to: "a pin" },
] as const;

/** One side at one step: the line, and whether going on paid. */
function StepSide({
  who,
  step,
  tone,
  testId,
}: {
  who: string;
  step: LuckStepRead;
  tone: string;
  testId: string;
}) {
  const line = luckStepLine(step);
  const paid = wentOnPaid(step);
  return (
    <p className="mt-1 text-sm" data-testid={testId} data-paid={paid === null ? "" : String(paid)}>
      <span className={`font-semibold ${tone}`}>{who}: </span>
      <span className="text-chalk-dim">{line ?? "No chance to go on yet."}</span>
    </p>
  );
}

/** Continents named right, as a line for one side. */
function continentWords(side: LuckSide): string {
  return `${side.continentRight} of ${side.photos} continents right (${percent(side.continentRight, side.photos)}%)`;
}

/**
 * When to stop on Your map: over every Push your luck photo played in this browser, how often
 * going on paid at each step against banking, yours beside Atlas's (`lib/game/luckStops.ts`).
 * Read after mount, so the static page never guesses at it; nothing shows until a photo ends.
 */
export default function LuckStops() {
  const [stops, setStops] = useState<Stops | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the counts are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStops(loadLuckStops());
  }, []);

  if (!stops || stops.you.photos === 0) return null;
  const you = luckSteps(stops.you);
  const atlas = luckSteps(stops.atlas);

  return (
    <section className="mt-12" aria-labelledby="luck-stops-heading" data-testid="luck-stops">
      <h2 id="luck-stops-heading" className="font-sign text-3xl font-extrabold">
        When to stop
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In Push your luck, every right answer is a choice: bank the pot, or go on for more and risk
        it. Here is how often going on paid at each step, and what banking instead would have
        scored, beside Atlas, which goes on only when it is sure enough.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="luck-stops-line">
        {luckStopsLine(stops)}
      </p>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim" data-testid="luck-stops-continents">
        {`You named ${continentWords(stops.you)}`}
        {stops.atlas.photos > 0 ? `; Atlas ${continentWords(stops.atlas)}.` : "."}
      </p>
      <ol className="mt-4 grid max-w-4xl gap-4 md:grid-cols-2" aria-label="Going on at each step">
        {STEPS.map(({ key, title, to }) => (
          <li
            key={key}
            className="rounded-2xl border border-graticule p-4"
            data-testid={`luck-stops-${key}`}
          >
            <h3 className="font-sign text-xl font-extrabold">{title}</h3>
            <p className="text-xs text-chalk-dim">{`Bank, or go on to ${to}`}</p>
            <StepSide
              who="You"
              step={you[key]}
              tone="text-chalk"
              testId={`luck-stops-${key}-you`}
            />
            {stops.atlas.photos > 0 && (
              <StepSide
                who="Atlas"
                step={atlas[key]}
                tone="text-gold"
                testId={`luck-stops-${key}-atlas`}
              />
            )}
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link href="/push-your-luck" className={LINK}>
          Play Push your luck
        </Link>
        <Link href="/push-your-luck/daily" className={LINK}>
          Today&apos;s Push your luck
        </Link>
      </div>
    </section>
  );
}
