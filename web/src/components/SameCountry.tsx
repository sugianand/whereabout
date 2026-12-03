"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { countryName } from "@/lib/countries";
import { isShortcut } from "@/lib/controls";
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  SAME_PAIRS,
  atlasCountry,
  atlasSameScore,
  dealSamePairs,
  initialSame,
  loadBestSame,
  rememberSame,
  sameReducer,
  sameScore,
  type SameCall,
  type SameResult,
} from "@/lib/game/sameCountry";
import {
  dailySamePairs,
  loadSameDay,
  rememberSameDay,
  sameDailyShare,
  sameDayResults,
  sameResume,
  type SameDayCall,
} from "@/lib/game/sameDaily";
import { placeholderUrl, sources } from "@/lib/photoSources";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";

type SameCountryProps = {
  deck: Deck;
  /** Photo id → country for every photo the game can deal (`bundledSameCountries`). */
  countries: Readonly<Record<string, string>>;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that deals each game. */
  random?: () => number;
  /**
   * Today's game (src/lib/game/sameDaily.ts): the day's eight pairs, one try a day, picked back
   * up after a reload at the first pair not yet called.
   */
  daily?: boolean;
  /** For tests: the clock that picks today's game. */
  now?: () => Date;
};

const SIDES = [0, 1] as const;

/** "1 pair", "4 pairs". */
function pairs(n: number): string {
  return `${n} pair${n === 1 ? "" : "s"}`;
}

/** "same country" or "different countries", as a call reads. */
function callWords(call: SameCall): string {
  return call ? "same country" : "different countries";
}

/** What Atlas made of a pair, for the answer card. */
export function sameAtlasLine(result: SameResult): string {
  if (!result.atlas || result.atlasCall === null) return "Atlas named no country for one of these.";
  const [a, b] = result.atlas;
  const read =
    a === b
      ? `Atlas put both in ${countryName(a)}`
      : `Atlas put photo 1 in ${countryName(a)} and photo 2 in ${countryName(b)}`;
  return `${read}, so it called ${callWords(result.atlasCall)}: ${result.atlasCorrect ? "right" : "wrong"}.`;
}

/** Where the pair was really taken, for the answer card. */
export function sameTruthLine(result: SameResult, countries: readonly [string, string]): string {
  return result.same
    ? `Both were taken in ${countryName(countries[0])}.`
    : `Photo 1 was taken in ${countryName(countries[0])}, photo 2 in ${countryName(countries[1])}.`;
}

/**
 * Same country? (src/lib/game/sameCountry.ts): two photos, call whether they were taken in one
 * country or two. Eight pairs a game against Atlas's own reads of the photos.
 */
