"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { isShortcut } from "@/lib/controls";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  SEA_BANDS,
  SEA_NAME,
  SEA_PHOTOS,
  dealSea,
  initialSea,
  loadBestSea,
  rememberSea,
  seaAtlasLine,
  seaReducer,
  seaSpan,
  seaTotals,
  seaTruthLine,
  seaVerdict,
  type SeaBand,
  type SeaMap,
  type SeaResult,
} from "@/lib/game/toTheSea";
import { formatDistance } from "@/lib/geo";
import { placeholderUrl, sources } from "@/lib/photoSources";
import type { Units } from "@/lib/units";
import { useUnits } from "@/lib/useUnits";

import ControlsHelp from "./ControlsHelp";
import GamesMenu from "./GamesMenu";

type ToTheSeaProps = {
  deck: Deck;
  /** Each dealable photo's distance to the sea, and Atlas's pin's (`bundledSea`). */
  sea: SeaMap;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that picks each game's seed. */
  random?: () => number;
};

/** 1 to 4 name the bands in the order the buttons show them, from the coast inland. */
const KEY_BAND: Record<string, SeaBand> = Object.fromEntries(
  SEA_BANDS.map((band, i) => [String(i + 1), band]),
);

/**
 * How far to the sea? (src/lib/game/toTheSea.ts): one photo and four bands, from the coast to far
 * inland. Call how far the spot is from the sea by tapping a band or pressing 1 to 4; the answer
 * lights the spot's own band, with your call and Atlas's pin on it. Six photos a game.
 */
