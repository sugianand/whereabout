"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { isShortcut } from "@/lib/controls";
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  EQUATOR_PHOTOS,
  LAT_BANDS,
  LAT_NAME,
  dealEquator,
  equatorAtlasLine,
  equatorReducer,
  equatorTotals,
  equatorTruthLine,
  equatorVerdict,
  formatLat,
  initialEquator,
  judgeEquator,
  latSpan,
  latStripPos,
  latStripSegments,
  loadBestEquator,
  rememberEquator,
  type EquatorMap,
  type EquatorResult,
  type LatBand,
} from "@/lib/game/equator";
import {
  dailyEquatorOrder,
  equatorCall,
  equatorDailyShare,
  equatorDayResults,
  equatorResume,
  loadEquatorDay,
  rememberEquatorDay,
  type EquatorDayCall,
} from "@/lib/game/equatorDaily";
import {
  EQUATOR_CHALLENGE_PARAM,
  equatorChallengeLine,
  equatorChallengeScore,
  equatorChallengeText,
  equatorFriendCall,
  equatorFriendWords,
  equatorHeadToHead,
  parseEquatorChallenge,
  type EquatorChallenge,
} from "@/lib/game/equatorChallenge";
import {
  dealLatPractice,
  keepLatCall,
  latBandWords,
  latPractice,
  loadLatCalls,
  type LatPractice,
} from "@/lib/game/latSense";
import { placeholderUrl, sources } from "@/lib/photoSources";
import { sendShare, type ShareOutcome } from "@/lib/share";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import { HeadToHeadButton } from "./HeadToHeadButton";

type EquatorProps = {
  deck: Deck;
  /** Each dealable photo's latitude, and Atlas's pin's (`bundledEquator`). */
  equator: EquatorMap;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that picks each game's seed. */
  random?: () => number;
  /**
   * Today's game (src/lib/game/equatorDaily.ts): the day's six photos, one try a day, picked back
   * up after a reload at the first photo not yet called.
   */
  daily?: boolean;
  /**
   * A practice game (src/lib/game/latSense.ts): three photos from the band you miss most and three
   * from the one you call it instead, dealt from the calls this browser keeps. Never a best.
   */
  practice?: boolean;
  /** For tests: the clock that picks today's game. */
  now?: () => Date;
};

/** 1 to 4 name the bands in the order the buttons show them, from the equator outward. */
const KEY_BAND: Record<string, LatBand> = Object.fromEntries(
  LAT_BANDS.map((band, i) => [String(i + 1), band]),
);