export default function SameCountry({
  deck,
  countries,
  loadRecords,
  random,
  daily = false,
  now,
}: SameCountryProps) {
  const [state, dispatch] = useReducer(sameReducer, initialSame);
  const [best, setBest] = useState(0);
  // The best before this game, so the end can say when it was beaten.
  const [bestBefore, setBestBefore] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // The day today's game was dealt for, kept when the clock passes midnight mid-game, and the
  // calls kept for it so far.
  const [day, setDay] = useState<string | null>(null);
  const dayCalls = useRef<SameDayCall[]>([]);

  const start = useCallback(() => {
    if (daily) {
      const today = runToday(now?.());
      const dealt = dailySamePairs(countries, today);
      const kept = sameResume(dealt, loadSameDay(today)?.calls, countries);
      dayCalls.current = kept;
      setDay(today);
      dispatch({ type: "start", pairs: dealt, from: sameDayResults(kept) });
      return;
    }
    const stored = loadBestSame();
    setBest(stored);
    setBestBefore(stored);
    dispatch({ type: "start", pairs: dealSamePairs(countries, random ?? Math.random) });
  }, [countries, daily, now, random]);

  // The game is dealt in the browser after hydration, never at build time.
  useEffect(() => {
    const id = requestAnimationFrame(() => start());
    return () => cancelAnimationFrame(id);
  }, [start]);

  const load = useCallback(
    (ids: string[]) => (loadRecords ? loadRecords(ids) : fetchRecords(deck, ids)),
    [deck, loadRecords],
  );

  const playing = state.phase === "calling" || state.phase === "answered" ? state : null;
  // The pair on screen and the one after it, so the next pair opens without waiting.
  const wanted = useMemo(
    () =>
      playing ? playing.pairs.slice(playing.index, playing.index + 2).flatMap((p) => p.ids) : [],
    [playing],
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

  const pair = playing ? playing.pairs[playing.index] : null;
  const recA = pair ? records.get(pair.ids[0]) : undefined;
  const recB = pair ? records.get(pair.ids[1]) : undefined;
  const ready = state.phase === "calling" && recA !== undefined && recB !== undefined;
  const answered = state.phase === "answered" ? state : null;
  const result = answered ? answered.results[answered.index] : null;

  // Warm the cache with the next pair's photos while the player reads the answer.
  const upcoming = playing?.pairs[playing.index + 1];
  useEffect(() => {
    for (const id of upcoming?.ids ?? []) {
      const r = records.get(id);
      if (r) new Image().src = sources(r.photo).src;
    }
  }, [upcoming, records]);

  const call = useCallback(
    (same: SameCall) => {
      if (state.phase !== "calling" || !recA || !recB) return;
      const action = {
        type: "called",
        call: same,
        countries: [recA.photo.country.toUpperCase(), recB.photo.country.toUpperCase()],
        atlas: [atlasCountry(recA.atlas), atlasCountry(recB.atlas)],
      } as const;
      // Today's calls are kept the moment each is made, so a reload can't take one back.
      if (day) {
        const { ids } = state.pairs[state.index];
        dayCalls.current = [
          ...dayCalls.current,
          { ids, countries: action.countries, call: same, atlas: action.atlas },
        ];
        rememberSameDay(day, dayCalls.current);
        dispatch(action);
        return;
      }
      const after = sameReducer(state, action);
      // The best is kept as soon as the last pair is called, so leaving from the answer keeps it.
      if (after.phase === "answered" && after.index === after.pairs.length - 1) {
        setBest(rememberSame(sameScore(after.results), after.pairs.length));
      }
      dispatch(action);
    },
    [state, recA, recB, day],
  );

  // S and D call the pair from the keyboard.
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return;
      const key = e.key.toLowerCase();
      if (key === "s") call(true);
      else if (key === "d") call(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, call]);

  if (state.phase === "finished" && day && state.results.length > 0) {
    return <DayResult day={day} results={state.results} now={now} />;
  }

  if (state.phase === "finished") {
    const none = state.pairs.length === 0;
    const right = sameScore(state.results);
    const whole = state.pairs.length === SAME_PAIRS;
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
        <p className="text-sm text-gold">Same country?</p>
        <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
          {none ? "No photos to play yet" : `${right} of ${pairs(state.pairs.length)} right`}
        </h1>
        {none ? (
          <p className="mt-4 text-lg text-chalk-dim">
            Same country? needs photos Atlas has guessed from at least two countries of a continent.
          </p>
        ) : (
          <>
            <p className="mt-4 text-lg text-chalk" data-testid="same-versus">
              {versusLine(state.results)}
            </p>
            {whole && (
              <p className="mt-2 text-chalk-dim" data-testid="same-best">
                {right > bestBefore
                  ? "That's your new best!"
                  : `Your best is ${best} of ${SAME_PAIRS}.`}
              </p>
            )}
            <CallRow results={state.results} />
          </>
        )}
        <div className="mt-8 flex flex-wrap items-center gap-4">
          {!none && (
            <button
              type="button"
              onClick={() => start()}
              autoFocus
              className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
            >
              Play again
            </button>
          )}
          <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
            Back to the main game
          </Link>
        </div>
      </main>
    );
  }

  const right = playing ? sameScore(playing.results) : 0;

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "calling"}
    >
      <h1 className="sr-only">{`Whereabout: Same country?${daily ? ", today" : ""}, ${right} right`}</h1>

      <header className="flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">
            {playing
              ? `Same country?${daily ? " Today:" : ""} Pair ${playing.index + 1} of ${playing.pairs.length}: one country, or two?`
              : "Same country?: one country, or two?"}
          </p>
          <Link
            href={daily ? "/same-country" : "/same-country/daily"}
            className="text-sm text-gold underline underline-offset-2 hover:brightness-110"
          >
            {daily ? "Free games" : "Today's game"}
          </Link>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          <GamesMenu screen="same-country" streakHref="/streak" />
          <ControlsHelp screen="same-country" />
          <dl className="text-right">
            <dt className="text-sm text-chalk-dim">Right</dt>
            <dd className="font-sign tabular text-3xl font-bold leading-none" aria-live="polite">
              {right}
            </dd>
            {!daily && (
              <div className="mt-1 flex justify-end gap-1.5 text-sm text-chalk-dim">
                <dt>Best</dt>
                <dd className="tabular">{best}</dd>
              </div>
            )}
          </dl>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-2 gap-2 px-2 md:grid-cols-2 md:grid-rows-1 md:gap-3 md:px-6">
        {SIDES.map((side) => (
          <SamePhoto
            key={side}
            n={side + 1}
            record={side === 0 ? recA : recB}
            revealed={result !== null}
            sizes="(min-width: 768px) 50vw, 100vw"
          />
        ))}
      </div>

      {state.phase === "calling" && (
        <div className="flex justify-center gap-2 px-2 py-3 md:gap-3 md:pb-6">
          {([true, false] as const).map((same) => (
            <button
              key={String(same)}
              type="button"
              onClick={() => call(same)}
              disabled={!ready}
              aria-keyshortcuts={same ? "S" : "D"}
              className="min-w-0 flex-1 rounded-full bg-gold px-4 py-3 font-semibold text-ocean-deep transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60 md:max-w-xs md:flex-none md:px-8"
            >
              {same ? "Same country" : "Different countries"}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="absolute inset-x-4 bottom-4 text-center text-sm text-flare">
          {error}
        </p>
      )}

      {answered && result && recA && recB && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 md:p-6">
          <SameCard
            key={answered.index}
            result={result}
            countries={[recA.photo.country, recB.photo.country]}
            atlasTally={atlasSameScore(answered.results)}
            last={answered.index === answered.pairs.length - 1}
            onNext={() => dispatch({ type: "next" })}
          />
        </div>
      )}
    </main>
  );
}

