"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { ROUND_KEYS, isShortcut } from "@/lib/controls";
import { seededShuffle } from "@/lib/game/daily";
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  THINK_PHOTOS,
  THINK_PHOTO_POINTS,
  initialThink,
  loadBestThink,
  rememberThink,
  thinkAnswerLine,
  thinkAnswerTotalLine,
  thinkReducer,
  thinkTotals,
  thinkVerdict,
  thinkYouLine,
  type ThinkRound,
} from "@/lib/game/thinkAtlas";
import {
  THINK_CHALLENGE_PARAM,
  parseThinkChallenge,
  thinkChallengeLine,
  thinkChallengeScore,
  thinkChallengeText,
  thinkFriendPin,
  thinkHeadToHead,
  type ThinkChallenge,
} from "@/lib/game/thinkChallenge";
import {
  dailyThinkOrder,
  loadThinkDay,
  rememberThinkDay,
  thinkDailyShare,
} from "@/lib/game/thinkDaily";
import { recordThinkRead } from "@/lib/game/thinkRead";
import { formatDistance, formatPoints, type LngLat } from "@/lib/geo";
import type { RevealView } from "@/lib/reveal";
import { sendShare, type ShareOutcome } from "@/lib/share";
import type { Units } from "@/lib/units";
import { useUnits } from "@/lib/useUnits";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import Globe from "./Globe";
import { HeadToHeadButton } from "./HeadToHeadButton";
import PhotoViewer from "./PhotoViewer";
import UnitsSwitch from "./UnitsSwitch";

type ThinkLikeAtlasProps = {
  deck: Deck;
  /** The photos Atlas pinned far from where they were taken (`bundledThinkIds`). */
  ids: readonly string[];
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that shuffles each game. */
  random?: () => number;
  /**
   * Today's game (src/lib/game/thinkDaily.ts): the day's five photos, one try a day, picked back
   * up after a reload at the first photo not yet pinned.
   */
  daily?: boolean;
  /** For tests: the clock that picks today's game. */
  now?: () => Date;
};