/** Why a challenge link was set aside for a fresh game. */
export const EQUATOR_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh game instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh game, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(EQUATOR_CHALLENGE_PARAM)) return;
  url.searchParams.delete(EQUATOR_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it plays these six photos, in the same order.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

/**
 * How far from the equator? (src/lib/game/equator.ts): one photo and four bands of latitude, from
 * the tropics to the high latitudes. Call how far from the equator the spot is by tapping a band or
 * pressing 1 to 4; the answer lights the spot's own band, with your call and Atlas's pin on it.
 * Six photos a game.
 */
export default function Equator({
  deck,
  equator,
  loadRecords,
  random,
  daily = false,
  practice = false,
  now,
}: EquatorProps) {
  const [state, dispatch] = useReducer(equatorReducer, initialEquator);
  const [best, setBest] = useState(0);
  const [bestBeforeGame, setBestBeforeGame] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // The day today's game was dealt for, kept when the clock passes midnight mid-game, and the
  // calls kept for it so far.
  const [day, setDay] = useState<string | null>(null);
  const dayCalls = useRef<EquatorDayCall[]>([]);
  // A friend's challenge this game answers (src/lib/game/equatorChallenge.ts): their six photos
  // and their band on each, shown once you have made your own call.
  const [challenge, setChallenge] = useState<EquatorChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // A practice game's two bands, as it was dealt.
  const [practising, setPractising] = useState<LatPractice | null>(null);

  /** Deal a game; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        const order = dailyEquatorOrder(equator, today);
        const kept = equatorResume(order, loadEquatorDay(today)?.calls, equator);
        dayCalls.current = kept;
        setDay(today);
        dispatch({ type: "start", order, from: equatorDayResults(kept) });
        return;
      }
      if (practice) {
        // Dealt from what this browser keeps now, so a game after a practice one follows it.
        const bands = latPractice(loadLatCalls());
        const seed = Math.floor((random ?? Math.random)() * 2 ** 32);
        setPractising(bands);
        dispatch({ type: "start", order: bands ? dealLatPractice(equator, bands, seed) : [] });
        return;
      }
      const stored = loadBestEquator();
      setBest(stored);
      setBestBeforeGame(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(EQUATOR_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseEquatorChallenge(value, equator);
      setNotice(linked && !linked.ok ? EQUATOR_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        dispatch({ type: "start", order: linked.challenge.ids });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      const seed = Math.floor((random ?? Math.random)() * 2 ** 32);
      dispatch({ type: "start", order: dealEquator(equator, seed) });
    },
    [equator, random, daily, practice, now],
  );

  // The game is dealt in the browser after hydration, never at build time.
  useEffect(() => {
    const id = requestAnimationFrame(() => start(true));
    return () => cancelAnimationFrame(id);
  }, [start]);

  const load = useCallback(
    (ids: string[]) => (loadRecords ? loadRecords(ids) : fetchRecords(deck, ids)),
    [deck, loadRecords],
  );

  // The photo being called (or just answered) and the one after it.
  const playing = state.phase === "picking" || state.phase === "answered" ? state : null;
  const index = playing ? playing.results.length - (playing.phase === "answered" ? 1 : 0) : 0;
  // A finished day read back after a reload wants every photo's record, to name its places.
  const wanted = useMemo(
    () =>
      playing
        ? playing.order.slice(index, index + 2)
        : state.phase === "done" && daily
          ? state.results.map((r) => r.id)
          : [],
    [playing, index, state, daily],
  );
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

  const record = playing ? records.get(playing.order[index]) : undefined;
  const upcoming = playing ? records.get(playing.order[index + 1] ?? "") : undefined;

  // Warm the cache with the next photo while the player reads the answer.
  useEffect(() => {
    if (upcoming) new Image().src = sources(upcoming.photo).src;
  }, [upcoming]);

  const ready = state.phase === "picking" && record !== undefined;

  const choose = useCallback(
    (band: LatBand) => {
      if (state.phase !== "picking" || !record) return;
      const entry = equator[record.photo.id];
      if (!entry) return;
      const action = { type: "picked", band, entry } as const;
      // Every call feeds Your sense of latitude on Your map, kept once as it is made.
      keepLatCall(judgeEquator(record.photo.id, band, entry));
      // Today's calls are kept the moment each is made, so a reload can't take one back.
      if (day) {
        dayCalls.current = [...dayCalls.current, equatorCall(record.photo.id, band, entry)];
        rememberEquatorDay(day, dayCalls.current);
        dispatch(action);
        return;
      }
      const after = equatorReducer(state, action);
      // Only a whole game counts as a best, and never a friend's challenge: its photos may have
      // been seen before, so it is played for the friend only.
      if (
        after.phase === "answered" &&
        after.results.length === after.order.length &&
        !challenge &&
        !practice
      ) {
        setBest(rememberEquator(equatorTotals(after.results).right, after.results.length));
      }
      dispatch(action);
    },
    [state, record, equator, day, challenge, practice],
  );

  // 1 to 4 make the call from the keyboard.
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      const band = KEY_BAND[e.key];
      if (!band || !isShortcut(e)) return;
      e.preventDefault();
      choose(band);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, choose]);

  if (state.phase === "done" && day && state.results.length > 0) {
    return <DayResult day={day} results={state.results} records={records} now={now} />;
  }

  if (state.phase === "done") {
    return (
      <EquatorSummary
        results={state.results}
        records={records}
        best={best}
        newBest={!challenge && !practice && equatorTotals(state.results).right > bestBeforeGame}
        equator={equator}
        challenge={challenge}
        practice={practice ? practising : undefined}
        onAgain={() => start()}
      />
    );
  }

  const results = playing?.results ?? [];
  const totals = equatorTotals(results);
  const answered = state.phase === "answered" ? results[results.length - 1] : null;
  const last = playing !== null && results.length === playing.order.length;

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "picking"}
    >
      <h1 className="sr-only">{`Whereabout: How far from the equator?${daily ? ", today" : practice ? ", practice" : ""}, photo ${index + 1} of ${EQUATOR_PHOTOS}`}</h1>

      <header className="wb-bar flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">
            {daily
              ? "Today's How far from the equator?"
              : challenge
                ? `A friend's challenge: ${equatorChallengeScore(challenge, equator)} of ${EQUATOR_PHOTOS} to beat.`
                : practising
                  ? `Practice: ${latBandWords(practising.missed)} or ${latBandWords(practising.instead)}?`
                  : "How far from the equator? Call the latitude."}
          </p>
          <p className="text-sm text-chalk-dim" aria-live="polite">
            {`Photo ${Math.min(index + 1, EQUATOR_PHOTOS)} of ${EQUATOR_PHOTOS}`}
          </p>
          <Link
            href={daily || practice ? "/equator" : "/equator/daily"}
            className="text-sm text-gold underline underline-offset-2 hover:brightness-110"
          >
            {daily || practice ? "Free games" : "Today's game"}
          </Link>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          <GamesMenu screen="equator" streakHref="/streak" />
          <ControlsHelp screen="equator" />
          <dl className="text-right">
            <dt className="text-sm text-chalk-dim">Score</dt>
            <dd className="font-sign tabular text-3xl font-bold leading-none">{totals.right}</dd>
            {!daily && !practice && (
              <div className="mt-1 flex justify-end gap-1.5 text-sm text-chalk-dim">
                <dt>Best</dt>
                <dd className="tabular">{best}</dd>
              </div>
            )}
          </dl>
        </div>
      </header>

      <EquatorPhoto record={record} answered={answered} />

      {!answered && (
        <div
          role="group"
          aria-label="How far from the equator"
          className="grid grid-cols-2 gap-2 px-2 pb-3 md:mx-auto md:w-full md:max-w-3xl md:grid-cols-4 md:gap-3 md:pb-6"
        >
          {LAT_BANDS.map((band, i) => (
            <button
              key={band}
              type="button"
              onClick={() => choose(band)}
              disabled={!ready}
              data-testid={`lat-${i + 1}`}
              data-band={band}
              aria-keyshortcuts={String(i + 1)}
              className="flex min-w-0 flex-col items-center rounded-2xl bg-gold px-1 py-2 text-ocean-deep transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60 md:py-3"
            >
              <span className="font-sign text-lg font-extrabold leading-tight md:text-xl">
                {LAT_NAME[band]}
              </span>{" "}
              <span className="text-xs leading-tight">{latSpan(band)}</span>
            </button>
          ))}
        </div>
      )}

      {notice && state.phase === "picking" && results.length === 0 && (
        <p role="status" className="px-4 pb-2 text-center text-sm text-chalk-dim">
          {notice}
        </p>
      )}

      {error && (
        <p role="alert" className="absolute inset-x-4 bottom-4 text-center text-sm text-flare">
          {error}
        </p>
      )}

      {answered && record && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 md:p-6">
          <EquatorCard
            key={results.length}
            result={answered}
            place={record.photo.place}
            atlasTally={[totals.atlasRight, totals.atlasPlayed]}
            friend={
              challenge
                ? {
                    call: equatorFriendCall(challenge, results.length - 1, equator),
                    right: equatorChallengeScore(challenge, equator, results.length),
                    played: results.length,
                  }
                : null
            }
            onNext={() => dispatch({ type: "next" })}
            nextLabel={last ? "See the results" : "Next photo"}
          />
        </div>
      )}
    </main>
  );
}

function EquatorPhoto({
  record,
  answered,
}: {
  record: GameRecord | undefined;
  answered: EquatorResult | null;
}) {
  const photo = record?.photo;
  const src = photo ? sources(photo) : null;
  const blur = photo ? placeholderUrl(photo.imageUrl) : null;
  const ring =
    answered === null ? "border-graticule" : answered.correct ? "border-sonar" : "border-flare";
  return (
    <div className="relative min-h-0 flex-1 px-2 pb-2 md:px-6">
      <div
        className={`wb-night relative h-full w-full overflow-hidden rounded-2xl border-2 bg-graticule/40 ${ring}`}
        data-testid="lat-photo"
        data-photo={photo?.id}
        style={blur ? { backgroundImage: `url(${blur})`, backgroundSize: "cover" } : undefined}
      >
        {src && (
          // Wikimedia thumbnails, already sized; next/image can't optimise a static export.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={photo!.id}
            src={src.src}
            srcSet={src.srcSet}
            sizes="100vw"
            alt="The photo"
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
        {photo && (
          <a
            href={photo.credit.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className={`absolute right-2 top-1 max-w-[60%] truncate text-[11px] text-chalk-dim underline decoration-graticule underline-offset-2 hover:text-chalk ${answered ? "" : "hidden md:block"}`}
          >
            Photo: {photo.credit.author}, {photo.credit.license}
          </a>
        )}
      </div>
    </div>
  );
}

/**
 * The four bands in a row from the equator outward, the spot's own lit, with your call and
 * Atlas's marked under theirs in words, so it reads without colour.
 */
export function LatBandRow({
  result,
  friend = null,
}: {
  result: EquatorResult;
  /** On a friend's challenge: the band they called this photo. */
  friend?: LatBand | null;
}) {
  return (
    <ol
      aria-label="From the equator outward"
      className="mt-3 grid grid-cols-4 gap-1"
      data-testid="lat-band"
    >
      {LAT_BANDS.map((band) => {
        const here = band === result.truth;
        const marks = [
          result.picked === band ? "You" : null,
          result.atlas === band ? "Atlas" : null,
          friend === band ? "Friend" : null,
        ].filter((m): m is string => m !== null);
        return (
          <li
            key={band}
            data-band={band}
            aria-current={here ? "location" : undefined}
            className="flex min-w-0 flex-col items-center"
          >
            <span
              className={`flex min-h-9 w-full items-center justify-center break-words rounded-md px-0.5 py-1 text-center text-[11px] font-semibold leading-tight sm:text-xs ${here ? "bg-gold text-ocean-deep" : "border border-graticule text-chalk-dim"}`}
            >
              {LAT_NAME[band]}
            </span>
            <span className="mt-0.5 h-4 text-center text-[11px] leading-4 text-chalk">
              {here ? "Here" : ""}
            </span>
            {marks.length > 0 && (
              <span className="text-center text-[11px] leading-tight text-chalk-dim">
                {marks.join(" · ")}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * The answer drawn from pole to pole: the bands cut at their edges, the spot's own band lit on
 * both sides of the equator, the photo's latitude above the line and Atlas's pin's below it, so how
 * far off a call was reads at a glance. The card says both latitudes in words, so this is hidden
 * from screen readers.
 */
export function LatStrip({ result }: { result: EquatorResult }) {
  const pct = (x: number) => `${x * 100}%`;
  // Keep a mark's pill inside the card when the spot is near a pole.
  const at = (lat: number) => pct(Math.min(0.94, Math.max(0.06, latStripPos(lat))));
  return (
    <div className="mt-3" aria-hidden="true" data-testid="lat-strip">
      <div className="relative h-14">
        <span
          data-testid="lat-strip-photo"
          className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-1.5 py-px text-[11px] font-semibold text-ocean-deep"
          style={{ left: at(result.lat) }}
        >
          Photo
        </span>
        <div className="absolute inset-x-0 top-1/2 flex h-3 -translate-y-1/2 overflow-hidden rounded-full">
          {latStripSegments().map((s, i) => (
            <span
              key={i}
              data-band={s.band}
              className={`h-full border-graticule ${i > 0 ? "border-l" : ""} ${s.band === result.truth ? "bg-gold/70" : i % 2 ? "bg-chalk/10" : "bg-chalk/20"}`}
              style={{ width: pct(s.to - s.from) }}
            />
          ))}
        </div>
        <span
          className="absolute top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-gold"
          style={{ left: pct(latStripPos(result.lat)) }}
        />
        {result.atlasLat !== null && (
          <>
            <span
              className="absolute top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-chalk"
              style={{ left: pct(latStripPos(result.atlasLat)) }}
            />
            <span
              data-testid="lat-strip-atlas"
              className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-chalk px-1.5 py-px text-[11px] font-semibold text-ocean-deep"
              style={{ left: at(result.atlasLat) }}
            >
              Atlas
            </span>
          </>
        )}
      </div>
      <div className="flex justify-between text-xs text-chalk-dim">
        <span>South Pole</span>
        <span>Equator</span>
        <span>North Pole</span>
      </div>
    </div>
  );
}

function EquatorCard({
  result,
  place,
  atlasTally,
  friend,
  onNext,
  nextLabel,
}: {
  result: EquatorResult;
  place: string;
  atlasTally: readonly [number, number];
  /** On a friend's challenge: their band on this photo and their score so far. */
  friend: {
    call: { band: LatBand; correct: boolean } | null;
    right: number;
    played: number;
  } | null;
  onNext: () => void;
  nextLabel: string;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  const [atlasRight, played] = atlasTally;
  return (
    <section
      aria-labelledby="lat-verdict"
      className="pointer-events-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-5"
    >
      <h2
        id="lat-verdict"
        className={`font-sign text-3xl font-extrabold leading-tight ${result.correct ? "text-sonar" : "text-flare"}`}
      >
        {result.correct ? "Correct" : "Wrong"}
      </h2>
      <p className="mt-1 text-chalk">{equatorTruthLine(result)}</p>
      <p className="text-sm text-chalk-dim">{place}</p>
      <LatBandRow result={result} friend={friend?.call?.band ?? null} />
      <LatStrip result={result} />
      <p className="mt-2 text-sm text-chalk-dim">
        {`${equatorAtlasLine(result)} Atlas this game: ${atlasRight} of ${played}.`}
      </p>
      {friend?.call && (
        <p className="text-sm text-chalk-dim" data-testid="lat-friend">
          {`${equatorFriendWords(friend.call)} Your friend so far: ${friend.right} of ${friend.played}.`}
        </p>
      )}
      <button
        ref={nextRef}
        type="button"
        onClick={onNext}
        className="mt-3 rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
      >
        {nextLabel}
      </button>
    </section>
  );
}

function EquatorSummary({
  results,
  records,
  best,
  newBest,
  equator,
  challenge,
  practice,
  onAgain,
}: {
  results: readonly EquatorResult[];
  records: ReadonlyMap<string, GameRecord>;
  best: number;
  newBest: boolean;
  equator: EquatorMap;
  /** The friend's challenge this game answered, if it was one. */
  challenge: EquatorChallenge | null;
  /** A practice game's two bands, or null when there was nothing to practise; unset otherwise. */
  practice?: LatPractice | null;
  onAgain: () => void;
}) {
  const none = results.length === 0;
  const { right, atlasRight, atlasPlayed } = equatorTotals(results);
  const againRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    againRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm text-gold">
        {practice ? "How far from the equator?, practice" : "How far from the equator?"}
      </p>
      <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
        {none
          ? practice === null
            ? "Nothing to practise yet"
            : "No photos to play yet"
          : `${right} of ${results.length}`}
      </h1>
      {none ? (
        <p className="mt-4 text-lg text-chalk-dim">
          {practice === null
            ? "A practice game is dealt from the band you miss most. Miss a call in How far from the equator? first."
            : practice
              ? `There aren't enough photos from ${latBandWords(practice.missed)} and ${latBandWords(practice.instead)} to deal a practice game.`
              : "How far from the equator? needs photos from at least two bands of latitude to deal a game."}
        </p>
      ) : (
        <>
          <p className="mt-4 text-lg text-chalk">
            {`${equatorVerdict(right, atlasRight)} Atlas pinned ${atlasPlayed} of the ${results.length} photos.`}
          </p>
          {challenge ? (
            <p className="mt-1 text-chalk" data-testid="lat-challenge-line">
              {equatorChallengeLine(results, challenge, equator)}
            </p>
          ) : practice ? (
            <p className="mt-1 text-chalk-dim">
              {`A practice game of photos from ${latBandWords(practice.missed)} and ${latBandWords(practice.instead)}: it never counts as a best.`}
            </p>
          ) : (
            <p className="mt-1 text-chalk-dim">
              {newBest ? "That's your new best!" : `Your best is ${best} of ${EQUATOR_PHOTOS}.`}
            </p>
          )}
          <EquatorRows results={results} records={records} friend={challenge} equator={equator} />
        </>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-4">
        {!none && (
          <button
            ref={againRef}
            type="button"
            onClick={onAgain}
            className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
          >
            {challenge ? "Play a fresh game" : "Play again"}
          </button>
        )}
        {results.length === EQUATOR_PHOTOS && practice === undefined && (
          <ChallengeButton results={results} equator={equator} answering={challenge} />
        )}
        {none && practice !== undefined && (
          <Link
            href="/equator"
            className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
          >
            Play How far from the equator?
          </Link>
        )}
        <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
          Back to the main game
        </Link>
      </div>
    </main>
  );
}

/**
 * Challenge a friend from a whole free game (src/lib/game/equatorChallenge.ts): a link to the same
 * six photos with your band on each. Answering a challenge, it sends one back, with the
 * head-to-head picture beside it.
 */
function ChallengeButton({
  results,
  equator,
  answering,
}: {
  results: readonly EquatorResult[];
  equator: EquatorMap;
  answering: EquatorChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () =>
    equatorChallengeText(results, window.location.href, equator, answering ?? undefined);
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
            headToHead={equatorHeadToHead(results, answering, equator, window.location.href)}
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

/** Each photo's call, in order: where it was, its latitude, your call and Atlas's. */
function EquatorRows({
  results,
  records,
  friend = null,
  equator,
}: {
  results: readonly EquatorResult[];
  records: ReadonlyMap<string, GameRecord>;
  /** On a friend's challenge: their calls, listed beside yours (judged against `equator`). */
  friend?: EquatorChallenge | null;
  equator?: EquatorMap;
}) {
  return (
    <ol className="mt-6 space-y-2" aria-label="Your calls">
      {results.map((r, i) => (
        <li
          key={r.id}
          className="rounded-xl border border-graticule/70 px-3 py-2 text-sm"
          data-testid="lat-row"
        >
          <span className="block text-chalk">
            {records.get(r.id)?.photo.place ?? `Photo ${i + 1}`}
          </span>
          <span className="block text-chalk-dim">
            {`${formatLat(r.lat)}. You: ${LAT_NAME[r.picked]} ${r.correct ? "✓" : "✗"}. Atlas: ${r.atlas === null ? "no pin" : `${LAT_NAME[r.atlas]} ${r.atlas === r.truth ? "✓" : "✗"}`}`}
            {friend && equator && friendRowPart(friend, i, equator)}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** ". Friend: Tropics ✓", the sender's call on a row of a challenge's end screen. */
function friendRowPart(c: EquatorChallenge, i: number, equator: EquatorMap): string {
  const call = equatorFriendCall(c, i, equator);
  return call ? `. Friend: ${LAT_NAME[call.band]} ${call.correct ? "✓" : "✗"}` : "";
}

/** Today's How far from the equator? once its last photo is called, on this visit or an earlier one. */
function DayResult({
  day,
  results,
  records,
  now,
}: {
  day: string;
  results: readonly EquatorResult[];
  records: ReadonlyMap<string, GameRecord>;
  now?: () => Date;
}) {
  const { right, atlasRight, atlasPlayed } = equatorTotals(results);
  return (
    <DailyRunResult
      game="How far from the equator?"
      day={day}
      unit="game"
      headline={`${right} of ${results.length} right`}
      summary={`${equatorVerdict(right, atlasRight)} Atlas pinned ${atlasPlayed} of the ${results.length} photos.`}
      shareText={(href) => equatorDailyShare(day, results, href)}
      freeHref="/equator"
      now={now}
    >
      <EquatorRows results={results} records={records} />
    </DailyRunResult>
  );
}
