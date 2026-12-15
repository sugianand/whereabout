"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";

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
  FC_CHALLENGE_PARAM,
  fcChallengeLine,
  fcChallengeOrder,
  fcChallengeText,
  fcFriendWords,
  fcHeadToHead,
  parseFcChallenge,
  type FcChallenge,
} from "@/lib/game/fcChallenge";
import {
  CORNERS,
  CORNER_NAME,
  dealFcPractice,
  dealFourCorners,
  fourCornersOver,
  fourCornersReducer,
  fourCornersTotals,
  initialFourCorners,
  isCornerSlip,
  linesMissed,
  linesPassed,
  BEST_FC_CROSS_KEY,
  FC_SPREAD_KEY,
  BEST_FOUR_CORNERS_KEY,
  CROSS_NEAR_DEG,
  cornerSpread,
  cornerTally,
  crossMap,
  loadBestFourCorners,
  rememberFourCorners,
  type Corner,
  type CornerTally,
  type FourCornersMap,
  type FourCornersResult,
  type LatLng,
  worldSquarePos,
} from "@/lib/game/fourCorners";
import { formatLongitude } from "@/lib/game/lineUp";
import {
  keepQuarterCall,
  loadQuarterCalls,
  quarterPracticeCorner,
  quarterWords,
} from "@/lib/game/quarterSense";
import { placeholderUrl, sources } from "@/lib/photoSources";
import { sendShare, type ShareOutcome } from "@/lib/share";

import CompassNext from "./CompassNext";
import ControlsHelp from "./ControlsHelp";
import { DailyRunResult, ShareDay } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import { HeadToHeadButton } from "./HeadToHeadButton";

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
  /**
   * A practice run (src/lib/game/quarterSense.ts): photos weighted to the quarter you miss most,
   * dealt from the calls this browser keeps. It never counts as a best and sends no challenge.
   */
  practice?: boolean;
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