export default function ToTheSea({ deck, sea, loadRecords, random }: ToTheSeaProps) {
  const [state, dispatch] = useReducer(seaReducer, initialSea);
  const [best, setBest] = useState(0);
  const [bestBeforeGame, setBestBeforeGame] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const units = useUnits();

  const start = useCallback(() => {
    const stored = loadBestSea();
    setBest(stored);
    setBestBeforeGame(stored);
    const seed = Math.floor((random ?? Math.random)() * 2 ** 32);
    dispatch({ type: "start", order: dealSea(sea, seed) });
  }, [sea, random]);

  // The game is dealt in the browser after hydration, never at build time.
  useEffect(() => {
    const id = requestAnimationFrame(() => start());
    return () => cancelAnimationFrame(id);
  }, [start]);

  const load = useCallback(
    (ids: string[]) => (loadRecords ? loadRecords(ids) : fetchRecords(deck, ids)),
    [deck, loadRecords],
  );

  // The photo being called (or just answered) and the one after it.
  const playing = state.phase === "picking" || state.phase === "answered" ? state : null;
  const index = playing ? playing.results.length - (playing.phase === "answered" ? 1 : 0) : 0;
  const wanted = useMemo(
    () => (playing ? playing.order.slice(index, index + 2) : []),
    [playing, index],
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
    (band: SeaBand) => {
      if (state.phase !== "picking" || !record) return;
      const entry = sea[record.photo.id];
      if (!entry) return;
      const action = { type: "picked", band, entry } as const;
      const after = seaReducer(state, action);
      // Only a whole game counts as a best.
      if (after.phase === "answered" && after.results.length === after.order.length) {
        setBest(rememberSea(seaTotals(after.results).right, after.results.length));
      }
      dispatch(action);
    },
    [state, record, sea],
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

  if (state.phase === "done") {
    return (
      <SeaSummary
        results={state.results}
        records={records}
        best={best}
        newBest={seaTotals(state.results).right > bestBeforeGame}
        units={units}
        onAgain={start}
      />
    );
  }

  const results = playing?.results ?? [];
  const totals = seaTotals(results);
  const answered = state.phase === "answered" ? results[results.length - 1] : null;
  const last = playing !== null && results.length === playing.order.length;

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "picking"}
    >
      <h1 className="sr-only">{`Whereabout: How far to the sea?, photo ${index + 1} of ${SEA_PHOTOS}`}</h1>

      <header className="flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">How far to the sea? Call the distance.</p>
          <p className="text-sm text-chalk-dim" aria-live="polite">
            {`Photo ${Math.min(index + 1, SEA_PHOTOS)} of ${SEA_PHOTOS}`}
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          <GamesMenu screen="to-the-sea" streakHref="/streak" />
          <ControlsHelp screen="to-the-sea" />
          <dl className="text-right">
            <dt className="text-sm text-chalk-dim">Score</dt>
            <dd className="font-sign tabular text-3xl font-bold leading-none">{totals.right}</dd>
            <div className="mt-1 flex justify-end gap-1.5 text-sm text-chalk-dim">
              <dt>Best</dt>
              <dd className="tabular">{best}</dd>
            </div>
          </dl>
        </div>
      </header>

      <SeaPhoto record={record} answered={answered} />

      {!answered && (
        <div
          role="group"
          aria-label="How far from the sea"
          className="grid grid-cols-2 gap-2 px-2 pb-3 md:mx-auto md:w-full md:max-w-3xl md:grid-cols-4 md:gap-3 md:pb-6"
        >
          {SEA_BANDS.map((band, i) => (
            <button
              key={band}
              type="button"
              onClick={() => choose(band)}
              disabled={!ready}
              data-testid={`sea-${i + 1}`}
              data-band={band}
              aria-keyshortcuts={String(i + 1)}
              className="flex min-w-0 flex-col items-center rounded-2xl bg-gold px-1 py-2 text-ocean-deep transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60 md:py-3"
            >
              <span className="font-sign text-lg font-extrabold leading-tight md:text-xl">
                {SEA_NAME[band]}
              </span>{" "}
              <span className="text-xs leading-tight">{seaSpan(band, units)}</span>
            </button>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="absolute inset-x-4 bottom-4 text-center text-sm text-flare">
          {error}
        </p>
      )}

      {answered && record && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 md:p-6">
          <SeaCard
            key={results.length}
            result={answered}
            place={record.photo.place}
            atlasTally={[totals.atlasRight, totals.atlasPlayed]}
            units={units}
            onNext={() => dispatch({ type: "next" })}
            nextLabel={last ? "See the results" : "Next photo"}
          />
        </div>
      )}
    </main>
  );
}

function SeaPhoto({
  record,
  answered,
}: {
  record: GameRecord | undefined;
  answered: SeaResult | null;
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
        data-testid="sea-photo"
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
 * The four bands in a row from the coast inland, the spot's own lit, with your call and Atlas's
 * marked under theirs in words, so it reads without colour.
 */
export function SeaBandRow({ result }: { result: SeaResult }) {
  return (
    <ol
      aria-label="From the coast inland"
      className="mt-3 grid grid-cols-4 gap-1"
      data-testid="sea-band"
    >
      {SEA_BANDS.map((band) => {
        const here = band === result.truth;
        const marks = [
          result.picked === band ? "You" : null,
          result.atlas === band ? "Atlas" : null,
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
              {SEA_NAME[band]}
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

function SeaCard({
  result,
  place,
  atlasTally,
  units,
  onNext,
  nextLabel,
}: {
  result: SeaResult;
  place: string;
  atlasTally: readonly [number, number];
  units: Units;
  onNext: () => void;
  nextLabel: string;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  const [atlasRight, played] = atlasTally;
  const format = (km: number) => formatDistance(km, units);
  return (
    <section
      aria-labelledby="sea-verdict"
      className="pointer-events-auto w-full max-w-md rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-5"
    >
      <h2
        id="sea-verdict"
        className={`font-sign text-3xl font-extrabold leading-tight ${result.correct ? "text-sonar" : "text-flare"}`}
      >
        {result.correct ? "Correct" : "Wrong"}
      </h2>
      <p className="mt-1 text-chalk">{seaTruthLine(result, format)}</p>
      <p className="text-sm text-chalk-dim">{`${place} · to the nearest coast`}</p>
      <SeaBandRow result={result} />
      <p className="mt-2 text-sm text-chalk-dim">
        {`${seaAtlasLine(result, format)} Atlas this game: ${atlasRight} of ${played}.`}
      </p>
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

function SeaSummary({
  results,
  records,
  best,
  newBest,
  units,
  onAgain,
}: {
  results: readonly SeaResult[];
  records: ReadonlyMap<string, GameRecord>;
  best: number;
  newBest: boolean;
  units: Units;
  onAgain: () => void;
}) {
  const none = results.length === 0;
  const { right, atlasRight, atlasPlayed } = seaTotals(results);
  const againRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    againRef.current?.focus({ preventScroll: true });
  }, []);
  const format = (km: number) => formatDistance(km, units);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm text-gold">How far to the sea?</p>
      <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
        {none ? "No photos to play yet" : `${right} of ${results.length}`}
      </h1>
      {none ? (
        <p className="mt-4 text-lg text-chalk-dim">
          How far to the sea? needs photos from at least two bands to deal a game.
        </p>
      ) : (
        <>
          <p className="mt-4 text-lg text-chalk">
            {`${seaVerdict(right, atlasRight)} Atlas pinned ${atlasPlayed} of the ${results.length} photos.`}
          </p>
          <p className="mt-1 text-chalk-dim">
            {newBest ? "That's your new best!" : `Your best is ${best} of ${SEA_PHOTOS}.`}
          </p>
          <ol className="mt-6 space-y-2" aria-label="Your calls">
            {results.map((r, i) => (
              <li
                key={r.id}
                className="rounded-xl border border-graticule/70 px-3 py-2 text-sm"
                data-testid="sea-row"
              >
                <span className="block text-chalk">
                  {records.get(r.id)?.photo.place ?? `Photo ${i + 1}`}
                </span>
                <span className="block text-chalk-dim">
                  {`${format(r.km)} from the sea. You: ${SEA_NAME[r.picked]} ${r.correct ? "✓" : "✗"}. Atlas: ${r.atlas === null ? "no pin" : `${SEA_NAME[r.atlas]} ${r.atlas === r.truth ? "✓" : "✗"}`}`}
                </span>
              </li>
            ))}
          </ol>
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
