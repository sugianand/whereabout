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
import { formatLat, latStripPos } from "@/lib/game/equator";
import {
  BEST_HEMISPHERE_KEY,
  BEST_HEMI_TROPICS_KEY,
  HEMISPHERES,
  HEMI_NAME,
  HEMI_SLIP_DEG,
  dealHemiPractice,
  dealHemisphere,
  hemisphereOver,
  hemisphereReducer,
  hemisphereTally,
  hemisphereTotals,
  initialHemisphere,
  kmFromEquator,
  loadBestHemisphere,
  rememberHemisphere,
  tropicsMap,
  type Hemisphere,
  type HemisphereMap,
  type HemisphereResult,
} from "@/lib/game/hemisphere";
import type { SideTally } from "@/lib/game/eastWest";
import {
  dailyHemiOrder,
  hemiCall,
  hemiDailyShare,
  hemiDayEnded,
  hemiDayResults,
  hemiResume,
  loadHemiDay,
  rememberHemiDay,
} from "@/lib/game/hemiDaily";
import {
  HEMI_CHALLENGE_PARAM,
  hemiChallengeLine,
  hemiChallengeOrder,
  hemiChallengeText,
  hemiFriendWords,
  hemiHeadToHead,
  parseHemiChallenge,
  type HemiChallenge,
} from "@/lib/game/hemiChallenge";
import { hemiPracticeSide, hemiSideWords, keepHemiCall, loadHemiCalls } from "@/lib/game/hemiSense";
import { formatDistance } from "@/lib/geo";
import { placeholderUrl, sources } from "@/lib/photoSources";
import type { Units } from "@/lib/units";
import { useUnits } from "@/lib/useUnits";
import { sendShare, type ShareOutcome } from "@/lib/share";

import CompassNext from "./CompassNext";
import ControlsHelp from "./ControlsHelp";
import { DailyRunResult, ShareDay } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import { HeadToHeadButton } from "./HeadToHeadButton";

type NorthOrSouthProps = {
  deck: Deck;
  /** Each dealable photo's latitude, and Atlas's pin's (`bundledHemisphere`). */
  hemisphere: HemisphereMap;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that picks each run's seed. */
  random?: () => number;
  /**
   * Today's run (src/lib/game/hemiDaily.ts): dealt from the UTC date, one try a day, each call
   * kept so a reload picks up at the next photo. It never touches the free runs' best.
   */
  daily?: boolean;
  /**
   * Near the line: runs dealt only from photos inside the tropics, where the sun and the seasons
   * tell least, with a best of their own.
   */
  nearTheLine?: boolean;
  /**
   * A practice run (src/lib/game/hemiSense.ts): photos weighted to the side you miss most, dealt
   * from the calls this browser keeps. It never counts as a best and sends no challenge.
   */
  practice?: boolean;
  /** For tests: the clock that picks today's run. */
  now?: () => Date;
};

/** Today's run once it has ended: its calls, and how it ended. */
interface HemiDayOver {
  results: readonly HemisphereResult[];
  ended: "miss" | "cleared";
}

/** 1 calls north and 2 south, in the order the buttons show them. */
const KEY_SIDE: Record<string, Hemisphere> = Object.fromEntries(
  HEMISPHERES.map((side, i) => [String(i + 1), side]),
);

