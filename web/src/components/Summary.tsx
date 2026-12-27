"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";

import { BADGES, type BadgeId } from "@/lib/badges";
import { dayWords } from "@/lib/dayWords";
import type { BlitzBest } from "@/lib/game/blitz";
import {
  challengeFrom,
  challengeOutcome,
  challengeText,
  isTimedChallenge,
  sumScores,
  type Challenge,
} from "@/lib/game/challenge";
import { dayKey } from "@/lib/game/daily";
import type { DailyScores } from "@/lib/game/dailyArchive";
import { rematchOutcome } from "@/lib/game/rematch";
import { ROUNDS_PER_GAME, totals, type RoundResult } from "@/lib/game/state";
import { MAX_POINTS, formatDistance, formatPoints } from "@/lib/geo";
import { useUnits } from "@/lib/useUnits";
import { SQUARE_SETS, inSquares, type SquareSet } from "@/lib/squares";
import { useSquares } from "@/lib/useSquares";
import type { Units } from "@/lib/units";
import { CONTINENTS, type Continent } from "@/lib/continents";
import type { LegResult, TourLap } from "@/lib/tour";
import {
  MIN_RANKED_ROUNDS,
  continentStandings,
  currentStreak,
  type ContinentStanding,
  type PlayerRecord,
} from "@/lib/playerRecord";
import {
  DISTANCE_BANDS,
  VERSUS_LABEL,
  VERSUS_MARK,
  sendShare,
  shareCard,
  shareText,
  type ShareCard,
  type ShareOutcome,
} from "@/lib/share";
import {
  BAND_COLORS,
  bandColor,
  legendLabels,
  renderShareImage,
  sendShareImage,
  shareImageName,
  type ImageOutcome,
} from "@/lib/shareImage";
import {
  HEAD_TO_HEAD_NOTE,
  fivePhotoHeadToHead,
  headToHeadSummary,
  sendHeadToHead,
} from "@/lib/headToHead";
import { useCountUp } from "@/lib/useCountUp";

import ClosenessMark from "./ClosenessMark";
import DailyArchive from "./DailyArchive";
import { useKeepChallenge } from "./HeadToHeadButton";
import TodayLink from "./TodayLink";
import GameTour from "./GameTour";
import QuickGames from "./QuickGames";
import SquaresSwitch from "./SquaresSwitch";
import UnitsSwitch from "./UnitsSwitch";

type SummaryProps = {
  results: RoundResult[];
  /** "Daily Five, October 9" or "Fresh game". */
  title: string;
  /** Deal a fresh game of photos the player hasn't seen lately. */
  onPlayAgain: () => void;
  /** The play-again button's text; a tier game offers another game from its tier. */
  playAgainLabel?: string;
  /** Switch to today's Daily Five; omitted when the finished game was the Daily Five. */
  onPlayDaily?: () => void;
  /** Scores of the Daily Fives finished in this browser; the archive calendar needs them. */
  dailyScores?: DailyScores;
  /** The Daily Five this game was, marked on the archive calendar. */
  playedDay?: string;
  /** Play the Daily Five of a day in the archive; omitted, the archive isn't shown. */
  onPlayDailyOn?: (day: string) => void;
  /** The player's record including this game, or null if it couldn't be built. */
  record?: PlayerRecord | null;
  /** Badges this game earned, marked as new among the record's badges. */
  newBadges?: readonly BadgeId[];
  /** Decides whether the Daily Five streak is still alive. */
  today?: Date;
  /** Forget the record in this browser. */
  onResetRecord?: () => void;
  /** Look at a round again (index from 0): its photo, both pins and the arcs, for no score. */
  onReplay?: (index: number) => void;
  /**
   * The round the player just came back from looking at, if any: its row takes focus and the
   * total shows at once instead of counting up again.
   */
  returnedFrom?: number | null;
  /** Offer a link that challenges a friend to these five photos (browser-dealt games only). */
  canChallenge?: boolean;
  /** Set when this game was a friend's challenge: their score on each photo, to compare. */
  challenge?: Challenge;
  /** Set after a Blitz game: how it compares with the best Blitz kept in this browser. */
  blitz?: BlitzBest;
  /** Set when this game was a rematch against Atlas: the first try's points on each photo. */
  rematch?: Challenge;
  /** Deal the five photos Atlas beat the player by the most; omitted until there are five. */
  onRematch?: () => void;
  /** Start a Blitz game from the quick games; omitted, Blitz isn't offered there. */
  onPlayBlitz?: () => void;
  /** Set after a continent game: what it did to its lap of the World Tour (`lib/tour.ts`). */
  tour?: LegResult;
  /** Deal the tour's next stop on a lap: a continent game, or a continent Blitz. */
  onPlayLeg?: (region: Continent, lap: TourLap) => void;
  /** Photos still missing from your album, counted as the game ended. */
  albumLeft?: number;
  /** Deal five of the photos still missing from your album; unset when none are. */
  onFindRest?: () => void;
  /** Where the quick games' Country Streak opens; omitted, it isn't offered there. */
  streakHref?: string;
};

