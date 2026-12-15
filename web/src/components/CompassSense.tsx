"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { compassTakenWords } from "@/lib/game/compassDay";
import {
  compassLine,
  compassWeakest,
  compassRows,
  compassShare,
  edgeWords,
  type CompassGame,
  type CompassRow,
} from "@/lib/game/compassSense";
import { runToday } from "@/lib/game/dailyRuns";
import { loadHemiCalls } from "@/lib/game/hemiSense";
import { latBandLine } from "@/lib/game/latSense";
import { loadMeridianCalls } from "@/lib/game/meridianSense";
import { loadQuarterCalls } from "@/lib/game/quarterSense";
import { dayTallies } from "@/lib/game/today";

import { ShareDay } from "./DailyRunShare";

/** A share as a bar's width, so a game with no Atlas calls draws no Atlas bar. */
const width = (n: number, of: number) => `${of === 0 ? 0 : Math.round((n / of) * 100)}%`;

/** Where each game's own section sits further down Your map. */
const SECTION: Record<CompassGame, string> = {
  "north-or-south": "#hemi-sense-heading",
  "east-or-west": "#meridian-sense-heading",
  "four-corners": "#quarter-sense-heading",
};

/**
 * The three compass games side by side on Your map: your share of right calls in North or
 * south?, East or west? and Four corners beside Atlas's, and the game where you stand best and
 * worst against it (`lib/game/compassSense.ts`), with how many of the daily sets each of you took
 * over the days kept (`compassTakenWords`). Read after mount from the calls each game keeps;
 * nothing shows until two of the games have been played.
 */
export default function CompassSense({ now }: { now?: () => Date }) {
  const [rows, setRows] = useState<CompassRow[] | null>(null);
  const [taken, setTaken] = useState<string | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the calls are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRows(
      compassRows({
        "north-or-south": loadHemiCalls(),
        "east-or-west": loadMeridianCalls(),
        "four-corners": loadQuarterCalls(),
      }),
    );
    const at = now?.();
    setTaken(compassTakenWords(dayTallies(runToday(at), [], at)));
  }, [now]);

  if (!rows || rows.length < 2) return null;
  const line = compassLine(rows);
  const weakest = compassWeakest(rows);

  return (
    <section className="mt-12" aria-labelledby="compass-sense-heading" data-testid="compass-sense">
      <h2 id="compass-sense-heading" className="font-sign text-3xl font-extrabold">
        The compass games side by side
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        Your share of right calls in each game beside Atlas&apos;s. A blind guess is right half the
        time in the two-sided games and a quarter of the time in Four corners, so the games are set
        against each other by your edge over Atlas on the photos it pinned.
      </p>
      {line && (
        <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="compass-sense-line">
          {line}
        </p>
      )}
      {taken && (
        <p className="mt-1 max-w-2xl text-chalk-dim" data-testid="compass-sense-taken">
          {taken}
        </p>
      )}
      <ul
        className="mt-4 grid max-w-3xl gap-3 sm:grid-cols-3"
        aria-label="Each compass game against Atlas"
      >
        {rows.map((r) => (
          <li
            key={r.game}
            className="rounded-2xl border border-graticule px-4 py-3"
            data-testid="compass-sense-game"
            data-game={r.game}
            data-calls={r.tally.calls}
            data-right={r.tally.right}
            data-edge={r.edge ?? ""}
          >
            <a href={SECTION[r.game]} className="font-semibold underline-offset-4 hover:underline">
              {r.name}
            </a>
            <span className="block text-xs text-chalk-dim">
              {`A guess is right ${Math.round(r.chance * 100)}% of the time`}
            </span>
            <p className="mt-1 text-sm text-chalk-dim">{latBandLine(r.tally)}</p>
            {r.edge !== null && (
              <p className="mt-1 text-sm font-semibold">{`Your edge over Atlas: ${edgeWords(r.edge)}`}</p>
            )}
            {/* The bars only echo the lines above, so screen readers skip them. */}
            <div
              className="mt-2 grid grid-cols-[3.5rem_1fr] items-center gap-x-2 gap-y-1 text-xs text-chalk-dim"
              aria-hidden="true"
            >
              <span>You</span>
              <div className="h-2 rounded-full bg-graticule">
                <div
                  className="h-2 rounded-full bg-sonar"
                  style={{ width: width(r.tally.right, r.tally.calls) }}
                />
              </div>
              <span>Atlas</span>
              <div className="h-2 rounded-full bg-graticule">
                <div
                  className="h-2 rounded-full bg-chalk-dim"
                  style={{ width: width(r.tally.atlasRight, r.tally.atlasPlayed) }}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
      {weakest && (
        <span className="mt-4 flex max-w-md flex-col gap-1">
          <Link
            href={`/${weakest.game}/practice`}
            className="self-start rounded-full bg-gold px-4 py-2 font-semibold text-ocean-deep transition hover:brightness-110"
            aria-describedby="compass-practice-line"
            data-testid="compass-practice"
          >
            {`Practise ${weakest.name}`}
          </Link>
          <span id="compass-practice-line" className="text-sm text-chalk-dim">
            {`Atlas beats you by the most there (${edgeWords(weakest.edge!)}): a run weighted to the ${weakest.game === "four-corners" ? "quarter" : "side"} you miss.`}
          </span>
        </span>
      )}
      <ShareDay
        label="Share your compass"
        squares={false}
        shareText={(href) => compassShare(rows, href)}
      />
    </section>
  );
}
