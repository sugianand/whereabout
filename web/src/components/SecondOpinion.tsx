"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { ROUND_KEYS, isShortcut } from "@/lib/controls";
import { seededShuffle } from "@/lib/game/daily";
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  SECOND_CHALLENGE_PARAM,
  parseSecondChallenge,
  secondChallengeLine,
  secondChallengeScore,
  secondChallengeText,
  secondFriendPin,
  secondFriendWords,
  secondHeadToHead,
  type SecondChallenge,
} from "@/lib/game/secondChallenge";
import {
  dailySecondOrder,
  loadSecondDay,
  rememberSecondDay,
  secondDailyShare,
  secondResume,
} from "@/lib/game/secondDaily";
import {
  SECOND_PHOTOS,
  SECOND_PHOTO_POINTS,
  atlasPick,
  atlasPickLine,
  helped,
  hurt,
  initialSecond,
  loadBestSecond,
  rememberSecond,
  rememberSecondSharp,
  sharpMoves,
  secondAtlasLine,
  secondMovedLine,
  secondReducer,
  secondTotals,
  secondVerdict,
  secondVerdictLine,
  secondYouLine,
  type SecondAction,
  type SecondRound,
} from "@/lib/game/secondOpinion";
import { recordSecondOverrule } from "@/lib/game/secondOverrule";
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

/** The key that keeps Atlas's pin, from anywhere on the screen. */
export const KEEP_KEY = "k";