/** The World Tour's line for a finished continent game: who holds the leg, and by how much. */
export function tourLegLine(leg: LegResult): string {
  const by = formatPoints(Math.abs(leg.game.you - leg.game.atlas));
  // On the Blitz lap the leg is "Europe Blitz", so a line never reads as the first lap's.
  const where = leg.lap === "blitz" ? `${leg.continent} Blitz` : leg.continent;
  if (leg.firstClear) return `${where} cleared: you beat Atlas on its home ground by ${by} points.`;
  if (leg.won) return `You beat Atlas in ${where} again, by ${by} points.`;
  if (leg.held) return `Atlas won this one in ${where} by ${by} points, but the leg stays yours.`;
  if (leg.game.you === leg.game.atlas)
    return `A tie with Atlas in ${where}: beat it to clear this leg.`;
  return `Atlas holds ${where} by ${by} points: beat it here to clear this leg.`;
}

/**
 * A continent game's place on the World Tour: the leg's outcome, how many of the route's legs
 * are cleared, and a button straight to the next stop (or another try at this one).
 */
function TourLegCard({
  leg,
  onPlayLeg,
}: {
  leg: LegResult;
  onPlayLeg?: (region: Continent, lap: TourLap) => void;
}) {
  const next = leg.next;
  const blitz = leg.lap === "blitz";
  return (
    <section
      aria-label={blitz ? "World Tour, Blitz lap" : "World Tour"}
      data-testid="tour-leg"
      data-lap={leg.lap}
      className={`mt-6 rounded-2xl border p-5 ${leg.won ? "border-gold/60 bg-gold/5" : "border-graticule"}`}
    >
      <p className="font-sign text-2xl font-bold text-gold">
        World Tour{blitz && <span className="text-sonar">: Blitz lap</span>}
      </p>
      <p className="mt-1 text-lg">{tourLegLine(leg)}</p>
      <p className="mt-1 text-chalk-dim">
        {next === null
          ? blitz
            ? `You've beaten Atlas against the clock on all ${leg.total} continents.`
            : `You've beaten Atlas on all ${leg.total} continents. The Blitz lap is open on the tour.`
          : `${leg.cleared} of ${leg.total} continents cleared${blitz ? " on the Blitz lap" : ""}.`}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        {next !== null && next !== leg.continent && onPlayLeg && (
          <button
            type="button"
            onClick={() => onPlayLeg(next, leg.lap)}
            className="rounded-full bg-gold px-5 py-2 font-semibold text-ocean-deep transition hover:brightness-110"
          >
            Next stop: {next}
            {blitz && " Blitz"}
          </button>
        )}
        <Link href="/tour" className="font-semibold text-sonar underline-offset-2 hover:underline">
          See the tour →
        </Link>
      </div>
    </section>
  );
}

/** "You beat your first tries by 2,300 points.", from this game's and the first tries' totals. */
export function rematchResultLine(player: number, first: number): string {
  const outcome = rematchOutcome(player, first);
  const by = formatPoints(Math.abs(player - first));
  if (outcome === "better") return `You beat your first tries by ${by} points.`;
  if (outcome === "worse") return `Your first tries were ${by} points better.`;
  return "Exactly what your first tries scored.";
}