/** Why a challenge link was set aside for a fresh game. */
export const THINK_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh game instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh game, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(THINK_CHALLENGE_PARAM)) return;
  url.searchParams.delete(THINK_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it plays these five photos, in the same order.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

/**
 * Think like Atlas (src/lib/game/thinkAtlas.ts): five photos Atlas pinned far from where they
 * were taken; pin where Atlas guessed. Each pin scores by its distance to Atlas's, against what a
 * pin on the right place would have scored.
 */
export default function ThinkLikeAtlas({
  deck,
  ids,
  loadRecords,
  random,
  daily = false,
  now,
}: ThinkLikeAtlasProps) {
  const [state, dispatch] = useReducer(thinkReducer, initialThink);
  const [best, setBest] = useState(0);
  // The best before this game, so the end screen can say when it was beaten.
  const [bestBefore, setBestBefore] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // The day today's game was dealt for, kept when the clock passes midnight mid-game.
  const [day, setDay] = useState<string | null>(null);
  // A friend's challenge this game answers (src/lib/game/thinkChallenge.ts): their five photos
  // and how far their pin landed from Atlas's on each, shown once you have guessed that photo.
  const [challenge, setChallenge] = useState<ThinkChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const units = useUnits();

  /** Deal a game; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        setDay(today);
        dispatch({
          type: "start",
          order: dailyThinkOrder(ids, today),
          from: loadThinkDay(today)?.results,
        });
        return;
      }
      const stored = loadBestThink();
      setBest(stored);
      setBestBefore(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(THINK_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseThinkChallenge(value, ids);
      setNotice(linked && !linked.ok ? THINK_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        dispatch({ type: "start", order: linked.challenge.ids });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      const seed = Math.floor((random ?? Math.random)() * 2 ** 32);
      dispatch({ type: "start", order: seededShuffle([...ids], seed).slice(0, THINK_PHOTOS) });
    },
    [daily, ids, now, random],
  );

  // The order is shuffled in the browser after hydration, never at build time.
  useEffect(() => {
    const id = requestAnimationFrame(() => start(true));
    return () => cancelAnimationFrame(id);
  }, [start]);

  const load = useCallback(
    (want: string[]) => (loadRecords ? loadRecords(want) : fetchRecords(deck, want)),
    [deck, loadRecords],
  );

  // This photo and the next one, so the next photo opens without waiting.
  const wanted = useMemo(() => {
    if (state.phase !== "guessing" && state.phase !== "answered") return [];
    return state.order.slice(state.index, state.index + 2);
  }, [state]);
  const missing = wanted.filter((id) => !records.has(id)).join(",");

  useEffect(() => {
    if (!missing) return;
    let cancelled = false;
    load(missing.split(","))
      .then((loaded) => {
        if (cancelled) return;
        setRecords((known) => {
          const next = new Map(known);
          for (const r of loaded) next.set(r.photo.id, r);
          return next;
        });
      })
      .catch((err: Error) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [missing, load]);

  const playing = state.phase === "guessing" || state.phase === "answered" ? state : null;
  const guessing = state.phase === "guessing" ? state : null;
  const answered = state.phase === "answered" ? state : null;
  const current = playing ? records.get(playing.order[playing.index]!) : undefined;
  const upcoming = answered ? records.get(answered.order[answered.index + 1] ?? "") : undefined;

  // Warm the cache with the next photo while the player reads the answer.
  useEffect(() => {
    if (upcoming) new Image().src = upcoming.photo.imageUrl;
  }, [upcoming]);

  const onPinChange = useCallback((pin: LngLat) => dispatch({ type: "pinned", pin }), []);

  const guess = useCallback(() => {
    // Every photo dealt was pinned by Atlas; a record without a pin can't be scored.
    if (!guessing?.pin || !current?.atlas) return;
    const action = { type: "guess", atlas: current.atlas, truth: current.photo } as const;
    // Today's pins are kept after every one, so a reload can't take one back.
    const after = thinkReducer(guessing, action);
    if (after.phase === "answered") {
      if (day) rememberThinkDay(day, after.results);
      // Every guess counts once toward how you read Atlas on Your map, whichever game it's in.
      recordThinkRead(after.round, current.photo.country);
    }
    dispatch(action);
  }, [current, day, guessing]);

  const next = useCallback(() => {
    const after = thinkReducer(state, { type: "next" });
    // Today's game is played once for the day, apart from the free games' best, and a friend's
    // challenge never counts as one: its photos were picked by someone who had seen them.
    if (after.phase === "finished" && !day && !challenge) {
      setBest(rememberThink(thinkTotals(after.results).total));
    }
    dispatch({ type: "next" });
  }, [challenge, day, state]);

  // G guesses from anywhere on the screen, like a round's guess.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e) || e.key.toLowerCase() !== ROUND_KEYS.guess) return;
      e.preventDefault();
      guess();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [guess]);

  const reveal = useMemo<RevealView | null>(() => {
    if (!answered || !current) return null;
    return {
      truth: current.photo,
      guesses: [
        { actor: "player", at: answered.round.at },
        { actor: "atlas", at: answered.round.atlas },
      ],
    };
  }, [answered, current]);

  if (state.phase === "finished" && day && state.results.length > 0) {
    return <DayResult day={day} results={state.results} units={units} now={now} />;
  }

  if (state.phase === "finished") {
    const { total } = thinkTotals(state.results);
    return (
      <Finished
        results={state.results}
        best={best}
        newBest={!challenge && total > bestBefore}
        units={units}
        challenge={challenge}
        onAgain={() => start()}
      />
    );
  }

  const results = playing?.results ?? [];
  const of = playing?.order.length ?? THINK_PHOTOS;
  const totals = thinkTotals(results);
  const pin = guessing?.pin ?? answered?.round.at ?? null;

  return (
    <main
      className="wb-stage relative h-dvh w-full overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "guessing"}
      data-photo={current?.photo.id}
    >
      <h1 className="sr-only">{`Whereabout: Think like Atlas${daily ? ", today" : ""}, photo ${(playing?.index ?? 0) + 1} of ${of}`}</h1>

      <div className="wb-photo">
        {current ? (
          <PhotoViewer
            src={current.photo.imageUrl}
            roundKey={current.photo.id}
            width={current.photo.width}
            height={current.photo.height}
          />
        ) : (
          <div
            className="wb-photo-placeholder h-full w-full"
            data-photo-placeholder="showing"
            aria-hidden="true"
          />
        )}
      </div>

      <header className="wb-header pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-4 px-4 pt-4 md:px-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="pointer-events-auto font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">
            {`Think like Atlas${daily ? ", today" : ""}: photo ${(playing?.index ?? 0) + 1} of ${of}`}
          </p>
          <p className="text-sm text-chalk-dim">Atlas got this one wrong. Where did it guess?</p>
          {challenge && (
            <p className="text-sm text-chalk-dim" data-testid="think-challenge">
              {`A friend's challenge: ${formatPoints(thinkChallengeScore(challenge))} to beat`}
            </p>
          )}
          <div className="pointer-events-auto mt-2 flex items-center gap-2">
            <GamesMenu screen="think-like-atlas" streakHref="/streak" />
            <ControlsHelp screen="think-like-atlas" />
            <Link
              href={daily ? "/think-like-atlas" : "/think-like-atlas/daily"}
              className="tap-24 whitespace-nowrap text-sm text-gold underline underline-offset-2 hover:brightness-110"
            >
              {daily ? "Free games" : "Today's game"}
            </Link>
          </div>
        </div>
        <div className="pointer-events-auto text-right">
          <dl>
            <dt className="text-sm text-chalk-dim">Score</dt>
            <dd
              className="font-sign tabular text-3xl font-bold leading-none"
              aria-live="polite"
              data-testid="think-score"
            >
              {formatPoints(totals.total)}
            </dd>
          </dl>
          <dl className="mt-1 text-sm text-chalk-dim">
            {results.length > 0 && (
              <div className="flex justify-end gap-1.5">
                <dt>Right answer</dt>
                <dd className="tabular text-gold" data-testid="think-answer-score">
                  {formatPoints(totals.answer)}
                </dd>
              </div>
            )}
            {challenge && (
              <div className="flex justify-end gap-1.5">
                <dt>Friend</dt>
                <dd className="tabular text-flare" data-testid="think-friend-score">
                  {formatPoints(thinkChallengeScore(challenge, results.length))}
                </dd>
              </div>
            )}
            {!daily && !challenge && (
              <div className="flex justify-end gap-1.5">
                <dt>Best</dt>
                <dd className="tabular">{formatPoints(best)}</dd>
              </div>
            )}
          </dl>
        </div>
      </header>

      <div className="wb-globe-panel z-10" data-pinned={guessing?.pin ? "true" : "false"}>
        <div className="wb-globe-frame">
          <Globe
            pin={pin}
            onPinChange={onPinChange}
            disabled={!guessing || !current}
            reveal={reveal}
            className="h-full"
          />
        </div>
        {!answered && (
          <div className="wb-guess-bar">
            <button
              type="button"
              onClick={guess}
              disabled={!guessing?.pin || !current}
              className="w-full rounded-full bg-flare px-4 py-3 font-semibold text-ocean-deep transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:bg-chalk/15 disabled:text-chalk-dim"
            >
              {guessing?.pin ? "Guess: Atlas pinned it here" : "Tap the globe where Atlas guessed"}
            </button>
            {notice && guessing && results.length === 0 && (
              <p role="status" className="mt-2 text-center text-sm text-chalk-dim">
                {notice}
              </p>
            )}
            {error && (
              <p role="alert" className="mt-2 text-center text-sm text-flare">
                {error}
              </p>
            )}
          </div>
        )}
      </div>

      {answered && current && (
        <div className="wb-reveal pointer-events-none absolute z-30">
          <ThinkCard
            key={answered.index}
            round={answered.round}
            record={current}
            units={units}
            friend={challenge ? thinkFriendPin(challenge, answered.index) : null}
            last={answered.index + 1 >= answered.order.length}
            onNext={next}
          />
        </div>
      )}
    </main>
  );
}

function ThinkCard({
  round,
  record,
  units,
  friend,
  last,
  onNext,
}: {
  round: ThinkRound;
  record: GameRecord;
  units: Units;
  /** On a friend's challenge: how near their pin landed to Atlas's, shown once you've guessed. */
  friend: { km: number; score: number } | null;
  last: boolean;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  const { credit, place } = record.photo;
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  const read = round.km < round.missKm;
  const guessed = record.atlas?.guessedPlace;

  return (
    <section
      aria-labelledby="think-answer"
      className="wb-card wb-reveal-card pointer-events-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <p className={`text-sm ${read ? "text-sonar" : "text-flare"}`} data-testid="think-verdict">
          {thinkVerdict(round)}
        </p>
        <UnitsSwitch />
      </div>
      <h2
        id="think-answer"
        className="font-sign text-3xl font-extrabold leading-tight text-chalk md:text-5xl"
      >
        {formatPoints(round.score)} points
      </h2>
      <p className="mt-1 text-chalk-dim">
        {guessed ? (
          <>
            <span className="text-sonar">Atlas</span>
            {` guessed ${guessed}. It was ${place}.`}
          </>
        ) : (
          `It was ${place}.`
        )}
      </p>
      <p className="mt-2 text-sm text-chalk" data-testid="think-you">
        {thinkYouLine(round, units)}
      </p>
      <p className="mt-1 text-sm text-chalk-dim" data-testid="think-answer-line">
        {thinkAnswerLine(round, units)}
      </p>
      {friend && (
        <p className="mt-1 text-sm text-chalk-dim" data-testid="think-friend">
          <span className="text-flare">Friend</span>
          {`: ${formatDistance(friend.km, units)} from Atlas's pin, ${formatPoints(friend.score)} points.`}
        </p>
      )}
      <div className="mt-4 flex items-center gap-4 md:mt-5">
        <button
          ref={nextRef}
          type="button"
          onClick={onNext}
          className="shrink-0 rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
        >
          {last ? "See your score" : "Next photo"}
        </button>
        <a
          href={credit.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 truncate text-xs leading-6 text-chalk-dim underline decoration-graticule underline-offset-2 hover:text-chalk"
        >
          Photo: {credit.author}, {credit.license}
        </a>
      </div>
    </section>
  );
}

/** Each photo: how far your pin landed from Atlas's, how far Atlas missed, and the points. */
function PhotoList({
  results,
  units,
  friend = null,
}: {
  results: readonly ThinkRound[];
  units: Units;
  /** On a friend's challenge: their pins, listed under yours. */
  friend?: ThinkChallenge | null;
}) {
  return (
    <ol className="mt-6 space-y-2" aria-label="Your photos">
      {results.map((r, i) => {
        const theirs = friend ? thinkFriendPin(friend, i) : null;
        return (
          <li key={r.id} className="text-sm" data-testid="think-row">
            <span className="flex items-baseline justify-between gap-4">
              <span className="text-chalk-dim">
                {`Photo ${i + 1}: ${formatDistance(r.km, units)} from Atlas's pin, which missed by ${formatDistance(r.missKm, units)}`}
              </span>
              <span className="tabular shrink-0 font-semibold">{formatPoints(r.score)}</span>
            </span>
            {theirs && (
              <span className="flex items-baseline justify-between gap-4">
                <span className="text-chalk-dim">{`Friend: ${formatDistance(theirs.km, units)} from Atlas's pin`}</span>
                <span className="tabular shrink-0 text-flare">{formatPoints(theirs.score)}</span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Today's Think like Atlas once its last photo is pinned, on this visit or an earlier one. */
function DayResult({
  day,
  results,
  units,
  now,
}: {
  day: string;
  results: readonly ThinkRound[];
  units: Units;
  now?: () => Date;
}) {
  const answer = thinkAnswerTotalLine(results);
  return (
    <DailyRunResult
      game="Think like Atlas"
      day={day}
      unit="game"
      headline={`${formatPoints(thinkTotals(results).total)} points`}
      summary={`Out of ${formatPoints(results.length * THINK_PHOTO_POINTS)}.${answer ? ` ${answer}` : ""}`}
      shareText={(href) => thinkDailyShare(day, results, href)}
      freeHref="/think-like-atlas"
      now={now}
    >
      <PhotoList results={results} units={units} />
    </DailyRunResult>
  );
}

function Finished({
  results,
  best,
  newBest,
  units,
  challenge,
  onAgain,
}: {
  results: readonly ThinkRound[];
  best: number;
  newBest: boolean;
  units: Units;
  /** The friend's challenge this game answered, if it was one. */
  challenge: ThinkChallenge | null;
  onAgain: () => void;
}) {
  const none = results.length === 0;
  const { total } = thinkTotals(results);
  const answer = thinkAnswerTotalLine(results);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm text-gold">Think like Atlas</p>
      <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
        {none ? "No photos to play yet" : `${formatPoints(total)} points`}
      </h1>
      {!none && (
        <>
          <p className="mt-4 text-lg text-chalk-dim">
            {`Out of ${formatPoints(results.length * THINK_PHOTO_POINTS)}. `}
            {challenge
              ? ""
              : newBest
                ? "That's your new best!"
                : best > 0
                  ? `Your best is ${formatPoints(best)}.`
                  : ""}
          </p>
          {challenge && (
            <p className="mt-2 text-chalk" data-testid="think-challenge-line">
              {thinkChallengeLine(results, challenge)}
            </p>
          )}
          {answer && (
            <p className="mt-2 text-chalk" data-testid="think-final">
              {answer}
            </p>
          )}
          <PhotoList results={results} units={units} friend={challenge} />
        </>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-4">
        {!none && (
          <button
            type="button"
            onClick={onAgain}
            className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
          >
            {challenge ? "Play a fresh game" : "Play again"}
          </button>
        )}
        {results.length === THINK_PHOTOS && (
          <ChallengeButton results={results} units={units} answering={challenge} />
        )}
        <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
          Back to the main game
        </Link>
      </div>
    </main>
  );
}

/**
 * Challenge a friend from a whole free game (src/lib/game/thinkChallenge.ts): a link to the same
 * five photos with how far your pin landed from Atlas's on each. Answering a challenge, it sends
 * one back, with the head-to-head picture beside it.
 */
function ChallengeButton({
  results,
  units,
  answering,
}: {
  results: readonly ThinkRound[];
  units: Units;
  answering: ThinkChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () => thinkChallengeText(results, window.location.href, answering ?? undefined);
  async function send() {
    setSent(CHALLENGE_NOTE[await sendShare(text(), navigator)]);
  }
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex flex-wrap gap-x-3 gap-y-2">
        <button
          type="button"
          onClick={send}
          className="rounded-full border-2 border-gold px-5 py-2.5 font-semibold text-gold transition hover:bg-gold/10"
        >
          {answering ? "Send yours back" : "Challenge a friend"}
        </button>
        {answering && (
          <HeadToHeadButton
            headToHead={thinkHeadToHead(results, answering, window.location.href, units)}
            replyText={text}
            onNote={setSent}
          />
        )}
      </span>
      <span role="status" className={sent ? "mt-1 text-xs text-chalk-dim" : "sr-only"}>
        {sent}
      </span>
    </span>
  );
}