/** Why a challenge link was set aside for a fresh game. */
export const SECOND_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh game instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh game, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(SECOND_CHALLENGE_PARAM)) return;
  url.searchParams.delete(SECOND_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it plays these five photos, in the same order.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

type SecondOpinionProps = {
  deck: Deck;
  /** The photos Atlas pinned (`bundledSecondIds`). */
  ids: readonly string[];
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that shuffles each game. */
  random?: () => number;
  /**
   * Today's game (src/lib/game/secondDaily.ts): the day's five photos, one try a day, picked back
   * up after a reload at the first photo not yet played.
   */
  daily?: boolean;
  /** For tests: the clock that picks today's game. */
  now?: () => Date;
};

/**
 * Second opinion (src/lib/game/secondOpinion.ts): five photos Atlas pinned, its pin on the globe
 * from the start. Keep it, or drop your own; each pin scores by its distance to the real place,
 * against Atlas's.
 */
export default function SecondOpinion({
  deck,
  ids,
  loadRecords,
  random,
  daily = false,
  now,
}: SecondOpinionProps) {
  const [state, dispatch] = useReducer(secondReducer, initialSecond);
  const [best, setBest] = useState(0);
  // The best before this game, so the end screen can say when it was beaten.
  const [bestBefore, setBestBefore] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const units = useUnits();
  // The day today's game was dealt for, kept when the clock passes midnight mid-game.
  const [day, setDay] = useState<string | null>(null);
  // A friend's challenge this game answers (src/lib/game/secondChallenge.ts): their five photos,
  // and whether they kept Atlas's pin and how far theirs landed on each, shown once you've answered.
  const [challenge, setChallenge] = useState<SecondChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Deal a game; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        const order = dailySecondOrder(ids, today);
        setDay(today);
        dispatch({
          type: "start",
          order,
          from: secondResume(order, loadSecondDay(today)?.results),
        });
        return;
      }
      const stored = loadBestSecond();
      setBest(stored);
      setBestBefore(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(SECOND_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseSecondChallenge(value, ids);
      setNotice(linked && !linked.ok ? SECOND_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        dispatch({ type: "start", order: linked.challenge.ids });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      const seed = Math.floor((random ?? Math.random)() * 2 ** 32);
      dispatch({ type: "start", order: seededShuffle([...ids], seed).slice(0, SECOND_PHOTOS) });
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

  const answer = useCallback(
    (type: "keep" | "guess") => {
      // Every photo dealt was pinned by Atlas; a record without a pin can't be scored.
      if (!guessing || !current?.atlas) return;
      if (type === "guess" && !guessing.pin) return;
      const action: SecondAction = { type, atlas: current.atlas, truth: current.photo };
      const after = secondReducer(guessing, action);
      if (after.phase === "answered") {
        // Today's photos are kept the moment each one ends, so a reload can't take an answer back.
        if (day) rememberSecondDay(day, after.results);
        // Every photo counts once toward when to overrule on Your map, in any game.
        recordSecondOverrule(after.round, current.photo.country, atlasPick(current.atlas)?.p ?? 0);
      }
      dispatch(action);
    },
    [current, day, guessing],
  );

  const next = useCallback(() => {
    const after = secondReducer(state, { type: "next" });
    // Today's game is played once for the day, apart from the free games' best, and a friend's
    // challenge never counts as one: its photos were picked by someone who had seen them.
    if (after.phase === "finished" && !day && !challenge) {
      setBest(rememberSecond(secondTotals(after.results).you));
      rememberSecondSharp(sharpMoves(after.results));
    }
    dispatch({ type: "next" });
  }, [challenge, day, state]);

  // K keeps Atlas's pin and G guesses with yours, from anywhere on the screen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return;
      const key = e.key.toLowerCase();
      if (key !== KEEP_KEY && key !== ROUND_KEYS.guess) return;
      e.preventDefault();
      answer(key === KEEP_KEY ? "keep" : "guess");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer]);

  const reveal = useMemo<RevealView | null>(() => {
    if (!answered || !current) return null;
    const { at, atlas, kept } = answered.round;
    return {
      truth: current.photo,
      belief: current.atlas?.belief,
      // A kept pin is Atlas's own, so only Atlas's arc is drawn.
      guesses: kept
        ? [{ actor: "atlas", at: atlas }]
        : [
            { actor: "player", at },
            { actor: "atlas", at: atlas },
          ],
    };
  }, [answered, current]);

  if (state.phase === "finished" && day && state.results.length > 0) {
    return <DayResult day={day} results={state.results} units={units} now={now} />;
  }

  if (state.phase === "finished") {
    const { you } = secondTotals(state.results);
    return (
      <Finished
        results={state.results}
        best={best}
        newBest={!challenge && you > bestBefore}
        units={units}
        challenge={challenge}
        onAgain={() => start()}
      />
    );
  }

  const results = playing?.results ?? [];
  const of = playing?.order.length ?? SECOND_PHOTOS;
  const totals = secondTotals(results);
  // The player's own pin: on the answer, only one they moved; a kept pin is drawn as Atlas's.
  const pin = guessing?.pin ?? (answered && !answered.round.kept ? answered.round.at : null);
  const atlasPin = guessing && current?.atlas ? current.atlas : null;

  return (
    <main
      className="wb-stage wb-score-versus relative h-dvh w-full overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "guessing"}
      data-photo={current?.photo.id}
    >
      <h1 className="sr-only">{`Whereabout: Second opinion${daily ? ", today" : ""}, photo ${(playing?.index ?? 0) + 1} of ${of}`}</h1>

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
            {`Second opinion${daily ? ", today" : ""}: photo ${(playing?.index ?? 0) + 1} of ${of}`}
          </p>
          <p className="text-sm text-chalk-dim" data-testid="second-pick">
            {current?.atlas ? atlasPickLine(current.atlas) : "Atlas pins first."}
          </p>
          {challenge && (
            <p className="text-sm text-chalk-dim" data-testid="second-challenge">
              {`A friend's challenge: ${formatPoints(secondChallengeScore(challenge))} to beat`}
            </p>
          )}
          <div className="pointer-events-auto mt-2 flex items-center gap-2">
            <GamesMenu screen="second-opinion" streakHref="/streak" />
            <ControlsHelp screen="second-opinion" />
            <Link
              href={daily ? "/second-opinion" : "/second-opinion/daily"}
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
              data-testid="second-score"
            >
              {formatPoints(totals.you)}
            </dd>
          </dl>
          <dl className="mt-1 text-sm text-chalk-dim">
            <div className="flex justify-end gap-1.5">
              <dt>Atlas</dt>
              <dd className="tabular text-sonar" data-testid="second-atlas-score">
                {formatPoints(totals.atlas)}
              </dd>
            </div>
            {challenge && (
              <div className="flex justify-end gap-1.5">
                <dt>Friend</dt>
                <dd className="tabular text-flare" data-testid="second-friend-score">
                  {formatPoints(secondChallengeScore(challenge, results.length))}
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
            atlasPin={atlasPin}
            onPinChange={onPinChange}
            disabled={!guessing || !current}
            reveal={reveal}
            className="h-full"
          />
        </div>
        {!answered && (
          <div className="wb-guess-bar">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => answer("guess")}
                disabled={!guessing?.pin || !current}
                aria-keyshortcuts="G"
                className="min-w-0 flex-1 rounded-full bg-flare px-4 py-3 font-semibold text-ocean-deep transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:bg-chalk/15 disabled:text-chalk-dim"
              >
                {guessing?.pin ? "Guess with your pin" : "Or drop your own pin"}
              </button>
              <button
                type="button"
                onClick={() => answer("keep")}
                disabled={!guessing || !current?.atlas}
                aria-keyshortcuts="K"
                className="shrink-0 rounded-full border-2 border-sonar px-4 py-2.5 font-semibold text-sonar transition enabled:hover:bg-sonar/10 disabled:cursor-not-allowed disabled:border-chalk/15 disabled:text-chalk-dim"
              >
                Keep Atlas&apos;s pin
              </button>
            </div>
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
          <AnswerCard
            key={answered.index}
            round={answered.round}
            record={current}
            units={units}
            friend={challenge ? secondFriendPin(challenge, answered.index) : null}
            last={answered.index + 1 >= answered.order.length}
            onNext={next}
          />
        </div>
      )}
    </main>
  );
}

/** The verdict's colour: gold when your pin helped, flare when it hurt, dim when level. */
function verdictTone(r: SecondRound): string {
  if (helped(r)) return "text-gold";
  if (hurt(r)) return "text-flare";
  return "text-chalk-dim";
}

function AnswerCard({
  round,
  record,
  units,
  friend,
  last,
  onNext,
}: {
  round: SecondRound;
  record: GameRecord;
  units: Units;
  /** On a friend's challenge: their pin on this photo, shown once you've answered it. */
  friend: { kept: boolean; km: number; score: number } | null;
  last: boolean;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  const { credit, place } = record.photo;
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  const guessed = record.atlas?.guessedPlace;

  return (
    <section
      aria-labelledby="second-answer"
      className="wb-card wb-reveal-card pointer-events-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <p className={`text-sm ${verdictTone(round)}`} data-testid="second-verdict">
          {secondVerdict(round, units)}
        </p>
        <UnitsSwitch />
      </div>
      <h2
        id="second-answer"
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
      <p className="mt-2 text-sm text-chalk" data-testid="second-you">
        {secondYouLine(round, units)}
      </p>
      {!round.kept && (
        <p className="mt-1 text-sm text-chalk-dim" data-testid="second-atlas">
          {secondAtlasLine(round, units)}
        </p>
      )}
      {friend && (
        <p className="mt-1 text-sm text-chalk-dim" data-testid="second-friend">
          <span className="text-flare">Friend</span>
          {`: ${secondFriendWords(friend, round.atlasKm, units)}.`}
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

/** Each photo: whether you kept Atlas's pin or moved it, both distances, and your points. */
function PhotoList({
  results,
  units,
  friend = null,
}: {
  results: readonly SecondRound[];
  units: Units;
  /** On a friend's challenge: their pins, listed under yours. */
  friend?: SecondChallenge | null;
}) {
  return (
    <ol className="mt-6 space-y-2" aria-label="Your photos">
      {results.map((r, i) => {
        const theirs = friend ? secondFriendPin(friend, i) : null;
        return (
          <li key={r.id} className="text-sm" data-testid="second-row">
            <span className="flex items-baseline justify-between gap-4">
              <span className="text-chalk-dim">
                {r.kept
                  ? `Photo ${i + 1}: kept Atlas's pin, ${formatDistance(r.km, units)} away`
                  : `Photo ${i + 1}: yours ${formatDistance(r.km, units)} away, Atlas's ${formatDistance(r.atlasKm, units)}`}
              </span>
              <span className={`tabular shrink-0 font-semibold ${verdictTone(r)}`}>
                {formatPoints(r.score)}
              </span>
            </span>
            {theirs && (
              <span className="flex items-baseline justify-between gap-4">
                <span className="text-chalk-dim">
                  {`Friend: ${theirs.kept ? "kept Atlas's pin" : "moved it"}, ${formatDistance(theirs.km, units)} away`}
                </span>
                <span className="tabular shrink-0 text-flare">{formatPoints(theirs.score)}</span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Today's Second opinion once its last photo is played, on this visit or an earlier one. */
function DayResult({
  day,
  results,
  units,
  now,
}: {
  day: string;
  results: readonly SecondRound[];
  units: Units;
  now?: () => Date;
}) {
  const { you, atlas } = secondTotals(results);
  const moved = secondMovedLine(results);
  return (
    <DailyRunResult
      game="Second opinion"
      day={day}
      unit="game"
      headline={`${formatPoints(you)} points`}
      summary={`Atlas's pins scored ${formatPoints(atlas)}. ${secondVerdictLine(results)}${moved ? ` ${moved}` : ""}`}
      shareText={(href) => secondDailyShare(day, results, href)}
      freeHref="/second-opinion"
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
  results: readonly SecondRound[];
  best: number;
  newBest: boolean;
  units: Units;
  /** The friend's challenge this game answered, if it was one. */
  challenge: SecondChallenge | null;
  onAgain: () => void;
}) {
  const none = results.length === 0;
  const { you, atlas } = secondTotals(results);
  const moved = secondMovedLine(results);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm text-gold">Second opinion</p>
      <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
        {none ? "No photos to play yet" : `${formatPoints(you)} points`}
      </h1>
      {!none && (
        <>
          <p className="mt-4 text-lg text-chalk-dim">
            {`Out of ${formatPoints(results.length * SECOND_PHOTO_POINTS)}. `}
            {challenge
              ? ""
              : newBest
                ? "That's your new best!"
                : best > 0
                  ? `Your best is ${formatPoints(best)}.`
                  : ""}
          </p>
          {challenge && (
            <p className="mt-2 text-chalk" data-testid="second-challenge-line">
              {secondChallengeLine(results, challenge)}
            </p>
          )}
          <p className="mt-2 text-chalk" data-testid="second-final">
            {`Atlas's pins scored ${formatPoints(atlas)}. ${secondVerdictLine(results)}`}
          </p>
          {moved && (
            <p className="mt-1 text-chalk-dim" data-testid="second-moved">
              {moved}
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
        {results.length === SECOND_PHOTOS && (
          <ChallengeButton results={results} answering={challenge} />
        )}
        <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
          Back to the main game
        </Link>
      </div>
    </main>
  );
}

/**
 * Challenge a friend from a whole free game (src/lib/game/secondChallenge.ts): a link to the same
 * five photos with whether you kept Atlas's pin and how far yours landed on each. Answering a
 * challenge, it sends one back, with the head-to-head picture beside it.
 */
function ChallengeButton({
  results,
  answering,
}: {
  results: readonly SecondRound[];
  answering: SecondChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () => secondChallengeText(results, window.location.href, answering ?? undefined);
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
            headToHead={secondHeadToHead(results, answering, window.location.href)}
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
