"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  loadMatchBoards,
  matchLogLine,
  matchMixUpLine,
  matchMixUps,
  mixUpNames,
  type MatchBoardLog,
} from "@/lib/game/matchMixUps";

const LINK =
  "rounded-full border border-chalk/30 px-4 py-2 font-semibold transition hover:border-chalk";

/**
 * Your Match up mix-ups on Your map: the countries you've paired wrong most often against each
 * other over every board locked in this browser, each beside how often Atlas's pins mixed up the
 * same two on the same boards (`lib/game/matchMixUps.ts`). Read after mount, so the static page
 * never guesses at it; nothing shows until a board has been locked.
 */
export default function MatchMixUps() {
  const [log, setLog] = useState<MatchBoardLog[] | null>(null);

  useEffect(() => {
    // Storage only exists in the browser, so the boards are read once the page is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLog(loadMatchBoards());
  }, []);

  if (!log || log.length === 0) return null;
  const mixUps = matchMixUps(log);

  return (
    <section className="mt-12" aria-labelledby="match-mix-ups-heading" data-testid="match-mix-ups">
      <h2 id="match-mix-ups-heading" className="font-sign text-3xl font-extrabold">
        Places you mix up
      </h2>
      <p className="mt-1 max-w-2xl text-sm text-chalk-dim">
        In Match up, each board&apos;s five places are five countries of one continent. These are
        the countries you&apos;ve paired wrong against each other most often, free games, challenges
        and today&apos;s, beside how often Atlas&apos;s pins mixed up the same two on the same
        boards.
      </p>
      <p className="mt-4 max-w-2xl text-lg font-semibold" data-testid="match-mix-ups-line">
        {matchLogLine(log)}
        {mixUps.length === 0 && (
          <span className="block text-base font-normal">
            Not one pair wrong yet, so nothing to mix up.
          </span>
        )}
      </p>
      {mixUps.length > 0 && (
        <ol className="mt-4 grid max-w-2xl gap-3" aria-labelledby="match-mix-ups-heading">
          {mixUps.map((m) => (
            <li
              key={`${m.a}|${m.b}`}
              className="rounded-2xl border border-graticule px-4 py-3"
              data-testid="match-mix-up"
              data-pair={`${m.a}|${m.b}`}
              data-boards={m.boards}
              data-you={m.you}
              data-atlas={m.atlas}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="min-w-0 font-semibold">{mixUpNames(m)}</span>
                <span className="font-sign text-2xl font-extrabold">
                  {`${m.you} of ${m.boards}`}
                </span>
              </div>
              <p className="mt-1 text-sm text-chalk-dim">{matchMixUpLine(m)}</p>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href="/match-up" className={LINK}>
          Play Match up
        </Link>
      </div>
    </section>
  );
}