/** Why a challenge link was set aside for a fresh run. */
export const FC_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh run instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh run instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh run, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(FC_CHALLENGE_PARAM)) return;
  url.searchParams.delete(FC_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it plays this run's photos, in the same order.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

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
 * On your miss, the line or lines your call crossed and how far the photo sat from each: a slip
 * when it was close to every one, a wild miss when far from any. Null when the call was right.
 */
export function fourCornersMissLine(r: FourCornersResult): string | null {
  if (r.correct) return null;
  const missed = linesMissed({ lat: r.lat, lng: r.lng }, r.picked);
  const lines = missed.map((m) => LINE_NAME[m.line]).join(" and ");
  const from = missed
    .map(
      (m) =>
        `${formatDegrees(m.deg)} ${m.side} of ${missed.length === 1 ? "it" : LINE_NAME[m.line]}`,
    )
    .join(" and ");
  return `Your call crossed ${lines}: the photo sat ${from}, ${isCornerSlip(missed) ? "a slip" : "a wild miss"}.`;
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
  practice = false,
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

  // A friend's challenge this run answers (src/lib/game/fcChallenge.ts), the notice when a link
  // was set aside, and the seed this run was dealt from, which a challenge link carries.
  const [challenge, setChallenge] = useState<FcChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [seed, setSeed] = useState(0);
  // A practice run's quarter, as it was dealt; null when there was nothing to practise yet.
  const [practising, setPractising] = useState<Corner | null>(null);

  /** Deal a run; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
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
      if (practice) {
        // Dealt from what this browser keeps now, so a run after a practice one follows it.
        const corner = quarterPracticeCorner(loadQuarterCalls());
        setPractising(corner);
        const dealt = Math.floor((random ?? Math.random)() * 2 ** 32);
        dispatch({ type: "start", order: corner ? dealFcPractice(corners, corner, dealt) : [] });
        return;
      }
      const stored = loadBestFourCorners(bestKey);
      setBest(stored);
      setBestBeforeRun(stored);
      // A link answers the deck of the page it was sent from: near the cross's photos there.
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(FC_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseFcChallenge(value, corners);
      setNotice(linked && !linked.ok ? FC_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        setSeed(linked.challenge.seed);
        dispatch({ type: "start", order: fcChallengeOrder(linked.challenge, corners) });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      const dealt = Math.floor((random ?? Math.random)() * 2 ** 32);
      setSeed(dealt);
      dispatch({ type: "start", order: dealFourCorners(corners, dealt) });
    },
    [corners, random, daily, practice, now, bestKey],
  );

  // The run is dealt in the browser after hydration, never at build time.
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
      } else if (
        !challenge &&
        !practice &&
        after.phase === "answered" &&
        after.results.at(-1)!.correct
      ) {
        // Kept after every right call, so leaving mid-run keeps how far it got. Never a friend's
        // challenge: its photos may have been seen before, so it is played for the friend only.
        setBest(rememberFourCorners(fourCornersTotals(after.results).streak, bestKey));
        // Free and near-the-cross runs share one spread for Four winds, kept the same way.
        rememberFourCorners(cornerSpread(after.results), FC_SPREAD_KEY);
      }
      dispatch(action);
    },
    [state, record, corners, day, bestKey, challenge, practice],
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
          {none
            ? practice && !practising
              ? "Nothing to practise yet"
              : "No photos to play yet"
            : "You called every photo"}
        </h1>
        <p className="mt-4 text-lg text-chalk-dim">
          {none
            ? practice && !practising
              ? "A practice run is dealt from the quarter you miss most. Miss a call in Four corners first."
              : "Four corners needs photos from every quarter of the globe to deal a run."
            : `${inARow(streak)}, every photo the run could deal.`}
        </p>
        {challenge && !none && (
          <p className="mt-2 text-chalk" data-testid="fc-challenge-line">
            {fcChallengeLine(streak, challenge)}
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center gap-4">
          {!none && (
            <button
              type="button"
              onClick={() => start()}
              className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
            >
              {challenge ? "Start a fresh run" : "Play again"}
            </button>
          )}
          {!none && !practice && (
            <ChallengeButton seed={seed} results={state.results} answering={challenge} />
          )}
          {practice ? (
            <Link
              href="/four-corners"
              className="text-chalk-dim underline underline-offset-2 hover:text-chalk"
            >
              Play Four corners
            </Link>
          ) : (
            <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
              Back to the main game
            </Link>
          )}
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
      <h1 className="sr-only">{`Whereabout: Four corners${practice ? ", practice" : ""}, streak ${totals.streak}`}</h1>

      <header className="wb-bar flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6">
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
              : challenge
                ? `A friend's challenge: ${inARow(challenge.streak)} to beat.`
                : practice && practising
                  ? `Four corners, practice: mostly ${quarterWords(practising)}, the quarter you miss most. It never counts as a best.`
                  : nearCross
                    ? `Four corners near the cross: every photo is within ${CROSS_NEAR_DEG}° of the equator or Greenwich.`
                    : "Four corners: which quarter of the globe was it taken in?"}
          </p>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
            {(daily || nearCross || practice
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
            {!daily && !practice && (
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
          <CornersCard
            key={results.length}
            result={answered}
            place={record.photo.place}
            streak={totals.streak}
            atlasTally={[totals.atlasRight, totals.atlasPlayed]}
            over={over}
            tally={over ? cornerTally(results) : null}
            best={practice ? 0 : best}
            newBest={!challenge && !practice && over && totals.streak > bestBeforeRun}
            friend={
              challenge
                ? {
                    words: fcFriendWords(challenge, results.length - 1, answered.truth),
                    line: over ? fcChallengeLine(totals.streak, challenge) : null,
                  }
                : null
            }
            challenge={
              over && !day && !practice ? (
                <ChallengeButton seed={seed} results={results} answering={challenge} />
              ) : null
            }
            share={over && day ? (href: string) => fcDailyShare(day, results, "miss", href) : null}
            onward={over && day ? <CompassNext after="four-corners" day={day} now={now} /> : null}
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

/** The fraction a quarter's cell shows: right calls of photos, or a dash when there were none. */
function ofPhotos(right: number, of: number): string {
  return of === 0 ? "–" : `${right}/${of}`;
}

/**
 * A finished run summed up by quarter, laid out as on a map: in each quarter, the photos you
 * called right beside Atlas's on the photos it pinned there.
 */
export function CornersTally({ tally }: { tally: Record<Corner, CornerTally> }) {
  return (
    <ul
      aria-label="This run by quarter"
      data-testid="fc-tally"
      className="mt-3 grid grid-cols-2 overflow-hidden rounded-md border border-chalk/40 text-xs"
    >
      {CORNERS.map((corner) => {
        const t = tally[corner];
        const atlas =
          t.photos === 0
            ? ""
            : t.atlasPlayed === 0
              ? "Atlas sat these out"
              : `Atlas ${t.atlas} of ${t.atlasPlayed}`;
        return (
          <li
            key={corner}
            data-corner={corner}
            className={`px-2 py-1.5 ${t.photos === 0 ? "text-chalk-dim" : "text-chalk"} ${corner[1] === "e" ? "border-l-2 border-chalk/60" : ""} ${corner[0] === "s" ? "border-t-2 border-chalk/60" : ""}`}
          >
            <span className="block font-semibold">{CORNER_NAME[corner]}</span>
            {t.photos === 0 ? (
              <span>No photos</span>
            ) : (
              <>
                <span className="sr-only">{`You ${t.you} of ${t.photos}. ${atlas}.`}</span>
                <span aria-hidden="true">
                  {`You ${ofPhotos(t.you, t.photos)}`}
                  <span className="text-chalk-dim">
                    {` · Atlas ${t.atlasPlayed === 0 ? "–" : ofPhotos(t.atlas, t.atlasPlayed)}`}
                  </span>
                </span>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function CornersCard({
  result,
  place,
  streak,
  atlasTally,
  over,
  tally,
  best,
  newBest,
  friend,
  challenge,
  share,
  onward,
  onNext,
}: {
  result: FourCornersResult;
  place: string;
  streak: number;
  atlasTally: readonly [number, number];
  over: boolean;
  /** Once the run is over: its calls by quarter, for the 2×2 tally. */
  tally: Record<Corner, CornerTally> | null;
  best: number;
  newBest: boolean;
  /** On a friend's challenge: what they called here and, once the run is over, who won. */
  friend: { words: string; line: string | null } | null;
  /** A free run's Challenge a friend (or Send yours back), once it is over. */
  challenge: ReactNode;
  /** Today's run's share line, once it is over: shown in place of the next button. */
  share: ((href: string) => string) | null;
  /** The way on to the next of the day's compass games, beside that share. */
  onward: ReactNode;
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
      className="pointer-events-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-5"
    >
      <h2
        id="fc-verdict"
        className={`font-sign text-3xl font-extrabold leading-tight ${result.correct ? "text-sonar" : "text-flare"}`}
      >
        {result.correct ? "Right" : "Wrong"}
      </h2>
      <p className="mt-1 text-chalk">{fourCornersTruthLine(result)}</p>
      <p className="text-sm text-chalk-dim">{place}</p>
      {!result.correct && (
        <p className="text-sm text-chalk" data-testid="fc-miss-line">
          {fourCornersMissLine(result)}
        </p>
      )}
      <CornersSquare result={result} />
      <p className="mt-2 text-sm text-chalk-dim">
        {`${fourCornersAtlasLine(result)} Atlas this run: ${atlasRight} of ${played}.`}
      </p>
      {tally && <CornersTally tally={tally} />}
      {friend && (
        <p className="text-sm text-chalk-dim" data-testid="fc-friend">
          {friend.words}
        </p>
      )}
      {over && share && (
        <p className="mt-2 text-chalk">{`Today's run is over: ${inARow(streak)}.`}</p>
      )}
      {over && !share && friend?.line && (
        <p className="mt-2 text-chalk" data-testid="fc-challenge-line">
          {`Run over: ${inARow(streak)}. ${friend.line}`}
        </p>
      )}
      {over && !share && !friend && (
        <p className="mt-2 text-chalk">
          {`Run over: ${inARow(streak)}. `}
          {newBest ? "That's your new best!" : best > 0 ? `Your best is ${inARow(best)}.` : ""}
        </p>
      )}
      {share ? (
        <ShareDay shareText={share} freeHref="/four-corners" onward={onward} focus />
      ) : (
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <button
            ref={nextRef}
            type="button"
            onClick={onNext}
            className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
          >
            {over ? (friend ? "Start a fresh run" : "Start a new run") : "Next photo"}
          </button>
          {challenge}
        </div>
      )}
    </section>
  );
}

/**
 * Challenge a friend from a finished free run (src/lib/game/fcChallenge.ts): a link to the same
 * photos in the same order, with your run to beat. Answering a challenge, it sends one back, with
 * the head-to-head picture beside it.
 */
function ChallengeButton({
  seed,
  results,
  answering,
}: {
  seed: number;
  results: readonly FourCornersResult[];
  answering: FcChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () => fcChallengeText(seed, results, window.location.href, answering ?? undefined);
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
            headToHead={fcHeadToHead(results, answering, window.location.href)}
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
      onward={<CompassNext after="four-corners" day={day} now={now} />}
      now={now}
    />
  );
}
