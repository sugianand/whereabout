"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";

import { continentOf } from "@/lib/continents";
import { countryName } from "@/lib/countries";
import { isShortcut } from "@/lib/controls";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import { atlasPercent } from "@/lib/game/nameCountry";
import {
  PBP_PHOTOS,
  dealPbp,
  initialPbp,
  loadBestPbp,
  pbpOptions,
  pbpPoints,
  pbpReducer,
  pbpTotals,
  pbpVerdict,
  photosWord,
  placeOnly,
  pointsWord,
  rememberPbp,
  type AtlasPbp,
  type PbpResult,
} from "@/lib/game/photoByPhoto";
import { sources } from "@/lib/photoSources";

import ControlsHelp from "./ControlsHelp";
import GamesMenu from "./GamesMenu";
import PhotoViewer from "./PhotoViewer";

type PhotoByPhotoProps = {
  deck: Deck;
  /** The countries a game can deal, with their photos (`bundledPbpCountries`). */
  countries: Record<string, readonly string[]>;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that deals each game. */
  random?: () => number;
};

/**
 * Photo by photo (src/lib/game/photoByPhoto.ts): five countries, each shown one photo at a time;
 * name it from four as early as you dare. Atlas pools its reads of the same photos and names one
 * when it is sure enough.
 */