/** Why a challenge link was set aside for a fresh run. */
export const HEMI_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh run instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh run instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh run, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(HEMI_CHALLENGE_PARAM)) return;
  url.searchParams.delete(HEMI_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it plays this run's photos, in the same order.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

/** "1 in a row", "4 in a row". */
const inARow = (n: number) => `${n} in a row`;

/** The answer in a line: the photo's latitude and the side of the equator it is on. */
export function hemisphereTruthLine(r: HemisphereResult): string {
  return `${formatLat(r.lat)}: ${r.truth === "north" ? "north" : "south"} of the equator.`;
}

/** What Atlas called, from the side its own pin is on. */
export function hemisphereAtlasLine(r: HemisphereResult, units: Units = "km"): string {
  if (r.atlas === null || r.atlasLat === null) return "Atlas never pinned this photo.";
  const head = `Atlas called ${r.atlas}, from its pin at ${formatLat(r.atlasLat)}`;
  if (r.atlas === r.truth) return `${head}, and got it.`;
  // A wrong side from a pin near the line is a slip; from far over it, Atlas was fooled outright.
  const over = `its pin ${formatDistance(kmFromEquator(r.atlasLat), units)} over the line`;
  return Math.abs(r.atlasLat) < HEMI_SLIP_DEG
    ? `${head}, wrong: a slip, ${over}.`
    : `${head}, wrong: a wild miss, ${over}.`;
}

/**
 * On your miss, how far over the equator the photo sat, in the player's units: a slip within
 * `HEMI_SLIP_DEG` of the line, as Atlas's line reads, or a wild miss. Null on a right call.
 */
export function hemisphereMissLine(r: HemisphereResult, units: Units = "km"): string | null {
  if (r.correct) return null;
  const far = formatDistance(kmFromEquator(r.lat), units);
  const kind = Math.abs(r.lat) < HEMI_SLIP_DEG ? "a slip" : "a wild miss";
  return `Your call crossed the equator: the photo sat ${far} ${r.truth} of it, ${kind}.`;
}

/**
 * North or south? (src/lib/game/hemisphere.ts): one photo at a time, called north or south of
 * the equator by tapping a side or pressing 1 or 2. A run plays on while the calls are right and
 * ends at the first miss; the best run is kept in this browser.
 */
export default function NorthOrSouth({
  deck,
  hemisphere: catalog,
  loadRecords,
  random,
  daily = false,
  nearTheLine = false,
  practice = false,
  now,
}: NorthOrSouthProps) {
  // The deck this page deals from: the whole catalog, or near the line only the tropics.
  const hemisphere = useMemo(
    () => (nearTheLine ? tropicsMap(catalog) : catalog),
    [catalog, nearTheLine],
  );
  const bestKey = nearTheLine ? BEST_HEMI_TROPICS_KEY : BEST_HEMISPHERE_KEY;
  const [state, dispatch] = useReducer(hemisphereReducer, initialHemisphere);
  const [best, setBest] = useState(0);
  // The best before this run, so its end can say when it was beaten.
  const [bestBeforeRun, setBestBeforeRun] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // Today's run: the day it was dealt for (kept when the clock passes midnight mid-run) and,
  // once it has ended, how it went, which shows instead of the game.
  const [day, setDay] = useState<string | null>(null);
  const [dayOver, setDayOver] = useState<HemiDayOver | null>(null);
  // A friend's challenge this run answers (src/lib/game/hemiChallenge.ts), the notice when a link
  // was set aside, and the seed this run was dealt from, which a challenge link carries.
  const [challenge, setChallenge] = useState<HemiChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [seed, setSeed] = useState(0);
  // A practice run's side, as it was dealt; null when there was nothing to practise yet.
  const [practising, setPractising] = useState<Hemisphere | null>(null);

  /** Deal a run; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        const order = dailyHemiOrder(hemisphere, today);
        const kept = hemiResume(order, loadHemiDay(today)?.calls, hemisphere);
        const ended = hemiDayEnded(kept, order);
        setDay(today);
        if (ended) {
          setDayOver({ results: hemiDayResults(kept), ended });
          return;
        }
        dispatch({ type: "start", order, from: hemiDayResults(kept) });
        return;
      }
      if (practice) {
        // Dealt from what this browser keeps now, so a run after a practice one follows it.
        const side = hemiPracticeSide(loadHemiCalls());
        setPractising(side);
        const dealt = Math.floor((random ?? Math.random)() * 2 ** 32);
        dispatch({ type: "start", order: side ? dealHemiPractice(hemisphere, side, dealt) : [] });
        return;
      }
      const stored = loadBestHemisphere(bestKey);
      setBest(stored);
      setBestBeforeRun(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(HEMI_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseHemiChallenge(value, hemisphere);
      setNotice(linked && !linked.ok ? HEMI_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        setSeed(linked.challenge.seed);
        dispatch({ type: "start", order: hemiChallengeOrder(linked.challenge, hemisphere) });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      const dealt = Math.floor((random ?? Math.random)() * 2 ** 32);
      setSeed(dealt);
      dispatch({ type: "start", order: dealHemisphere(hemisphere, dealt) });
    },
    [hemisphere, random, daily, practice, now, bestKey],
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
    (side: Hemisphere) => {
      if (state.phase !== "picking" || !record) return;
      const entry = hemisphere[record.photo.id];
      if (!entry) return;
      const action = { type: "picked", side, entry } as const;
      const after = hemisphereReducer(state, action);
      // Every call feeds Your sense of the hemispheres on Your map, kept once as it is made.
      if (after.phase === "answered") keepHemiCall(after.results.at(-1)!);
      if (day) {
        // Today's run keeps every call the moment it is made, the miss that ends it too.
        if (after.phase === "answered") {
          rememberHemiDay(
            day,
            after.results.map((r) =>
              hemiCall(r.id, r.picked, { lat: r.lat, atlasLat: r.atlasLat }),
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
        setBest(rememberHemisphere(hemisphereTotals(after.results).streak, bestKey));
      }
      dispatch(action);
    },
    [state, record, hemisphere, day, challenge, practice, bestKey],
  );

  // 1 and 2 make the call from the keyboard.
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      const side = KEY_SIDE[e.key];
      if (!side || !isShortcut(e)) return;
      e.preventDefault();
      choose(side);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, choose]);

  if (day && dayOver) return <HemiDayResult day={day} over={dayOver} now={now} />;
  if (day && state.phase === "cleared" && state.order.length > 0) {
    return (
      <HemiDayResult day={day} over={{ results: state.results, ended: "cleared" }} now={now} />
    );
  }

  if (state.phase === "cleared") {
    const none = state.order.length === 0;
    const { streak } = hemisphereTotals(state.results);
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
        <p className="text-sm text-gold">North or south?</p>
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
              ? "A practice run is dealt from the side you miss most. Miss a call in North or south? first."
              : "North or south? needs photos from both sides of the equator to deal a run."
            : `${inARow(streak)}, every photo the run could deal.`}
        </p>
        {challenge && !none && (
          <p className="mt-2 text-chalk" data-testid="hemi-challenge-line">
            {hemiChallengeLine(streak, challenge)}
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
              href="/north-or-south"
              className="text-chalk-dim underline underline-offset-2 hover:text-chalk"
            >
              Play North or south?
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
  const totals = hemisphereTotals(results);
  const answered = state.phase === "answered" ? results[results.length - 1] : null;
  const over = hemisphereOver(state);

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "picking"}
    >
      <h1 className="sr-only">{`Whereabout: North or south?${practice ? ", practice" : ""}, streak ${totals.streak}`}</h1>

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
              ? `North or south?, today's run (${day}): which side of the equator?`
              : challenge
                ? `A friend's challenge: ${inARow(challenge.streak)} to beat.`
                : practice && practising
                  ? `North or south?, practice: mostly ${hemiSideWords(practising)}, the side you miss most. It never counts as a best.`
                  : nearTheLine
                    ? "North or south? near the line: every photo is inside the tropics."
                    : "North or south? Which side of the equator was it taken on?"}
          </p>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
            {(daily || nearTheLine || practice
              ? [["/north-or-south", "Free runs"]]
              : [
                  ["/north-or-south/daily", "Today's run"],
                  ["/north-or-south/near-the-line", "Near the line"],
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
          <GamesMenu screen="north-or-south" streakHref="/streak" />
          <ControlsHelp screen="north-or-south" />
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

      <HemispherePhoto record={record} answered={answered} />

      {!answered && (
        <div
          role="group"
          aria-label="Which side of the equator"
          className="grid grid-cols-2 gap-2 px-2 pb-3 md:mx-auto md:w-full md:max-w-xl md:gap-3 md:pb-6"
        >
          {HEMISPHERES.map((side, i) => (
            <button
              key={side}
              type="button"
              onClick={() => choose(side)}
              disabled={!ready}
              data-testid={`hemi-${side}`}
              aria-keyshortcuts={String(i + 1)}
              className="flex min-w-0 flex-col items-center rounded-2xl bg-gold px-1 py-3 text-ocean-deep transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
            >
              <span className="font-sign text-xl font-extrabold leading-tight md:text-2xl">
                {HEMI_NAME[side]}
              </span>{" "}
              <span className="text-xs leading-tight">
                {side === "north" ? "of the equator ↑" : "of the equator ↓"}
              </span>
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
          <HemisphereCard
            key={results.length}
            result={answered}
            place={record.photo.place}
            streak={totals.streak}
            atlasTally={[totals.atlasRight, totals.atlasPlayed]}
            over={over}
            tally={over ? hemisphereTally(results) : null}
            best={practice ? 0 : best}
            newBest={!challenge && !practice && over && totals.streak > bestBeforeRun}
            friend={
              challenge
                ? {
                    words: hemiFriendWords(challenge, results.length - 1, answered.truth),
                    line: over ? hemiChallengeLine(totals.streak, challenge) : null,
                  }
                : null
            }
            challenge={
              over && !day && !practice ? (
                <ChallengeButton seed={seed} results={results} answering={challenge} />
              ) : null
            }
            share={
              over && day ? (href: string) => hemiDailyShare(day, results, "miss", href) : null
            }
            onward={over && day ? <CompassNext after="north-or-south" day={day} now={now} /> : null}
            onNext={over ? () => start() : () => dispatch({ type: "next" })}
          />
        </div>
      )}
    </main>
  );
}

function HemispherePhoto({
  record,
  answered,
}: {
  record: GameRecord | undefined;
  answered: HemisphereResult | null;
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
        data-testid="hemi-photo"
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
 * The answer drawn from pole to pole: the photo's side of the equator lit, the photo marked above
 * the line and Atlas's pin below it, so how near the equator a call was reads at a glance on a
 * phone. Hidden from screen readers, since the card says both latitudes.
 */
export function HemiStrip({ result }: { result: HemisphereResult }) {
  const pct = (x: number) => `${x * 100}%`;
  // Keep a mark's pill inside the card when the spot is near a pole.
  const at = (lat: number) => pct(Math.min(0.94, Math.max(0.06, latStripPos(lat))));
  return (
    <div className="mt-3" aria-hidden="true" data-testid="hemi-strip">
      <div className="relative h-14">
        <span
          data-testid="hemi-strip-photo"
          className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-1.5 py-px text-[11px] font-semibold text-ocean-deep"
          style={{ left: at(result.lat) }}
        >
          Photo
        </span>
        <div className="absolute inset-x-0 top-1/2 flex h-3 -translate-y-1/2 overflow-hidden rounded-full">
          {(["south", "north"] as const).map((side) => (
            <span
              key={side}
              data-side={side}
              className={`h-full w-1/2 ${side === "north" ? "border-l-2 border-chalk/60" : ""} ${side === result.truth ? "bg-gold/70" : "bg-chalk/15"}`}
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
              data-testid="hemi-strip-atlas"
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

/** The fraction a side's row shows: right calls of photos, or a dash when there were none. */
function ofPhotos(right: number, of: number): string {
  return of === 0 ? "–" : `${right}/${of}`;
}

/**
 * A finished run summed up by side, north above south as on a map: on each side of the equator,
 * the photos you called right beside Atlas's on the photos it pinned there.
 */
export function HemiTally({ tally }: { tally: Record<Hemisphere, SideTally> }) {
  return (
    <ul
      aria-label="This run by side"
      data-testid="hemi-tally"
      className="mt-3 overflow-hidden rounded-md border border-chalk/40 text-xs"
    >
      {HEMISPHERES.map((side) => {
        const t = tally[side];
        const atlas =
          t.atlasPlayed === 0 ? "Atlas sat these out" : `Atlas ${t.atlas} of ${t.atlasPlayed}`;
        return (
          <li
            key={side}
            data-side={side}
            className={`flex items-baseline justify-between gap-2 px-2 py-1.5 ${t.photos === 0 ? "text-chalk-dim" : "text-chalk"} ${side === "south" ? "border-t-2 border-chalk/60" : ""}`}
          >
            <span className="font-semibold">{HEMI_NAME[side]}</span>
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

function HemisphereCard({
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
  result: HemisphereResult;
  place: string;
  streak: number;
  atlasTally: readonly [number, number];
  over: boolean;
  /** Once the run is over: its calls by side, for the tally. */
  tally: Record<Hemisphere, SideTally> | null;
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
  const units = useUnits();
  return (
    <section
      aria-labelledby="hemi-verdict"
      className="pointer-events-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-5"
    >
      <h2
        id="hemi-verdict"
        className={`font-sign text-3xl font-extrabold leading-tight ${result.correct ? "text-sonar" : "text-flare"}`}
      >
        {result.correct ? "Right" : "Wrong"}
      </h2>
      <p className="mt-1 text-chalk">{hemisphereTruthLine(result)}</p>
      <p className="text-sm text-chalk-dim">{place}</p>
      {!result.correct && (
        <p className="text-sm text-chalk" data-testid="hemi-miss-line">
          {hemisphereMissLine(result, units)}
        </p>
      )}
      <HemiStrip result={result} />
      <p className="mt-2 text-sm text-chalk-dim">
        {`${hemisphereAtlasLine(result, units)} Atlas this run: ${atlasRight} of ${played}.`}
      </p>
      {tally && <HemiTally tally={tally} />}
      {friend && (
        <p className="text-sm text-chalk-dim" data-testid="hemi-friend">
          {friend.words}
        </p>
      )}
      {over && share && (
        <p className="mt-2 text-chalk">{`Today's run is over: ${inARow(streak)}.`}</p>
      )}
      {over && !share && friend?.line && (
        <p className="mt-2 text-chalk" data-testid="hemi-challenge-line">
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
        <ShareDay shareText={share} freeHref="/north-or-south" onward={onward} focus />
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
 * Challenge a friend from a finished free run (src/lib/game/hemiChallenge.ts): a link to the same
 * photos in the same order, with your run to beat. Answering a challenge, it sends one back, with
 * the head-to-head picture beside it.
 */
function ChallengeButton({
  seed,
  results,
  answering,
}: {
  seed: number;
  results: readonly HemisphereResult[];
  answering: HemiChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () => hemiChallengeText(seed, results, window.location.href, answering ?? undefined);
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
            headToHead={hemiHeadToHead(results, answering, window.location.href)}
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

/** Today's North or south? once it has ended. */
function HemiDayResult({ day, over, now }: { day: string; over: HemiDayOver; now?: () => Date }) {
  const { streak, atlasRight, atlasPlayed } = hemisphereTotals(over.results);
  const cleared = over.ended === "cleared";
  return (
    <DailyRunResult
      game="North or south?"
      day={day}
      headline={cleared ? "You called every photo" : inARow(streak)}
      summary={
        (cleared
          ? `${inARow(streak)}, every photo today's run could deal.`
          : "That's today's run played.") +
        (atlasPlayed > 0 ? ` Atlas got ${atlasRight} of the ${atlasPlayed} it called.` : "")
      }
      shareText={(href) => hemiDailyShare(day, over.results, over.ended, href)}
      freeHref="/north-or-south"
      onward={<CompassNext after="north-or-south" day={day} now={now} />}
      now={now}
    />
  );
}
