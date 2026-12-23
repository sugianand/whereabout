"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { dayWords } from "@/lib/dayWords";
import { untilNextRun } from "@/lib/game/dailyRuns";
import { sendShare, type ShareOutcome } from "@/lib/share";

import DayNext from "./DayNext";
import SquaresSwitch from "./SquaresSwitch";

const SHARE_NOTE: Record<ShareOutcome, string> = {
  shared: "Result shared.",
  copied: "Result copied. Paste it anywhere.",
  cancelled: "",
  failed: "Couldn't copy. Your browser blocked the clipboard.",
};

/**
 * Share today's run of a quick game, and the way on to a free run. `shareText` builds the line
 * from the page's address; it is counts only, so it spoils nothing for a friend who hasn't played.
 * Its squares go out in the set chosen beside the button, classic or colour-blind safe.
 */
export function ShareDay({
  shareText,
  freeHref,
  focus = false,
  unit = "run",
  label = `Share today's ${unit}`,
  squares = true,
  onward,
  day,
  now,
}: {
  shareText: (href: string) => string;
  /** Where the way on to a free run goes; omitted, there is no such link. */
  freeHref?: string;
  focus?: boolean;
  /** What one play of the game is called: a "run", or a "game" of a set number of photos. */
  unit?: string;
  label?: string;
  /** Whether the line has squares, so the classic or colour-blind safe switch belongs beside it. */
  squares?: boolean;
  /**
   * The way on to another of the day's games, between the share and the free run; omitted, a
   * daily run (`day` given) gets one still to play today (`DayNext`).
   */
  onward?: ReactNode;
  /** The day a daily run was dealt for; a free run has none. */
  day?: string;
  now?: () => Date;
}) {
  const [note, setNote] = useState("");
  const shareRef = useRef<HTMLButtonElement>(null);
  // Before paint, so a finished day never shows with focus still on nothing.
  useLayoutEffect(() => {
    if (focus) shareRef.current?.focus({ preventScroll: true });
  }, [focus]);
  const way = onward ?? (day ? <DayNext day={day} now={now} /> : null);
  async function share() {
    setNote(SHARE_NOTE[await sendShare(shareText(window.location.href), navigator)]);
  }
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="wb-aside-next">
          <button
            ref={shareRef}
            type="button"
            onClick={share}
            className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
          >
            {label}
          </button>
        </div>
        {(way || freeHref) && (
          <div className="wb-aside-more contents">
            {way}
            {freeHref && (
              <Link
                href={freeHref}
                className="text-chalk-dim underline underline-offset-2 hover:text-chalk"
              >
                {`Play a free ${unit}`}
              </Link>
            )}
          </div>
        )}
      </div>
      {squares && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-chalk-dim">
          <span>Squares</span>
          <SquaresSwitch />
        </div>
      )}
      <p className="mt-2 min-h-5 text-sm text-chalk-dim" role="status">
        {note}
      </p>
    </>
  );
}

/** Today's run once it has ended: how it went, the share, and when the next one is dealt. */
export function DailyRunResult({
  game,
  day,
  headline,
  summary,
  shareText,
  freeHref,
  now,
  unit = "run",
  onward,
  children,
}: {
  game: string;
  day: string;
  headline: string;
  /** What happened, as a sentence or two; the time to the next run follows it. */
  summary: string;
  shareText: (href: string) => string;
  freeHref: string;
  now?: () => Date;
  /** What one play of the game is called: a "run", or a "game" of a set number of photos. */
  unit?: string;
  /**
   * The way on to another of the day's games, beside the share; omitted, one still to play today
   * is picked (`DayNext`).
   */
  onward?: ReactNode;
  /** The day's detail, under the share. */
  children?: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm text-gold">{`${game} · today's ${unit} · ${dayWords(day)}`}</p>
      <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
        {headline}
      </h1>
      <p className="mt-4 text-lg text-chalk-dim">
        {`${summary} The next ${unit} is dealt in ${untilNextRun(now?.())}.`}
      </p>
      <div className="mt-4">
        <ShareDay
          shareText={shareText}
          freeHref={freeHref}
          unit={unit}
          onward={onward}
          day={day}
          now={now}
          focus
        />
      </div>
      {children}
    </main>
  );
}