/** "A new Blitz best!" or "Your Blitz best is 14,200 points.", after a Blitz game. */
export function blitzLine(blitz: BlitzBest): string {
  if (!blitz.isNew) return `Your Blitz best is ${formatPoints(blitz.best)} points.`;
  return blitz.previous === null
    ? "Your first Blitz: that's the score to beat."
    : `A new Blitz best! Up from ${formatPoints(blitz.previous)} points.`;
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Games, rounds won against Atlas, best game and Daily Five streak, kept in this browser. */
function RecordPanel({
  record,
  newBadges,
  today,
  onReset,
}: {
  record: PlayerRecord;
  newBadges: readonly BadgeId[];
  today: Date;
  onReset?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const streak = currentStreak(record, today);
  const stats: { label: string; value: string; note?: string }[] = [
    { label: "Games played", value: record.games.toLocaleString("en-US") },
    {
      label: "Rounds won against Atlas",
      value: record.roundsWon.toLocaleString("en-US"),
      note: record.roundsVsAtlas > 0 ? `of ${plural(record.roundsVsAtlas, "round")}` : undefined,
    },
    { label: "Best game", value: record.best === null ? "–" : formatPoints(record.best) },
    {
      label: "Daily Five streak",
      value: plural(streak, "day"),
      note: record.bestStreak > 0 ? `best ${plural(record.bestStreak, "day")}` : undefined,
    },
  ];

  return (
    <section aria-labelledby="record-heading" className="mt-10">
      <h2 id="record-heading" className="font-sign text-2xl font-bold">
        Your record against Atlas
      </h2>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label}>
            <dt className="text-sm text-chalk-dim">{s.label}</dt>
            <dd className="font-sign tabular text-3xl font-bold">{s.value}</dd>
            {s.note && <dd className="tabular text-sm text-chalk-dim">{s.note}</dd>}
          </div>
        ))}
      </dl>
      <BadgeList earned={record.badges} fresh={newBadges} />
      <ContinentRecordTable record={record} />
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-chalk-dim">
        <p>
          Kept only in this browser. Streaks follow the Daily Five, which changes at midnight UTC.
        </p>
        {onReset &&
          (confirming ? (
            <span className="flex items-center gap-3">
              <span>Forget your record?</span>
              <button
                type="button"
                onClick={() => {
                  onReset();
                  setConfirming(false);
                }}
                className="font-semibold text-flare underline underline-offset-2"
              >
                Yes, reset it
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="underline underline-offset-2 hover:text-chalk"
              >
                Keep it
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="underline underline-offset-2 hover:text-chalk"
            >
              Reset record
            </button>
          ))}
      </div>
    </section>
  );
}

/**
 * Every badge, earned or not: the earned ones lit, the ones this game earned marked "New", and
 * the rest showing how to earn them.
 */
