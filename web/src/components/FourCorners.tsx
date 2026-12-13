"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { isShortcut } from "@/lib/controls";
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  dailyFcOrder,
  fcCall,
  fcDailyShare,
  fcDayEnded,
  fcDayResults,
  fcResume,
  loadFcDay,
  rememberFcDay,
} from "@/lib/game/fcDaily";
import {
  CORNERS,
  CORNER_NAME,
  dealFourCorners,
  fourCornersOver,
  fourCornersReducer,
  fourCornersTotals,
  initialFourCorners,
  isCornerSlip,
  linesPassed,
  BEST_FC_CROSS_KEY,
  BEST_FOUR_CORNERS_KEY,
  CROSS_NEAR_DEG,
  crossMap,
  loadBestFourCorners,
  rememberFourCorners,
  type Corner,
  type FourCornersMap,
  type FourCornersResult,
  type LatLng,
  worldSquarePos,
} from "@/lib/game/fourCorners";
import { formatLongitude } from "@/lib/game/lineUp";
import { keepQuarterCall } from "@/lib/game/quarterSense";
import { placeholderUrl, sources } from "@/lib/photoSources";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult, ShareDay } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";

type FourCornersProps = {
  deck: Deck;
  /** Each dealable photo's place, and Atlas's pin (`bundledFourCorners`). */
  corners: FourCornersMap;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that picks each run's seed. */
  random?: () => number;
  /**
   * Today's run (src/lib/game/fcDaily.ts): dealt from the UTC date, one try a day, each call kept
   * so a reload picks up at the next photo. It never touches the free runs' best.
   */
  daily?: boolean;
  /**
   * Near the cross: runs dealt only from photos within `CROSS_NEAR_DEG` of the equator or of
   * Greenwich, where one of the two lines is hard to tell, with a best of their own.
   */
  nearCross?: boolean;
  /** For tests: the clock that picks today's run. */
  now?: () => Date;
};

/** Today's run once it has ended: its calls, and how it ended. */
interface FcDayOver {
  results: readonly FourCornersResult[];
  ended: "miss" | "cleared";
}

/**
 * 1 to 4 call the quarters in the order the buttons show them, laid out as on a map: north-west
 * and north-east on top, south-west and south-east below.
 */
const KEY_CORNER: Record<string, Corner> = Object.fromEntries(
  CORNERS.map((corner, i) => [String(i + 1), corner]),
);

/** "north-west", for the middle of a sentence. */
const cornerWord = (corner: Corner) => CORNER_NAME[corner].toLowerCase();

/** "41° N, 4° W": a place to the whole degree. */
export function formatPlace({ lat, lng }: LatLng): string {
  const deg = Math.round(Math.abs(lat));
  return `${deg === 0 ? "0°" : `${deg}° ${lat < 0 ? "S" : "N"}`}, ${formatLongitude(lng)}`;
}

/** "1 in a row", "4 in a row". */
const inARow = (n: number) => `${n} in a row`;

/** The answer in a line: the photo's place and the quarter of the globe it is in. */
export function fourCornersTruthLine(r: FourCornersResult): string {
  return `${formatPlace(r)}: the ${cornerWord(r.truth)} quarter.`;
}

const LINE_NAME = {
  equator: "the equator",
  greenwich: "Greenwich",
  antimeridian: "the 180th meridian",
} as const;

/** Degrees past a line: a tenth under 10°, whole degrees beyond. */
const formatDegrees = (deg: number) => `${deg < 10 ? deg.toFixed(1) : Math.round(deg)}°`;

/**
 * What Atlas called, from the quarter its own pin is in, and when wrong, how far its pin sat past
 * each line it crossed: a slip when just over every one, a wild miss when far over any.
 */
export function fourCornersAtlasLine(r: FourCornersResult): string {
  if (r.atlas === null || r.atlasPin === null) return "Atlas never pinned this photo.";
  const head = `Atlas called ${cornerWord(r.atlas)}, from its pin at ${formatPlace(r.atlasPin)}`;
  if (r.atlas === r.truth) return `${head}, and got it.`;
  const passed = linesPassed(r.atlasPin, r.truth);
  const past = passed.map((p) => `${formatDegrees(p.deg)} past ${LINE_NAME[p.line]}`).join(" and ");
  return `${head}, wrong: ${isCornerSlip(passed) ? "a slip" : "a wild miss"}, its pin ${past}.`;
}