export default function PhotoByPhoto({ deck, countries, loadRecords, random }: PhotoByPhotoProps) {
  const [state, dispatch] = useReducer(pbpReducer, initialPbp);
  const [seed, setSeed] = useState(0);
  const [best, setBest] = useState(0);
  // The best before this game, so its end can say when it was beaten.
  const [bestBefore, setBestBefore] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // Which of the photos out is on the big screen: the newest, unless one is tapped.
  const [viewing, setViewing] = useState(0);

  const start = useCallback(() => {
    const stored = loadBestPbp();
    setBest(stored);
    setBestBefore(stored);
    const next = Math.floor((random ?? Math.random)() * 2 ** 32);
    setSeed(next);
    setViewing(0);
    dispatch({ type: "start", rounds: dealPbp(countries, next) });
  }, [countries, random]);

  // The game is dealt in the browser after hydration, never at build time.
  useEffect(() => {
    const id = requestAnimationFrame(() => start());
    return () => cancelAnimationFrame(id);
  }, [start]);

  const load = useCallback(
    (want: string[]) => (loadRecords ? loadRecords(want) : fetchRecords(deck, want)),
    [deck, loadRecords],
  );

  const playing = state.phase === "naming" || state.phase === "answered" ? state : null;
  const naming = state.phase === "naming" ? state : null;
  const answered = state.phase === "answered" ? state : null;
  const round = playing ? playing.rounds[playing.index]! : null;

  // Every photo of this country (Atlas reads them all before it names one), and the next
  // country's first, so it opens without waiting.
  const wanted = useMemo(() => {
    if (!playing || !round) return [];
    const after = playing.rounds[playing.index + 1];
    return after ? [...round.ids, after.ids[0]!] : round.ids;
  }, [playing, round]);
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

  const roundRecords = useMemo(
    () => (round ? round.ids.map((id) => records.get(id)) : []),
    [round, records],
  );
  const ready = roundRecords.length > 0 && roundRecords.every(Boolean);
  const shown = answered ? PBP_PHOTOS : (naming?.shown ?? 1);
  const out = Math.min(shown, roundRecords.length);
  const current = roundRecords[Math.min(viewing, out - 1)];
  const options = useMemo(
    () => (round ? pbpOptions(round.country, deck.countryPool, seed) : []),
    [round, deck.countryPool, seed],
  );

  // Warm the cache with the photo "Another photo" would show next.
  const upcoming = naming ? roundRecords[naming.shown] : undefined;
  useEffect(() => {
    if (upcoming) new Image().src = upcoming.photo.imageUrl;
  }, [upcoming]);

  const more = useCallback(() => {
    if (!naming || naming.shown >= PBP_PHOTOS) return;
    setViewing(naming.shown);
    dispatch({ type: "more" });
  }, [naming]);

  const choose = useCallback(
    (country: string) => {
      if (!naming || !ready) return;
      const atlas = roundRecords.map((r) => r!.atlas);
      dispatch({ type: "picked", country, options, atlas });
    },
    [naming, ready, roundRecords, options],
  );

  const next = useCallback(() => {
    const after = pbpReducer(state, { type: "next" });
    if (after.phase === "finished") setBest(rememberPbp(pbpTotals(after.results).you));
    setViewing(0);
    dispatch({ type: "next" });
  }, [state]);

  // 1 to 4 name the country, N shows another photo. Attached before paint, so a key pressed the
  // moment the names appear is never lost to a listener that hasn't caught up.
  useLayoutEffect(() => {
    if (state.phase !== "naming" || !ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return;
      if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        more();
        return;
      }
      const pick = options[Number(e.key) - 1];
      if (pick) choose(pick);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.phase, ready, options, choose, more]);

  if (state.phase === "none" || state.phase === "finished") {
    return (
      <Finished
        results={state.phase === "finished" ? state.results : []}
        best={best}
        newBest={state.phase === "finished" && pbpTotals(state.results).you > bestBefore}
        onAgain={start}
      />
    );
  }

  const results = playing?.results ?? [];
  const totals = pbpTotals(results);
  const of = playing?.rounds.length ?? 0;
  const worth = pbpPoints(shown, true);

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "guessing"}
      data-country={round?.country}
      data-shown={shown}
    >
      <h1 className="sr-only">{`Whereabout: Photo by photo, country ${(playing?.index ?? 0) + 1} of ${of}`}</h1>

      <header className="flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">
            {`Photo by photo: country ${(playing?.index ?? 0) + 1} of ${of}`}
          </p>
          <p className="text-sm text-chalk-dim" data-testid="pbp-worth">
            {answered
              ? `All ${PBP_PHOTOS} of its photos`
              : `${photosWord(shown)} out: a right name scores ${worth}`}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <GamesMenu screen="photo-by-photo" streakHref="/streak" />
            <ControlsHelp screen="photo-by-photo" />
          </div>
        </div>
        <div className="shrink-0">
          <dl className="text-right">
            <dt className="text-sm text-chalk-dim">Score</dt>
            <dd
              className="font-sign tabular text-3xl font-bold leading-none"
              aria-live="polite"
              data-testid="pbp-score"
            >
              {totals.you}
            </dd>
            {results.length > 0 && (
              <div className="mt-1 flex justify-end gap-1.5 text-sm text-chalk-dim">
                <dt>Atlas</dt>
                <dd className="tabular text-gold" data-testid="pbp-atlas-score">
                  {totals.atlas}
                </dd>
              </div>
            )}
            <div className="flex justify-end gap-1.5 text-sm text-chalk-dim">
              <dt>Best</dt>
              <dd className="tabular">{best}</dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden" data-testid="pbp-photo">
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

      <div className="z-10 mx-auto flex w-full max-w-3xl shrink-0 items-center gap-2 px-2 pt-2 md:px-6">
        <ul className="flex shrink-0 gap-1.5" aria-label="This country's photos">
          {Array.from({ length: PBP_PHOTOS }, (_, i) => (
            <li key={i}>
              <Thumb
                n={i + 1}
                record={i < out ? roundRecords[i] : undefined}
                open={i < out}
                viewing={i === Math.min(viewing, out - 1)}
                revealed={!!answered}
                onView={() => setViewing(i)}
              />
            </li>
          ))}
        </ul>
        {!answered && (
          <button
            type="button"
            onClick={more}
            disabled={!naming || shown >= PBP_PHOTOS || !ready}
            aria-keyshortcuts="N"
            className="min-h-11 min-w-0 flex-1 rounded-full border-2 border-gold px-3 py-1.5 text-sm font-semibold leading-tight text-gold transition enabled:hover:bg-gold/10 disabled:cursor-not-allowed disabled:border-graticule/50 disabled:text-chalk-dim"
          >
            {shown >= PBP_PHOTOS ? "That's every photo" : `Another photo (worth ${worth - 1})`}
          </button>
        )}
      </div>

      {/* Names, then the answer under them: the photo gives way, so both stay on a phone. */}
      <div className="z-10 mx-auto grid w-full max-w-3xl shrink-0 grid-cols-2 gap-2 px-2 pt-2 md:grid-cols-4 md:px-6">
        {options.map((country, i) => (
          <NameOption
            key={country}
            n={i + 1}
            country={country}
            ready={ready}
            result={answered?.result ?? null}
            onPick={choose}
          />
        ))}
      </div>

      {error && (
        <p role="alert" className="px-4 pt-2 text-center text-sm text-flare">
          {error}
        </p>
      )}

      <div className="flex shrink-0 justify-center px-2 pb-2 pt-2 md:px-6 md:pb-6">
        {answered ? (
          <AnswerCard
            key={answered.index}
            result={answered.result}
            places={roundRecords.map((r) => (r ? placeOnly(r.photo.place) : ""))}
            last={answered.index + 1 >= answered.rounds.length}
            credit={current?.photo.credit}
            onNext={next}
          />
        ) : (
          current && <Credit credit={current.photo.credit} />
        )}
      </div>
    </main>
  );
}