function BadgeList({ earned, fresh }: { earned: readonly BadgeId[]; fresh: readonly BadgeId[] }) {
  const have = new Set(earned);
  const isNew = new Set(fresh);
  const gained = BADGES.filter((b) => isNew.has(b.id) && have.has(b.id));
  return (
    <div className="mt-6">
      <h3 id="badges-heading" className="font-semibold">
        Badges{" "}
        <span className="tabular text-sm font-normal text-chalk-dim">
          {have.size} of {BADGES.length}
        </span>
      </h3>
      {gained.length > 0 && (
        <p role="status" className="mt-1 text-sm text-flare">
          New this game: {gained.map((b) => b.name).join(", ")}
        </p>
      )}
      <ul
        aria-labelledby="badges-heading"
        className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
      >
        {BADGES.map((b) => {
          const on = have.has(b.id);
          return (
            <li
              key={b.id}
              aria-label={`${b.name}: ${on ? (isNew.has(b.id) ? "earned this game" : "earned") : "not yet"}`}
              className={`flex items-start gap-3 rounded-lg border px-3 py-2 ${
                on
                  ? isNew.has(b.id)
                    ? "border-flare bg-flare/10"
                    : "border-graticule"
                  : "border-dashed border-graticule/60 text-chalk-dim"
              }`}
            >
              <span
                aria-hidden="true"
                className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  on ? "bg-flare text-ocean-deep" : "border border-graticule/80"
                }`}
              >
                {on ? "★" : ""}
              </span>
              <span className="min-w-0">
                <span className={`block font-semibold ${on ? "text-chalk" : ""}`}>
                  {b.name}
                  {on && isNew.has(b.id) && (
                    <span className="ml-2 rounded-full bg-flare px-1.5 py-0.5 text-xs font-bold text-ocean-deep">
                      New
                    </span>
                  )}
                </span>
                <span className="block text-sm text-chalk-dim">{b.how}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const wonOf = (s: ContinentStanding) =>
  `${s.won.toLocaleString("en-US")} of ${plural(s.vsAtlas, "round")}`;

/** Rounds played and won against Atlas on each continent, with where you beat it most and least. */
function ContinentRecordTable({ record }: { record: PlayerRecord }) {
  const rows = CONTINENTS.flatMap((c) => {
    const t = record.continents[c];
    return t ? [{ continent: c, ...t }] : [];
  });
  if (rows.length === 0) return null;
  const standing = continentStandings(record.continents);
  const ranked = rows.filter((r) => r.vsAtlas >= MIN_RANKED_ROUNDS).length;

  return (
    <div className="mt-6">
      <table className="w-full max-w-md text-left">
        <caption className="mb-2 text-left font-semibold">By continent</caption>
        <thead className="text-sm text-chalk-dim">
          <tr>
            <th scope="col" className="py-1 font-normal">
              Continent
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              Rounds
            </th>
            <th scope="col" className="py-1 text-right font-normal">
              Won against Atlas
            </th>
          </tr>
        </thead>
        <tbody className="tabular">
          {rows.map((r) => (
            <tr key={r.continent} className="border-t border-graticule/60">
              <th scope="row" className="py-1.5 font-normal">
                {r.continent}
              </th>
              <td className="py-1.5 text-right">{r.rounds.toLocaleString("en-US")}</td>
              <td className="py-1.5 text-right">
                {r.vsAtlas > 0 ? `${r.won.toLocaleString("en-US")} of ${r.vsAtlas}` : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm text-chalk-dim">
        {standing ? (
          <>
            You beat Atlas most often in{" "}
            <strong className="text-chalk">{standing.most.continent}</strong> (
            {wonOf(standing.most)}) and least often in{" "}
            <strong className="text-chalk">{standing.least.continent}</strong> (
            {wonOf(standing.least)}).
          </>
        ) : ranked >= 2 ? (
          "You beat Atlas just as often on every continent you've played it on."
        ) : (
          `Play ${MIN_RANKED_ROUNDS} rounds against Atlas on each of two continents to see where you beat it most and least.`
        )}
      </p>
    </div>
  );
}

type Sent =
  | { what: "result" | "challenge" | "blitz-challenge"; outcome: ShareOutcome }
  | { what: "picture" | "head-to-head"; outcome: ImageOutcome | "drawing" };

const PICTURE_NOTE: Record<ImageOutcome | "drawing", string> = {
  drawing: "Drawing your picture…",
  shared: "Picture shared.",
  downloaded: "Picture saved. Post it anywhere.",
  cancelled: "",
  failed: "Couldn't draw the picture in this browser. Share the result as text instead.",
};

function sentNote(sent: Sent): string {
  switch (sent.what) {
    case "picture":
      return PICTURE_NOTE[sent.outcome];
    case "head-to-head":
      return HEAD_TO_HEAD_NOTE[sent.outcome];
    default:
      return SENT_NOTE[sent.what][sent.outcome];
  }
}

const SENT_NOTE: Record<
  "result" | "challenge" | "blitz-challenge",
  Record<ShareOutcome, string>
> = {
  result: {
    shared: "Result shared.",
    copied: "Result copied. Paste it anywhere.",
    cancelled: "",
    failed: "Couldn't copy. Your browser blocked the clipboard.",
  },
  challenge: {
    shared: "Challenge sent.",
    copied: "Challenge link copied. Whoever opens it plays these five photos.",
    cancelled: "",
    failed: "Couldn't copy the link. Your browser blocked the clipboard.",
  },
  "blitz-challenge": {
    shared: "Blitz challenge sent.",
    copied:
      "Blitz challenge link copied. Whoever opens it plays these five photos on the same clock.",
    cancelled: "",
    failed: "Couldn't copy the link. Your browser blocked the clipboard.",
  },
};

/** "You won the challenge by 790 points.", from the player's and the friend's totals. */
export function challengeResultLine(player: number, friend: number): string {
  const outcome = challengeOutcome(player, friend);
  const by = formatPoints(Math.abs(player - friend));
  if (outcome === "won") return `You won the challenge by ${by} points.`;
  if (outcome === "lost") return `Your friend won by ${by} points.`;
  return "A dead heat with your friend.";
}

/** What the player is about to send, round by round, so nothing in it is a surprise. */
function ShareCardPreview({
  card,
  units,
  squares,
}: {
  card: ShareCard;
  units: Units;
  squares: SquareSet;
}) {
  const [near, mid, far] = legendLabels(units);
  const square = SQUARE_SETS[squares];
  return (
    <figure
      aria-label="Your share card"
      className="mt-10 rounded-2xl border border-graticule/60 bg-ocean-deep/40 p-5"
    >
      <figcaption className="text-sm text-chalk-dim">
        Your share card. No photos or places, so it spoils nothing.
      </figcaption>
      <p className="mt-3 font-sign text-xl font-bold">Whereabout: {card.title}</p>
      <p className="tabular text-chalk-dim">
        {formatPoints(card.score)} / {formatPoints(card.maxScore)}
      </p>
      <div className="mt-3 flex gap-2">
        {card.rounds.map((r, i) => (
          <span
            key={i}
            role="img"
            title={`Round ${i + 1}: ${r.band.label}, ${VERSUS_LABEL[r.versus]}`}
            aria-label={`Round ${i + 1}: ${r.band.label}, ${VERSUS_LABEL[r.versus]}`}
            className="flex flex-col items-center gap-1 text-2xl leading-none"
          >
            <span aria-hidden="true" data-square>
              {square[DISTANCE_BANDS.indexOf(r.band)]}
            </span>
            <ClosenessMark
              band={DISTANCE_BANDS.indexOf(r.band)}
              color={bandColor(r.band)}
              size={16}
            />
            {card.atlasRounds > 0 && (
              <span aria-hidden="true" className="text-lg">
                {VERSUS_MARK[r.versus]}
              </span>
            )}
          </span>
        ))}
      </div>
      <p className="mt-3 text-xs text-chalk-dim">
        {/* The separators sit outside the unbreakable bands, so the legend wraps between them
            on a 320px phone instead of scrolling sideways. */}
        {[`within ${near}`, mid, far, "further"].map((words, i) => (
          <Fragment key={i}>
            {i > 0 && " · "}
            <span className="whitespace-nowrap">
              {square[i]}
              <ClosenessMark band={i} color={BAND_COLORS[i]} size={11} className="mx-0.5" />
              {words}
            </span>
          </Fragment>
        ))}
        {card.atlasRounds > 0 && " · ✅ beat Atlas · ❌ Atlas closer · 🤝 tie · ▫️ Atlas sat out"}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-chalk-dim">
        <span>Squares</span>
        <SquaresSwitch />
      </div>
    </figure>
  );
}

export default function Summary({
  results,
  title,
  onPlayAgain,
  playAgainLabel = "Play a fresh game",
  onPlayDaily,
  dailyScores,
  playedDay,
  onPlayDailyOn,
  record,
  newBadges = [],
  today = new Date(),
  onResetRecord,
  onReplay,
  returnedFrom = null,
  canChallenge = false,
  challenge,
  blitz,
  rematch,
  onRematch,
  onPlayBlitz,
  tour,
  onPlayLeg,
  albumLeft,
  onFindRest,
  streakHref,
}: SummaryProps) {
  const t = totals(results);
  const units = useUnits();
  const squares = useSquares();
  const counted = useCountUp(t.player, 1400);
  const shown = returnedFrom === null ? counted : t.player;
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  useEffect(() => {
    if (returnedFrom === null) return;
    const row = rowRefs.current[returnedFrom];
    row?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "center" });
  }, [returnedFrom]);
  // The last thing sent from this screen, the result card or a challenge link, and how it went.
  const [sent, setSent] = useState<Sent | null>(null);
  // The address only matters once shared; on the server there is no window yet.
  const card = shareCard(
    title,
    results,
    typeof window === "undefined" ? "https://localhost/" : window.location.href,
  );

  async function share() {
    setSent({ what: "result", outcome: await sendShare(shareText(card), navigator) });
  }

  async function sharePicture() {
    setSent({ what: "picture", outcome: "drawing" });
    let outcome: ImageOutcome = "failed";
    try {
      const blob = await renderShareImage(card, units);
      if (blob)
        outcome = await sendShareImage(
          blob,
          shareImageName(card),
          inSquares(shareText(card), squares),
          navigator,
        );
    } catch {
      // No canvas to draw on: the note says so and the text share still works.
    }
    setSent({ what: "picture", outcome });
  }

  // A friend's challenge ends head to head: both results, photo by photo.
  const headToHead = challenge
    ? fivePhotoHeadToHead(
        isTimedChallenge(challenge) ? "Blitz" : "Five photos",
        results,
        challenge,
        card.url,
      )
    : null;

  // Every friend's challenge answered here is kept for the head to head on Your map.
  useKeepChallenge(canChallenge ? headToHead : null, () =>
    challengeText(results, window.location.href, challenge),
  );

  /**
   * The end of a friend's challenge as a picture of both results, sent with the reply link. Where
   * the picture is saved rather than shared, the reply text is copied so the link isn't lost.
   */
  async function shareHeadToHead() {
    if (!challenge || !headToHead) return;
    setSent({ what: "head-to-head", outcome: "drawing" });
    const text = challengeText(results, window.location.href, challenge);
    setSent({ what: "head-to-head", outcome: await sendHeadToHead(headToHead, text) });
  }

  async function sendChallenge() {
    const text = challengeText(results, window.location.href, challenge);
    const what = isTimedChallenge(challengeFrom(results)) ? "blitz-challenge" : "challenge";
    setSent({ what, outcome: await sendShare(text, navigator) });
  }
  const friendTotal = challenge ? sumScores(challenge.scores) : null;
  const firstTotal = rematch ? sumScores(rematch.scores) : null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-6 pb-16 pt-16 md:pt-24">
      <p className="font-sign text-3xl font-extrabold tracking-tight">Whereabout</p>
      <p className="mt-10 text-chalk-dim">{title}</p>
      <h1 className="font-sign tabular text-7xl font-extrabold leading-none text-flare sm:text-9xl">
        <span aria-hidden="true">{formatPoints(shown)}</span>
        <span className="sr-only">{`${formatPoints(t.player)} points`}</span>
      </h1>
      <p className="mt-2 text-chalk-dim">
        out of {formatPoints(MAX_POINTS * ROUNDS_PER_GAME)} points
      </p>
      {blitz && (
        <p
          className={`mt-3 text-xl ${blitz.isNew ? "font-semibold text-gold" : "text-chalk-dim"}`}
          data-testid="blitz-best"
        >
          {blitzLine(blitz)}
        </p>
      )}

      {t.atlasRounds > 0 ? (
        <p className="mt-6 text-xl">
          You beat Atlas in{" "}
          <strong className="text-flare">
            {t.playerWins} of {t.atlasRounds}
          </strong>{" "}
          rounds. Atlas scored <span className="tabular text-sonar">{formatPoints(t.atlas)}</span>.{" "}
          <Link
            href="/atlas"
            className="text-base text-chalk-dim underline underline-offset-2 hover:text-chalk"
          >
            How does Atlas guess?
          </Link>
        </p>
      ) : (
        <p className="mt-6 text-chalk-dim">
          Atlas, the AI player, hasn&apos;t seen these photos yet, so this game was just you.
        </p>
      )}

      {friendTotal !== null && (
        <p className="mt-3 text-xl" data-testid="challenge-result">
          Your friend scored <span className="tabular text-gold">{formatPoints(friendTotal)}</span>.{" "}
          <strong className="text-gold">{challengeResultLine(t.player, friendTotal)}</strong>
        </p>
      )}

      {firstTotal !== null && (
        <p className="mt-3 text-xl" data-testid="rematch-result">
          Your first tries scored{" "}
          <span className="tabular text-gold">{formatPoints(firstTotal)}</span>.{" "}
          <strong className="text-gold">{rematchResultLine(t.player, firstTotal)}</strong>
        </p>
      )}

      {tour && <TourLegCard leg={tour} onPlayLeg={onPlayLeg} />}

      {/* Back from looking at a round, the tour doesn't fly again: it opens on the whole game. */}
      <GameTour results={results} autoplay={returnedFrom === null} />

      <div className="mt-10 flex items-center justify-between gap-3">
        <p className="text-sm text-chalk-dim">
          {onReplay && "Tap a round to see it again on the globe, with both pins."}
        </p>
        <UnitsSwitch />
      </div>
      <ol
        aria-label="Your rounds"
        className={`mt-2 divide-y divide-graticule/60 border-y border-graticule/60`}
      >
        {results.map((r, i) => {
          const row = (
            <>
              {/* A row that replays is named by its own words, after "Look again at round 2:". */}
              {onReplay && <span className="sr-only">{`Look again at round ${i + 1}:`}</span>}
              <span
                aria-hidden={onReplay ? true : undefined}
                className="font-sign text-2xl text-chalk-dim"
              >
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-lg">{r.reveal.answer.place}</span>
                {r.atlas && (
                  <span className="text-sm text-sonar">
                    Atlas: {formatDistance(r.atlas.distanceKm, units)}
                  </span>
                )}
                {challenge && challenge.scores[i] !== undefined && (
                  <span className="ml-3 text-sm text-gold">
                    Friend: {formatPoints(challenge.scores[i])} points
                    {challenge.secondsLeft?.[i] !== undefined &&
                      `, ${challenge.secondsLeft[i] > 0 ? `${challenge.secondsLeft[i]}s left` : "time up"}`}
                  </span>
                )}
                {rematch && rematch.scores[i] !== undefined && (
                  <span className="ml-3 text-sm text-gold">
                    First try: {formatPoints(rematch.scores[i])} points
                  </span>
                )}
              </span>
              <span className="text-right">
                <span className="block font-sign tabular text-2xl font-bold text-flare">
                  {r.reveal.distanceKm === null
                    ? "No pin"
                    : formatDistance(r.reveal.distanceKm, units)}
                </span>
                <span className="tabular text-sm text-chalk-dim">
                  {formatPoints(r.reveal.score)} points
                </span>
              </span>
            </>
          );
          const grid = "grid items-baseline gap-x-3 py-4";
          return (
            <li key={r.round.roundId}>
              {onReplay ? (
                <button
                  ref={(el) => {
                    rowRefs.current[i] = el;
                  }}
                  type="button"
                  onClick={() => onReplay(i)}
                  className={`${grid} group w-full grid-cols-[2rem_1fr_auto_1rem] rounded-lg px-1 text-left transition hover:bg-chalk/5 focus-visible:bg-chalk/5`}
                >
                  {row}
                  <span
                    aria-hidden="true"
                    className="self-center text-xl text-chalk-dim transition group-hover:translate-x-0.5 group-hover:text-chalk"
                  >
                    ›
                  </span>
                </button>
              ) : (
                <div className={`${grid} grid-cols-[2rem_1fr_auto]`}>{row}</div>
              )}
            </li>
          );
        })}
      </ol>

      {record && (
        <RecordPanel record={record} newBadges={newBadges} today={today} onReset={onResetRecord} />
      )}

      <ShareCardPreview card={card} units={units} squares={squares} />

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={share}
          className="rounded-full bg-flare px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
        >
          Share result
        </button>
        <button
          type="button"
          onClick={sharePicture}
          disabled={sent?.what === "picture" && sent.outcome === "drawing"}
          className="rounded-full border border-flare/60 px-6 py-3 font-semibold text-flare transition hover:border-flare disabled:opacity-60"
        >
          Share as a picture
        </button>
        {canChallenge && (
          <button
            type="button"
            onClick={sendChallenge}
            className="rounded-full border border-gold/60 px-6 py-3 font-semibold text-gold transition hover:border-gold"
          >
            {challenge ? "Send your score back" : "Challenge a friend"}
          </button>
        )}
        {canChallenge && headToHead && (
          <button
            type="button"
            onClick={shareHeadToHead}
            disabled={sent?.what === "head-to-head" && sent.outcome === "drawing"}
            aria-describedby="head-to-head-words"
            className="rounded-full border border-gold/60 px-6 py-3 font-semibold text-gold transition hover:border-gold disabled:opacity-60"
          >
            Share head to head
          </button>
        )}
        {canChallenge && headToHead && (
          <span id="head-to-head-words" hidden>
            {headToHeadSummary(headToHead)}
          </span>
        )}
        <button
          type="button"
          onClick={onPlayAgain}
          className="rounded-full border border-chalk/40 px-6 py-3 font-semibold transition hover:border-chalk"
        >
          {playAgainLabel}
        </button>
        {onPlayDaily && (
          <button
            type="button"
            onClick={onPlayDaily}
            className="rounded-full border border-sonar/50 px-6 py-3 font-semibold text-sonar transition hover:border-sonar"
          >
            Play the Daily Five
          </button>
        )}
        <p role="status" className="text-sm text-chalk-dim">
          {sent && sentNote(sent)}
        </p>
      </div>

      {onRematch && (
        <button
          type="button"
          onClick={onRematch}
          className="mt-10 block w-full rounded-2xl border border-flare/50 p-5 text-left transition hover:border-flare hover:bg-flare/5"
        >
          <span className="block font-sign text-2xl font-bold text-flare">
            {rematch ? "Rematch Atlas again" : "Rematch Atlas"}
          </span>
          <span className="mt-1 block text-chalk-dim">
            The five photos where Atlas beat you by the most. Beat your first try on each; a photo
            leaves the rematch once you outscore Atlas on it.
          </span>
        </button>
      )}

      {dailyScores && onPlayDailyOn && (
        <DailyArchive
          today={dayKey(today)}
          scores={dailyScores}
          playedDay={playedDay}
          onPlay={onPlayDailyOn}
        />
      )}

      {/* A past day's Daily Five, played from the archive: back to that day on Today's calendar. */}
      {playedDay && playedDay !== dayKey(today) && (
        <Link
          href={`/today?day=${playedDay}`}
          data-testid="back-to-calendar"
          className="mt-4 inline-flex min-h-11 items-center rounded-full border border-gold/60 px-4 text-sm font-semibold text-gold transition hover:border-gold hover:bg-gold/5"
        >
          {`Back to ${dayWords(playedDay)} on Today's calendar`}
        </Link>
      )}

      <TodayLink />

      <QuickGames onPlayBlitz={onPlayBlitz} streakHref={streakHref} blitzBest={blitz?.best} />

      <Link
        href="/pass-and-play"
        className="mt-4 block rounded-2xl border border-flare/40 p-5 transition hover:border-flare hover:bg-flare/5"
      >
        <span className="block font-sign text-2xl font-bold text-flare">Pass and play</span>
        <span className="mt-1 block text-chalk-dim">
          Two to four players on this device take turns pinning the same five photos, then one
          reveal shows every pin, Atlas&apos;s too.
        </span>
      </Link>

      <Link
        href="/map"
        className="mt-4 block rounded-2xl border border-gold/40 p-5 transition hover:border-gold hover:bg-gold/5"
      >
        <span className="block font-sign text-2xl font-bold text-gold">Your map</span>
        <span className="mt-1 block text-chalk-dim">
          Every photo you&apos;ve played on one globe, coloured by how close your pin landed, with
          the countries you&apos;ve seen.
        </span>
      </Link>

      {onFindRest && albumLeft !== undefined && albumLeft > 0 && (
        <button
          type="button"
          onClick={onFindRest}
          className="mt-4 block w-full rounded-2xl border border-gold/40 p-5 text-left transition hover:border-gold hover:bg-gold/5"
        >
          <span className="block font-sign text-2xl font-bold text-gold">Find the rest</span>
          <span className="mt-1 block text-chalk-dim">
            {albumLeft === 1 ? "1 photo is" : `${albumLeft.toLocaleString("en-US")} photos are`}{" "}
            still missing from your album. Five of them, dealt for you.
          </span>
        </button>
      )}

      <Link
        href="/album"
        className="mt-4 block rounded-2xl border border-gold/40 p-5 transition hover:border-gold hover:bg-gold/5"
      >
        <span className="block font-sign text-2xl font-bold text-gold">Your album</span>
        <span className="mt-1 block text-chalk-dim">
          Every photo you&apos;ve played, collected by continent, and how many each still holds for
          you to find.
        </span>
      </Link>

      <Link
        href="/stamps"
        className="mt-4 block rounded-2xl border border-gold/40 p-5 transition hover:border-gold hover:bg-gold/5"
      >
        <span className="block font-sign text-2xl font-bold text-gold">Stamps</span>
        <span className="mt-1 block text-chalk-dim">
          Badges, every country of a continent pinned and full days of daily games, each with how
          close you are.
        </span>
      </Link>

      <Link
        href="/you"
        className="mt-4 block rounded-2xl border border-sonar/40 p-5 transition hover:border-sonar hover:bg-sonar/5"
      >
        <span className="block font-sign text-2xl font-bold text-sonar">
          Test Atlas on your own photo
        </span>
        <span className="mt-1 block text-chalk-dim">
          Give it a holiday photo and see if it can tell where you were. It runs on your device;
          your photo never leaves it.
        </span>
      </Link>

      <p className="mt-12 text-sm text-chalk-dim">
        Every game deals photos you haven&apos;t played lately. The Daily Five is the same for
        everyone and changes at midnight UTC; a past day is dealt from the photos the game has
        today. Photos from Wikimedia Commons, credited after each round.
      </p>
    </main>
  );
}