/**
 * Four corners (src/lib/game/fourCorners.ts): one photo at a time, called into its quarter of the
 * globe by tapping one of four buttons laid out as on a map, or pressing 1 to 4. A run plays on
 * while the calls are right and ends at the first miss; the best run is kept in this browser.
 */
export default function FourCorners({
  deck,
  corners: catalog,
  loadRecords,
  random,
  daily = false,
  nearCross = false,
  now,
}: FourCornersProps) {
  // The deck this page deals from: the whole catalog, or near the cross only the photos close to it.
  const corners = useMemo(() => (nearCross ? crossMap(catalog) : catalog), [catalog, nearCross]);
  const bestKey = nearCross ? BEST_FC_CROSS_KEY : BEST_FOUR_CORNERS_KEY;
  const [state, dispatch] = useReducer(fourCornersReducer, initialFourCorners);
  const [best, setBest] = useState(0);
  // The best before this run, so its end can say when it was beaten.
  const [bestBeforeRun, setBestBeforeRun] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // Today's run: the day it was dealt for (kept when the clock passes midnight mid-run) and,
  // once it has ended, how it went, which shows instead of the game.
  const [day, setDay] = useState<string | null>(null);
  const [dayOver, setDayOver] = useState<FcDayOver | null>(null);

  const start = useCallback(() => {
    if (daily) {
      const today = runToday(now?.());
      const order = dailyFcOrder(corners, today);
      const kept = fcResume(order, loadFcDay(today)?.calls, corners);
      const ended = fcDayEnded(kept, order);
      setDay(today);
      if (ended) {
        setDayOver({ results: fcDayResults(kept), ended });
        return;
      }
      dispatch({ type: "start", order, from: fcDayResults(kept) });
      return;
    }
    const stored = loadBestFourCorners(bestKey);
    setBest(stored);
    setBestBeforeRun(stored);
    const seed = Math.floor((random ?? Math.random)() * 2 ** 32);
    dispatch({ type: "start", order: dealFourCorners(corners, seed) });
  }, [corners, random, daily, now, bestKey]);

  // The run is dealt in the browser after hydration, never at build time.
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
    (corner: Corner) => {
      if (state.phase !== "picking" || !record) return;
      const entry = corners[record.photo.id];
      if (!entry) return;
      const action = { type: "picked", corner, entry } as const;
      const after = fourCornersReducer(state, action);
      // Every call feeds Your sense of the quarters on Your map, kept once as it is made.
      if (after.phase === "answered") keepQuarterCall(after.results.at(-1)!);
      if (day) {
        // Today's run keeps every call the moment it is made, the miss that ends it too.
        if (after.phase === "answered") {
          rememberFcDay(
            day,
            after.results.map((r) =>
              fcCall(r.id, r.picked, { lat: r.lat, lng: r.lng, atlas: r.atlasPin }),
            ),
            after.order.length,
          );
        }
      } else if (after.phase === "answered" && after.results.at(-1)!.correct) {
        // Kept after every right call, so leaving mid-run keeps how far it got.
        setBest(rememberFourCorners(fourCornersTotals(after.results).streak, bestKey));
      }
      dispatch(action);
    },
    [state, record, corners, day, bestKey],
  );

  // 1 to 4 make the call from the keyboard.
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      const corner = KEY_CORNER[e.key];
      if (!corner || !isShortcut(e)) return;
      e.preventDefault();
      choose(corner);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, choose]);

  if (day && dayOver) return <FcDayResult day={day} over={dayOver} now={now} />;
  if (day && state.phase === "cleared" && state.order.length > 0) {
    return <FcDayResult day={day} over={{ results: state.results, ended: "cleared" }} now={now} />;
  }

  if (state.phase === "cleared") {
    const none = state.order.length === 0;
    const { streak } = fourCornersTotals(state.results);
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
        <p className="text-sm text-gold">Four corners</p>
        <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
          {none ? "No photos to play yet" : "You called every photo"}
        </h1>
        <p className="mt-4 text-lg text-chalk-dim">
          {none
            ? "Four corners needs photos from every quarter of the globe to deal a run."
            : `${inARow(streak)}, every photo the run could deal.`}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          {!none && (
            <button
              type="button"
              onClick={() => start()}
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

  const results = playing?.results ?? [];
  const totals = fourCornersTotals(results);
  const answered = state.phase === "answered" ? results[results.length - 1] : null;
  const over = fourCornersOver(state);

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "picking"}
    >
      <h1 className="sr-only">{`Whereabout: Four corners, streak ${totals.streak}`}</h1>

      <header className="flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">
            {day
              ? `Four corners, today's run (${day}): which quarter of the globe?`
              : nearCross
                ? `Four corners near the cross: every photo is within ${CROSS_NEAR_DEG}° of the equator or Greenwich.`
                : "Four corners: which quarter of the globe was it taken in?"}
          </p>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
            {(daily || nearCross
              ? [["/four-corners", "Free runs"]]
              : [
                  ["/four-corners/daily", "Today's run"],
                  ["/four-corners/near-the-cross", "Near the cross"],
                ]
            ).map(([href, label]) => (
              <Link
                key={href}
                href={href}
                className="text-gold underline underline-offset-2 hover:brightness-110"
              >
                {label}
              </Link>
            ))}
          </span>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          <GamesMenu screen="four-corners" streakHref="/streak" />
          <ControlsHelp screen="four-corners" />
          <dl className="text-right">
            <dt className="text-sm text-chalk-dim">Streak</dt>
            <dd className="font-sign tabular text-3xl font-bold leading-none" aria-live="polite">
              {totals.streak}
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

      <CornersPhoto record={record} answered={answered} />

      {!answered && (
        <div
          role="group"
          aria-label="Which quarter of the globe"
          className="grid grid-cols-2 gap-2 px-2 pb-3 md:mx-auto md:w-full md:max-w-xl md:gap-3 md:pb-6"
        >
          {CORNERS.map((corner, i) => (
            <button
              key={corner}
              type="button"
              onClick={() => choose(corner)}
              disabled={!ready}
              data-testid={`fc-${corner}`}
              aria-keyshortcuts={String(i + 1)}
              className="flex min-w-0 flex-col items-center rounded-2xl bg-gold px-1 py-2.5 text-ocean-deep transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60 md:py-3"
            >
              <span className="font-sign text-lg font-extrabold leading-tight md:text-2xl">
                {CORNER_NAME[corner]}
              </span>{" "}
              <span className="text-xs leading-tight">{ARROW[corner]}</span>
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
          <CornersCard
            key={results.length}
            result={answered}
            place={record.photo.place}
            streak={totals.streak}
            atlasTally={[totals.atlasRight, totals.atlasPlayed]}
            over={over}
            best={best}
            newBest={over && totals.streak > bestBeforeRun}
            share={over && day ? (href: string) => fcDailyShare(day, results, "miss", href) : null}
            onNext={over ? () => start() : () => dispatch({ type: "next" })}
          />
        </div>
      )}
    </main>
  );
}

/** Where each quarter sits from the crossing of the equator and Greenwich. */
const ARROW: Record<Corner, string> = {
  nw: "↖ north and west",
  ne: "north and east ↗",
  sw: "↙ south and west",
  se: "south and east ↘",
};

function CornersPhoto({
  record,
  answered,
}: {
  record: GameRecord | undefined;
  answered: FourCornersResult | null;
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
        data-testid="fc-photo"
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
 * The answer drawn on a small world, 180° W to 180° E and pole to pole, cut by the equator and
 * Greenwich: the photo's quarter lit, the photo marked with a gold dot and Atlas's pin with a
 * ring. Hidden from screen readers, since the card says both places and the line Atlas crossed.
 */
export function CornersSquare({ result }: { result: FourCornersResult }) {
  const at = (p: LatLng) => {
    const { x, y } = worldSquarePos(p);
    return { left: `${x * 100}%`, top: `${y * 100}%` };
  };
  return (
    <div className="mt-3 flex items-center gap-3" aria-hidden="true" data-testid="fc-square">
      <div className="relative grid h-20 w-40 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded-md border border-chalk/40">
        {CORNERS.map((corner) => (
          <span
            key={corner}
            data-corner={corner}
            className={`${corner === result.truth ? "bg-gold/60" : "bg-chalk/10"} ${corner[1] === "e" ? "border-l-2 border-chalk/60" : ""} ${corner[0] === "s" ? "border-t-2 border-chalk/60" : ""}`}
          />
        ))}
        {result.atlasPin !== null && (
          <span
            data-testid="fc-square-atlas"
            className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-chalk bg-ocean-deep/40"
            style={at(result.atlasPin)}
          />
        )}
        <span
          data-testid="fc-square-photo"
          className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold ring-2 ring-ocean-deep"
          style={at(result)}
        />
      </div>
      <ul className="space-y-1 text-xs text-chalk-dim">
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-gold" />
          Photo
        </li>
        {result.atlasPin !== null && (
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-chalk" />
            Atlas
          </li>
        )}
        <li>Equator and Greenwich</li>
      </ul>
    </div>
  );
}

function CornersCard({
  result,
  place,
  streak,
  atlasTally,
  over,
  best,
  newBest,
  share,
  onNext,
}: {
  result: FourCornersResult;
  place: string;
  streak: number;
  atlasTally: readonly [number, number];
  over: boolean;
  best: number;
  newBest: boolean;
  /** Today's run's share line, once it is over: shown in place of the next button. */
  share: ((href: string) => string) | null;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  const [atlasRight, played] = atlasTally;
  return (
    <section
      aria-labelledby="fc-verdict"
      className="pointer-events-auto w-full max-w-md rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-5"
    >
      <h2
        id="fc-verdict"
        className={`font-sign text-3xl font-extrabold leading-tight ${result.correct ? "text-sonar" : "text-flare"}`}
      >
        {result.correct ? "Right" : "Wrong"}
      </h2>
      <p className="mt-1 text-chalk">{fourCornersTruthLine(result)}</p>
      <p className="text-sm text-chalk-dim">{place}</p>
      <CornersSquare result={result} />
      <p className="mt-2 text-sm text-chalk-dim">
        {`${fourCornersAtlasLine(result)} Atlas this run: ${atlasRight} of ${played}.`}
      </p>
      {over && share && (
        <p className="mt-2 text-chalk">{`Today's run is over: ${inARow(streak)}.`}</p>
      )}
      {over && !share && (
        <p className="mt-2 text-chalk">
          {`Run over: ${inARow(streak)}. `}
          {newBest ? "That's your new best!" : best > 0 ? `Your best is ${inARow(best)}.` : ""}
        </p>
      )}
      {share ? (
        <ShareDay shareText={share} freeHref="/four-corners" focus />
      ) : (
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <button
            ref={nextRef}
            type="button"
            onClick={onNext}
            className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
          >
            {over ? "Start a new run" : "Next photo"}
          </button>
        </div>
      )}
    </section>
  );
}

/** Today's Four corners once it has ended. */
function FcDayResult({ day, over, now }: { day: string; over: FcDayOver; now?: () => Date }) {
  const { streak, atlasRight, atlasPlayed } = fourCornersTotals(over.results);
  const cleared = over.ended === "cleared";
  return (
    <DailyRunResult
      game="Four corners"
      day={day}
      headline={cleared ? "You called every photo" : inARow(streak)}
      summary={
        (cleared
          ? `${inARow(streak)}, every photo today's run could deal.`
          : "That's today's run played.") +
        (atlasPlayed > 0 ? ` Atlas got ${atlasRight} of the ${atlasPlayed} it called.` : "")
      }
      shareText={(href) => fcDailyShare(day, over.results, over.ended, href)}
      freeHref="/four-corners"
      now={now}
    />
  );
}