function Credit({ credit }: { credit: GameRecord["photo"]["credit"] }) {
  return (
    <a
      href={credit.sourceUrl}
      target="_blank"
      rel="noreferrer"
      className="block max-w-full truncate text-[11px] leading-6 text-chalk-dim underline decoration-graticule underline-offset-2 hover:text-chalk"
    >
      Photo: {credit.author}, {credit.license}
    </a>
  );
}

function Thumb({
  n,
  record,
  open,
  viewing,
  revealed,
  onView,
}: {
  n: number;
  record: GameRecord | undefined;
  /** Out on the table: it can be looked at. */
  open: boolean;
  viewing: boolean;
  /** The country is answered, so a photo can say where it was taken. */
  revealed: boolean;
  onView: () => void;
}) {
  const box = "block h-11 w-11 overflow-hidden rounded-lg border-2";
  if (!open || !record) {
    return (
      <span
        className={`${box} flex items-center justify-center border-dashed border-graticule/60 font-sign text-sm text-chalk-dim`}
        aria-label={`Photo ${n}, not shown yet`}
        role="img"
      >
        {n}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onView}
      aria-pressed={viewing}
      aria-label={`Photo ${n}${revealed ? `: ${record.photo.place}` : ""}`}
      data-testid={`pbp-thumb-${n}`}
      data-photo={record.photo.id}
      className={`${box} ${viewing ? "border-gold" : "border-graticule hover:border-chalk"}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed-size thumbnail of a remote photo */}
      <img src={sources(record.photo).src} alt="" className="h-full w-full object-cover" />
    </button>
  );
}

function NameOption({
  n,
  country,
  ready,
  result,
  onPick,
}: {
  n: number;
  country: string;
  /** Every photo's record is in, so Atlas can play once you name one. */
  ready: boolean;
  result: PbpResult | null;
  onPick: (country: string) => void;
}) {
  const revealed = result !== null;
  const tone = !revealed
    ? "border-graticule bg-ocean hover:border-gold focus-visible:border-gold"
    : country === result.country
      ? "border-sonar bg-sonar/20"
      : country === result.picked
        ? "border-flare bg-flare/20"
        : "border-graticule/50 text-chalk-dim";

  return (
    <button
      type="button"
      onClick={() => onPick(country)}
      disabled={revealed || !ready}
      aria-keyshortcuts={String(n)}
      data-testid={`pbp-option-${n}`}
      data-country={country}
      className={`flex min-h-12 items-center gap-2 rounded-2xl border-2 px-3 py-2 text-left font-semibold outline-none transition-colors ${tone}`}
    >
      <span aria-hidden="true" className="font-sign text-sm text-chalk-dim">
        {n}
      </span>
      <span className="min-w-0 flex-1 leading-tight">{countryName(country)}</span>
      {result?.atlas?.picked === country && (
        <span className="shrink-0 rounded-full border border-gold px-1.5 text-xs text-gold">
          Atlas
        </span>
      )}
    </button>
  );
}

/** "+3", "0". */
function plus(points: number): string {
  return points > 0 ? `+${points}` : "0";
}

/** Atlas's line for one country. */
export function atlasLine(atlas: AtlasPbp | null): string {
  if (!atlas) return "Atlas guessed none of these photos, so it sat this one out.";
  const sure = `${atlasPercent(atlas.p)}% sure of the four`;
  return `Atlas named ${countryName(atlas.picked)} after ${photosWord(atlas.shown)}, ${sure}: ${
    atlas.correct ? plus(atlas.points) : "wrong, 0"
  }.`;
}

function AnswerCard({
  result,
  places,
  last,
  credit,
  onNext,
}: {
  result: PbpResult;
  /** Where each of the country's photos was taken, in the order they came. */
  places: readonly string[];
  last: boolean;
  credit: GameRecord["photo"]["credit"] | undefined;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  const right = result.picked === result.country;
  const name = countryName(result.country);
  const continent = continentOf(result.country);

  return (
    <section
      aria-labelledby="pbp-verdict"
      className="w-full max-w-3xl rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-3 shadow-2xl md:p-4"
    >
      <h2
        id="pbp-verdict"
        className={`font-sign text-2xl font-extrabold leading-tight md:text-3xl ${right ? "text-sonar" : "text-flare"}`}
      >
        {right
          ? `Right after ${photosWord(result.shown)}: ${name}, ${plus(result.points)}`
          : `Wrong: it was ${name}`}
      </h2>
      <p className="mt-1 text-sm text-chalk" data-testid="pbp-places">
        {`${continent ? `${continent}: ` : ""}${places.filter(Boolean).join(" · ")}`}
      </p>
      <p className="mt-1 text-sm text-chalk-dim" data-testid="pbp-atlas">
        {atlasLine(result.atlas)}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 md:mt-3">
        <button
          ref={nextRef}
          type="button"
          onClick={onNext}
          className="shrink-0 rounded-full bg-gold px-6 py-2.5 font-semibold text-ocean-deep transition hover:brightness-110"
        >
          {last ? "See the result" : "Next country"}
        </button>
        {credit && <Credit credit={credit} />}
      </div>
    </section>
  );
}

/** One country on the end screen: what each side said, after how many photos. */
function sideLine(picked: string, shown: number, points: number, truth: string): string {
  return picked === truth
    ? `after ${photosWord(shown)}, ${plus(points)}`
    : `said ${countryName(picked)}, 0`;
}

function Finished({
  results,
  best,
  newBest,
  onAgain,
}: {
  results: readonly PbpResult[];
  best: number;
  newBest: boolean;
  onAgain: () => void;
}) {
  const none = results.length === 0;
  const { you, atlas, right, atlasRight } = pbpTotals(results);
  const max = results.length * PBP_PHOTOS;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm text-gold">Photo by photo</p>
      <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
        {none ? "No countries to play yet" : `${you} of ${max} points`}
      </h1>
      {none ? (
        <p className="mt-4 text-lg text-chalk-dim">
          Photo by photo needs countries with four or more photos Atlas has guessed.
        </p>
      ) : (
        <>
          <p className="mt-4 text-lg text-chalk-dim" data-testid="pbp-final">
            {`${pbpVerdict(you, atlas)}: ${pointsWord(you)} to Atlas's ${atlas}. You named ${right} of ${results.length} countries, Atlas ${atlasRight}. `}
            {newBest ? "That's your new best!" : best > 0 ? `Your best is ${best}.` : ""}
          </p>
          <ol className="mt-6 space-y-3" aria-label="Your countries">
            {results.map((r) => (
              <li
                key={r.country}
                className="rounded-2xl border border-graticule/70 px-4 py-3"
                data-testid="pbp-row"
              >
                <p className="font-semibold">{countryName(r.country)}</p>
                <p className="text-sm text-chalk-dim">
                  {`You: ${sideLine(r.picked, r.shown, r.points, r.country)}. `}
                  {r.atlas
                    ? `Atlas: ${sideLine(r.atlas.picked, r.atlas.shown, r.atlas.points, r.country)}.`
                    : "Atlas sat it out."}
                </p>
              </li>
            ))}
          </ol>
        </>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-4">
        {!none && (
          <button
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