/** Your calls, pair by pair, as a row of ticks and crosses. */
function CallRow({ results }: { results: readonly SameResult[] }) {
  return (
    <ol className="mt-6 grid grid-cols-8 gap-1.5" aria-label="Your calls, pair by pair">
      {results.map((r, i) => (
        <li
          key={i}
          className={`flex h-9 items-center justify-center rounded-lg font-sign text-lg font-bold ${r.correct ? "bg-sonar text-ocean-deep" : "bg-flare text-ocean-deep"}`}
        >
          <span className="sr-only">{`Pair ${i + 1}: ${r.correct ? "right" : "wrong"}`}</span>
          <span aria-hidden="true">{r.correct ? "✓" : "✗"}</span>
        </li>
      ))}
    </ol>
  );
}

/** You against Atlas over a game, in a sentence. */
function versusLine(results: readonly SameResult[]): string {
  const right = sameScore(results);
  const atlas = atlasSameScore(results);
  if (atlas.played === 0) return "Atlas sat this game out.";
  const call =
    atlas.played === results.length
      ? right > atlas.right
        ? "You beat Atlas!"
        : right === atlas.right
          ? "You drew with Atlas."
          : "Atlas wins this one."
      : "";
  return `Atlas called ${atlas.right} of the ${pairs(atlas.played)} it played. ${call}`.trim();
}

/** Today's Same country? once its last pair is called, on this visit or an earlier one. */
function DayResult({
  day,
  results,
  now,
}: {
  day: string;
  results: readonly SameResult[];
  now?: () => Date;
}) {
  return (
    <DailyRunResult
      game="Same country?"
      day={day}
      unit="game"
      headline={`${sameScore(results)} of ${pairs(results.length)} right`}
      summary={versusLine(results)}
      shareText={(href) => sameDailyShare(day, results, href)}
      freeHref="/same-country"
      now={now}
    >
      <CallRow results={results} />
    </DailyRunResult>
  );
}

function SamePhoto({
  n,
  record,
  revealed,
  sizes,
}: {
  n: number;
  record: GameRecord | undefined;
  revealed: boolean;
  sizes: string;
}) {
  const photo = record?.photo;
  const src = photo ? sources(photo) : null;
  const blur = photo ? placeholderUrl(photo.imageUrl) : null;
  return (
    <div
      className="wb-night relative min-h-0 overflow-hidden rounded-2xl border-2 border-graticule bg-graticule/40"
      data-testid={`same-photo-${n}`}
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
          sizes={sizes}
          alt={`Photo ${n}`}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <span className="absolute left-2 top-2 rounded-full bg-ocean-deep/85 px-2.5 py-0.5 font-sign text-lg font-extrabold">
        {n}
      </span>
      {revealed && photo && (
        <span className="absolute right-2 top-2 ml-9 max-w-[calc(100%-3.5rem)] truncate rounded-full bg-ocean-deep/85 px-2.5 py-0.5 text-sm">
          {photo.place}
        </span>
      )}
      {photo && (
        <a
          href={photo.credit.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className={`absolute bottom-1 right-2 max-w-[60%] truncate text-[11px] leading-6 text-chalk-dim underline decoration-graticule underline-offset-2 hover:text-chalk ${revealed ? "" : "hidden md:block"}`}
        >
          Photo: {photo.credit.author}, {photo.credit.license}
        </a>
      )}
    </div>
  );
}

function SameCard({
  result,
  countries,
  atlasTally,
  last,
  onNext,
}: {
  result: SameResult;
  countries: readonly [string, string];
  atlasTally: { right: number; played: number };
  last: boolean;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section
      aria-labelledby="same-verdict"
      className="pointer-events-auto w-full max-w-md rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-5"
    >
      <h2
        id="same-verdict"
        className={`font-sign text-3xl font-extrabold leading-tight ${result.correct ? "text-sonar" : "text-flare"}`}
      >
        {result.correct ? "Right" : "Wrong"}
      </h2>
      <p className="mt-1 text-chalk">
        {`You called ${callWords(result.call)}. ${sameTruthLine(result, countries)}`}
      </p>
      <p className="mt-2 text-sm text-chalk-dim" data-testid="same-atlas">
        {`${sameAtlasLine(result)} `}
        {atlasTally.played > 0 &&
          `Atlas this game: ${atlasTally.right} of ${pairs(atlasTally.played)}.`}
      </p>
      <button
        ref={nextRef}
        type="button"
        onClick={onNext}
        className="mt-3 rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
      >
        {last ? "See how you did" : "Next pair"}
      </button>
    </section>
  );
}
