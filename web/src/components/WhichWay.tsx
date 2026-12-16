"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type RefObject,
} from "react";

import { isShortcut } from "@/lib/controls";
import { seededShuffle } from "@/lib/game/daily";
import type { DailyRun } from "@/lib/game/dailyRuns";
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  dailyWayOrder,
  loadWayDay,
  rememberWayDay,
  resumeWayOrder,
  wayDailyShare,
} from "@/lib/game/wayDaily";
import {
  POINTS,
  POINT_KEYS,
  POINT_NAMES,
  flatBearing,
  formatBearing,
  initialWay,
  loadBestWay,
  pointHeading,
  pointOf,
  rememberWay,
  unfitPair,
  wayOver,
  wayReducer,
  type Point,
  type WayVerdict,
} from "@/lib/game/whichWay";
import {
  WAY_CHALLENGE_PARAM,
  friendMissPick,
  friendMissWords,
  parseWayChallenge,
  wayChallengeLine,
  wayChallengeOrder,
  wayChallengeText,
  wayHeadToHead,
  type WayChallenge,
  type WayRun,
} from "@/lib/game/wayChallenge";
import { formatDistance, type LngLat } from "@/lib/geo";
import { placeholderUrl, sources } from "@/lib/photoSources";
import { sendShare, type ShareOutcome } from "@/lib/share";
import type { RevealView } from "@/lib/reveal";
import type { Units } from "@/lib/units";
import { useUnits } from "@/lib/useUnits";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult, ShareDay } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import Globe from "./Globe";
import UnitsSwitch from "./UnitsSwitch";
import { HeadToHeadButton } from "./HeadToHeadButton";

type WhichWayProps = {
  deck: Deck;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that shuffles each run. */
  random?: () => number;
  /**
   * Today's journey (src/lib/game/wayDaily.ts): dealt from the UTC date, one try a day, picked
   * back up at the photo it stood at, with a share line at the end. Off, every run is a fresh
   * shuffle.
   */
  daily?: boolean;
  /** For tests: the clock that picks today's run. */
  now?: () => Date;
};

/** The compass's buttons on a three-by-three grid, north at the top; the middle is where you stand. */
const ROSE: readonly (Point | null)[] = ["NW", "N", "NE", "W", null, "E", "SW", "S", "SE"];

const ignorePin = () => {};

/** "1 stop", "4 stops". */
function stops(n: number): string {
  return `${n} stop${n === 1 ? "" : "s"}`;
}

/** Why a challenge link was set aside for a fresh run. */
export const WAY_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh run instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh run instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh run, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(WAY_CHALLENGE_PARAM)) return;
  url.searchParams.delete(WAY_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it travels the same journey, stop by stop.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

const at = (r: GameRecord): LngLat => ({ lng: r.photo.lng, lat: r.photo.lat });
const atlasAt = (r: GameRecord): LngLat | null =>
  r.atlas ? { lng: r.atlas.lng, lat: r.atlas.lat } : null;

/**
 * Which way? (src/lib/game/whichWay.ts): photo 1 is where you stand, photo 2 where you're
 * headed; pick the compass point you'd set off in. The reveal draws the route on the globe. A
 * right pick travels on, photo 2 becoming where you stand; the first wrong pick ends the run.
 */
export default function WhichWay({
  deck,
  loadRecords,
  random,
  daily = false,
  now,
}: WhichWayProps) {
  const [state, dispatch] = useReducer(wayReducer, initialWay);
  const [best, setBest] = useState(0);
  const [bestBeforeRun, setBestBeforeRun] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const units = useUnits();
  // Today's run: the day it was dealt for (kept when the clock passes midnight mid-run) and,
  // once it has ended, how it went, which shows instead of the game.
  const [day, setDay] = useState<string | null>(null);
  const [dayDone, setDayDone] = useState<DailyRun | null>(null);
  // A free run's seed, for the challenge link its end can send.
  const [seed, setSeed] = useState(0);
  // A friend's challenge this run answers: their journey, the run to beat and the pick it ended on.
  const [challenge, setChallenge] = useState<WayChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Deal a run; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        const kept = loadWayDay(today);
        setDay(today);
        if (kept?.ended) {
          setDayDone(kept);
          return;
        }
        dispatch({
          type: "start",
          order: resumeWayOrder(dailyWayOrder(deck.ids, today), kept),
          from: kept ?? undefined,
        });
        return;
      }
      const stored = loadBestWay();
      setBest(stored);
      setBestBeforeRun(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(WAY_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseWayChallenge(value, deck.ids);
      setNotice(linked && !linked.ok ? WAY_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        setSeed(linked.challenge.seed);
        dispatch({ type: "start", order: wayChallengeOrder(linked.challenge, deck.ids) });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      const fresh = Math.floor((random ?? Math.random)() * 2 ** 32);
      setSeed(fresh);
      dispatch({ type: "start", order: seededShuffle(deck.ids, fresh) });
    },
    [deck.ids, random, daily, now],
  );

  // The order is shuffled in the browser after hydration, never at build time.
  useEffect(() => {
    const id = requestAnimationFrame(() => start(true));
    return () => cancelAnimationFrame(id);
  }, [start]);

  const load = useCallback(
    (ids: string[]) => (loadRecords ? loadRecords(ids) : fetchRecords(deck, ids)),
    [deck, loadRecords],
  );

  // The two photos on screen and the next stop, so the next question opens without waiting.
  const wanted = useMemo(() => {
    if (state.phase !== "picking" && state.phase !== "answered") return [];
    return state.order.slice(state.index, state.index + 3);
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

  const playing = state.phase === "picking" || state.phase === "answered" ? state : null;
  const from = playing ? records.get(playing.order[playing.index]) : undefined;
  const to = playing ? records.get(playing.order[playing.index + 1]) : undefined;
  const upcoming = playing ? records.get(playing.order[playing.index + 2] ?? "") : undefined;

  // A stop in the same city, or nearly opposite on the planet, makes no fair heading: deal again.
  const unfit = state.phase === "picking" && !!from && !!to && unfitPair(at(from), at(to));
  useEffect(() => {
    if (unfit && to) dispatch({ type: "redeal", id: to.photo.id });
  }, [unfit, to]);

  useEffect(() => {
    if (upcoming) new Image().src = sources(upcoming.photo).src;
  }, [upcoming]);

  const answered = state.phase === "answered" ? state : null;
  const over = wayOver(state);
  const ready = state.phase === "picking" && !!from && !!to && !unfit;

  const choose = useCallback(
    (point: Point) => {
      if (state.phase !== "picking" || !from || !to || unfit) return;
      const action = {
        type: "picked",
        point,
        from: at(from),
        to: at(to),
        atlasFrom: atlasAt(from),
        atlasTo: atlasAt(to),
      } as const;
      const after = wayReducer(state, action);
      if (after.phase === "answered" && day) {
        // Today's run is kept after every pick, standing where a right pick takes you, so a
        // reload resumes the journey there and never deals it again.
        const right = after.verdict.correct;
        rememberWayDay(day, {
          streak: after.streak,
          atlasRight: after.atlasRight,
          atlasPlayed: after.atlasPlayed,
          ended: !right ? "miss" : after.index + 2 >= after.order.length ? "cleared" : null,
          at: right ? to.photo.id : from.photo.id,
        });
      } else if (after.phase === "answered" && after.verdict.correct && !challenge) {
        // Keep the run as the best after every right pick, so leaving mid-run keeps it. A
        // challenge's photos may have been seen before, so it is played for the friend only.
        setBest(rememberWay(after.streak));
      }
      dispatch(action);
    },
    [state, from, to, unfit, day, challenge],
  );

  // The number pad's layout picks a point: 8 is north, 9 north-east, 2 south.
  useEffect(() => {
    if (!ready) return;
    const byKey = new Map(POINTS.map((p) => [POINT_KEYS[p], p]));
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return;
      const point = byKey.get(e.key);
      if (point) choose(point);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, choose]);

  // The route: an arc from where you stand (pin 1) to where you were headed (the gold pin).
  const reveal = useMemo<RevealView | null>(
    () =>
      answered && from && to
        ? { truth: at(to), guesses: [{ actor: "player", at: at(from), label: "1" }] }
        : null,
    [answered, from, to],
  );

  const streak = state.phase === "idle" ? 0 : state.streak;
  // On the stop that ended the friend's run, once you have picked: the way they set off.
  const friendPick =
    challenge && answered
      ? friendMissPick(answered.order, answered.index, challenge, answered.verdict.bearing)
      : null;

  // Today's journey can also run out of stops when the last photos left make no fair question
  // from where you stand: keep it as travelled to the end.
  const dayCleared =
    state.phase === "cleared" && day !== null && state.order.length >= 2 ? state : null;
  useEffect(() => {
    if (!dayCleared || !day) return;
    const { streak, atlasRight, atlasPlayed } = dayCleared;
    rememberWayDay(day, { streak, atlasRight, atlasPlayed, ended: "cleared" });
  }, [dayCleared, day]);

  if (dayDone && day) return <WayDayResult day={day} entry={dayDone} now={now} />;

  if (dayCleared && day) {
    const { streak, atlasRight, atlasPlayed } = dayCleared;
    return (
      <WayDayResult
        day={day}
        entry={{ streak, atlasRight, atlasPlayed, ended: "cleared" }}
        now={now}
      />
    );
  }

  if (state.phase === "cleared") {
    const none = state.order.length < 2;
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
        <p className="text-sm text-gold">Which way?</p>
        <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
          {none ? "No photos to play yet" : "You travelled the whole world"}
        </h1>
        <p className="mt-4 text-lg text-chalk-dim">
          {none
            ? "Which way? needs at least two photos to deal."
            : `${stops(state.streak)} in a row, every photo the game has.`}
        </p>
        {!none && challenge && (
          <p className="mt-2 text-chalk">{wayChallengeLine(state.streak, challenge)}</p>
        )}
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
          {!none && (
            <ChallengeButton
              run={{
                order: state.order,
                index: state.index - 1,
                seed,
                streak: state.streak,
                miss: null,
              }}
              answering={challenge}
            />
          )}
          <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
            Back to the main game
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "picking"}
    >
      <h1 className="sr-only">{`Whereabout: Which way?, streak ${streak}`}</h1>

      {/* The globe waits under the photos and shows the route at each reveal. */}
      <div
        className="absolute inset-0 z-0 [&_#globe-pin-status]:sr-only"
        data-testid="way-globe"
        aria-hidden={answered ? undefined : true}
        inert={!answered}
      >
        <Globe pin={null} onPinChange={ignorePin} disabled reveal={reveal} className="h-full" />
      </div>

      <header
        className={`wb-bar relative z-20 flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6 ${answered ? "bg-gradient-to-b from-ocean-deep via-ocean-deep/80 to-transparent" : ""}`}
      >
        <div className="min-w-0">
          <Link
            href="/"
            className="font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">
            {day
              ? `Which way?, today's run (${day}): set off from photo 1 toward photo 2`
              : challenge
                ? `A friend's challenge: ${stops(challenge.streak)} in a row to beat`
                : "Which way?: set off from photo 1 toward photo 2"}
          </p>
          <Link
            href={daily ? "/which-way" : "/which-way/daily"}
            className="mt-0.5 inline-block text-sm text-gold underline underline-offset-2 hover:brightness-110"
          >
            {daily ? "Free runs" : "Today's run"}
          </Link>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          <GamesMenu screen="which-way" streakHref="/streak" />
          <ControlsHelp screen="which-way" />
          <dl className="text-right">
            <dt className="text-sm text-chalk-dim">Streak</dt>
            <dd className="font-sign tabular text-3xl font-bold leading-none" aria-live="polite">
              {streak}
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

      {!answered && (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col gap-2 bg-ocean-deep px-2 pb-2 md:px-6 md:pb-6 sideways:flex-row sideways:items-center sideways:pb-2">
          <div className="grid min-h-0 flex-1 grid-rows-2 sideways:h-full gap-2 md:grid-cols-2 md:grid-rows-1 md:gap-3 sideways:grid-cols-2 sideways:grid-rows-1">
            <WayPhoto n={1} record={from} caption="You are here" />
            <WayPhoto n={2} record={unfit ? undefined : to} caption="You're headed here" />
          </div>
          {notice && streak === 0 && (
            <p
              role="status"
              className="text-center text-sm text-chalk-dim sideways:max-w-32"
            >
              {notice}
            </p>
          )}
          <Compass ready={ready} onPick={choose} />
        </div>
      )}

      {error && (
        <p role="alert" className="absolute inset-x-4 bottom-4 z-40 text-center text-sm text-flare">
          {error}
        </p>
      )}

      {answered && from && to && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 md:inset-x-auto md:bottom-6 md:left-6 md:p-0">
          <WayCard
            key={answered.index}
            verdict={answered.verdict}
            atlas={answered.atlas}
            km={answered.km}
            from={from}
            to={to}
            streak={answered.streak}
            atlasTally={[answered.atlasRight, answered.atlasPlayed]}
            units={units}
            over={over}
            best={best}
            newBest={over && answered.streak > bestBeforeRun}
            daily={day}
            run={{
              order: answered.order,
              index: answered.index,
              seed,
              streak: answered.streak,
              miss: answered.verdict.correct ? null : answered.verdict.picked,
            }}
            challenge={challenge}
            friendPick={friendPick}
            onNext={over ? () => start() : () => dispatch({ type: "next" })}
          />
        </div>
      )}
    </main>
  );
}

function WayPhoto({
  n,
  record,
  caption,
}: {
  n: 1 | 2;
  record: GameRecord | undefined;
  caption: string;
}) {
  const photo = record?.photo;
  const src = photo ? sources(photo) : null;
  const blur = photo ? placeholderUrl(photo.imageUrl) : null;
  return (
    <figure
      className="wb-night relative m-0 min-h-0 overflow-hidden rounded-2xl border-2 border-graticule bg-graticule/40"
      data-testid={`way-photo-${n}`}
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
          sizes="(min-width: 768px) 50vw, 100vw"
          alt={`Photo ${n}: ${caption.toLowerCase()}`}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <figcaption className="absolute left-2 top-2 flex items-center gap-1.5">
        <span
          className={`rounded-full px-2.5 py-0.5 font-sign text-lg font-extrabold ${n === 1 ? "bg-ocean-deep/85" : "bg-gold text-ocean-deep"}`}
        >
          {n}
        </span>
        <span className="rounded-full bg-ocean-deep/85 px-2.5 py-0.5 text-sm">{caption}</span>
      </figcaption>
      {photo && (
        <a
          href={photo.credit.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-1 right-2 hidden max-w-[60%] truncate text-[11px] leading-6 text-chalk-dim underline decoration-graticule underline-offset-2 hover:text-chalk md:block"
        >
          Photo: {photo.credit.author}, {photo.credit.license}
        </a>
      )}
    </figure>
  );
}

/** The eight points around where you stand; the number pad's keys pick them too. */
function Compass({ ready, onPick }: { ready: boolean; onPick: (point: Point) => void }) {
  return (
    <div
      role="group"
      aria-label="Which way from photo 1 to photo 2?"
      className="mx-auto grid shrink-0 grid-cols-3 gap-1.5"
      data-testid="way-compass"
    >
      {ROSE.map((point, i) =>
        point === null ? (
          <span
            key="here"
            aria-hidden="true"
            className="flex h-11 w-16 items-center justify-center rounded-full border border-graticule text-xs text-chalk-dim md:h-12 md:w-20"
          >
            from 1
          </span>
        ) : (
          <button
            key={point}
            type="button"
            onClick={() => onPick(point)}
            disabled={!ready}
            aria-label={`${point}, headed ${POINT_NAMES[point]}`}
            aria-keyshortcuts={POINT_KEYS[point]}
            data-point={point}
            className={`h-11 w-16 rounded-full font-sign text-lg font-extrabold transition disabled:cursor-wait disabled:opacity-50 md:h-12 md:w-20 ${i % 2 === 1 ? "bg-gold text-ocean-deep enabled:hover:brightness-110" : "border-2 border-gold/70 text-gold enabled:hover:bg-gold/10"}`}
          >
            {point}
          </button>
        ),
      )}
    </div>
  );
}

/** A compass dial: the true heading as a gold needle, your pick's wedge, and Atlas's pick as a dot. */
function Dial({
  verdict,
  atlas,
  friend,
}: {
  verdict: WayVerdict;
  atlas: WayVerdict | null;
  /** The friend's wrong pick on this stop, drawn as a ring at its point. */
  friend: Point | null;
}) {
  const R = 30;
  const polar = (deg: number, r: number) => {
    const rad = (deg * Math.PI) / 180;
    return [36 + r * Math.sin(rad), 36 - r * Math.cos(rad)] as const;
  };
  const pick = pointHeading(verdict.picked);
  const [x1, y1] = polar(pick - 22.5, R);
  const [x2, y2] = polar(pick + 22.5, R);
  const [nx, ny] = polar(verdict.bearing, R - 3);
  return (
    <svg
      viewBox="0 0 72 72"
      className="h-16 w-16 shrink-0 md:h-[72px] md:w-[72px]"
      aria-hidden="true"
      data-testid="way-dial"
    >
      <circle cx="36" cy="36" r={R} fill="none" strokeWidth="2" className="stroke-chalk/25" />
      <path
        d={`M36 36 L${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2} Z`}
        className={verdict.correct ? "fill-sonar/35" : "fill-flare/40"}
      />
      {POINTS.map((p) => {
        const [tx, ty] = polar(pointHeading(p), R + 0.5);
        const [ix, iy] = polar(pointHeading(p), R - 4);
        return (
          <line
            key={p}
            x1={ix}
            y1={iy}
            x2={tx}
            y2={ty}
            strokeWidth="1.5"
            className="stroke-chalk/50"
          />
        );
      })}
      <text x="36" y="13" textAnchor="middle" fontSize="8" className="fill-chalk-dim">
        N
      </text>
      <line
        x1="36"
        y1="36"
        x2={nx}
        y2={ny}
        strokeWidth="3"
        strokeLinecap="round"
        className="stroke-gold"
      />
      <circle cx="36" cy="36" r="3" className="fill-gold" />
      {friend && (
        <circle
          cx={polar(pointHeading(friend), R)[0]}
          cy={polar(pointHeading(friend), R)[1]}
          r="4.5"
          fill="none"
          strokeWidth="2"
          className="stroke-flare"
          data-testid="way-dial-friend"
        />
      )}
      {atlas && (
        <circle
          cx={polar(pointHeading(atlas.picked), R)[0]}
          cy={polar(pointHeading(atlas.picked), R)[1]}
          r="3.5"
          className="fill-sonar stroke-ocean-deep"
          strokeWidth="1"
        />
      )}
    </svg>
  );
}

function WayCard({
  verdict,
  atlas,
  km,
  from,
  to,
  streak,
  atlasTally,
  units,
  over,
  best,
  newBest,
  daily,
  run,
  challenge,
  friendPick,
  onNext,
}: {
  verdict: WayVerdict;
  atlas: WayVerdict | null;
  km: number;
  from: GameRecord;
  to: GameRecord;
  streak: number;
  atlasTally: readonly [number, number];
  units: Units;
  over: boolean;
  best: number;
  newBest: boolean;
  /** Today's run's day, when this is it: its end shares the day instead of starting again. */
  daily: string | null;
  /** The run as it stands, for the challenge link its end can send. */
  run: WayRun;
  /** The friend's challenge this run answers, if it is one. */
  challenge: WayChallenge | null;
  /** On the stop that ended the friend's run: the way they set off. */
  friendPick: Point | null;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  const truthName = POINT_NAMES[verdict.truth];
  const pickName = POINT_NAMES[verdict.picked];
  const route = `${to.photo.place} is ${truthName} of ${from.photo.place}: the shortest route sets off at ${formatBearing(verdict.bearing)}, ${formatDistance(km, units)} away.`;
  const flat = pointOf(flatBearing(at(from), at(to)));
  const [atlasRight, atlasPlayed] = atlasTally;

  return (
    <section
      aria-labelledby="way-verdict"
      className="pointer-events-auto max-h-[45dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:max-h-[calc(100dvh-9rem)] md:w-[min(28rem,34vw)] md:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="way-verdict"
          className={`font-sign text-3xl font-extrabold leading-tight ${verdict.correct ? "text-sonar" : "text-flare"}`}
        >
          {verdict.edge ? "Close enough" : verdict.correct ? "Right" : "Wrong"}
        </h2>
        <UnitsSwitch />
      </div>
      <div className="mt-1 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-chalk">{route}</p>
          {verdict.edge && (
            <p className="mt-1 text-sm text-chalk-dim">
              {`That's on the line between ${truthName} and ${pickName}, so ${pickName} counts.`}
            </p>
          )}
          {!verdict.correct && (
            <p className="mt-1 text-sm text-chalk-dim">{`You picked ${pickName}.`}</p>
          )}
          {flat !== verdict.truth && (
            <p className="mt-1 text-sm text-chalk-dim">
              {`On a flat map it looks ${POINT_NAMES[flat]}, but the globe's shortest route heads ${truthName}.`}
            </p>
          )}
        </div>
        <Dial verdict={verdict} atlas={atlas} friend={friendPick} />
      </div>
      {atlas && (
        <p className="mt-2 text-sm text-chalk-dim">
          {`Atlas picked ${POINT_NAMES[atlas.picked]}${atlas.correct ? " and got it" : ", wrong"}. `}
          {`Atlas this run: ${atlasRight} of ${stops(atlasPlayed)}.`}
        </p>
      )}
      {friendPick && <p className="mt-2 text-sm text-chalk">{friendMissWords(friendPick)}</p>}
      {challenge && verdict.correct && streak === challenge.streak + 1 && (
        <p className="mt-2 font-semibold text-sonar">
          {`That beats your friend's ${challenge.streak} in a row!`}
        </p>
      )}
      {over && daily && (
        <p className="mt-2 text-chalk">{`Today's run is over: ${stops(streak)} in a row.`}</p>
      )}
      {over && !daily && (
        <p className="mt-2 text-chalk">
          {`Run over: ${stops(streak)} in a row. `}
          {challenge
            ? wayChallengeLine(streak, challenge)
            : newBest
              ? "That's your new best!"
              : best > 0
                ? `Your best is ${stops(best)}.`
                : ""}
        </p>
      )}
      {over && daily && (
        <ShareDay
          shareText={(href) =>
            wayDailyShare(daily, { streak, atlasRight, atlasPlayed, ended: "miss" }, href)
          }
          freeHref="/which-way"
          focus
        />
      )}
      {over && !daily && (
        // The run's end has the most to say, so on a short phone the card scrolls: its two
        // buttons stay pinned to the card's foot, in reach, while the words scroll above them.
        <div className="sticky -bottom-4 z-10 -mx-4 mt-3 flex flex-wrap items-start gap-x-3 gap-y-2 bg-ocean-deep px-4 py-2 md:static md:mx-0 md:bg-transparent md:p-0">
          <NextButton
            nextRef={nextRef}
            onNext={onNext}
            label={challenge ? "Play a fresh run" : "Start a new run"}
          />
          <ChallengeButton run={run} answering={challenge} />
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {!over && <NextButton nextRef={nextRef} onNext={onNext} label="Travel on" />}
        <p className="min-w-0 text-[11px] text-chalk-dim">
          {[from, to].map((r, i) => (
            <a
              key={r.photo.id}
              href={r.photo.credit.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="block truncate leading-6 underline decoration-graticule underline-offset-2 hover:text-chalk"
            >
              {`Photo ${i + 1}: ${r.photo.credit.author}, ${r.photo.credit.license}`}
            </a>
          ))}
        </p>
      </div>
    </section>
  );
}

function NextButton({
  nextRef,
  onNext,
  label,
}: {
  nextRef: RefObject<HTMLButtonElement | null>;
  onNext: () => void;
  label: string;
}) {
  return (
    <button
      ref={nextRef}
      type="button"
      onClick={onNext}
      className="shrink-0 rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
    >
      {label}
    </button>
  );
}

/**
 * Challenge a friend from a finished run (src/lib/game/wayChallenge.ts): a link to the same
 * journey, the run to beat and the pick that ended it. Answering a challenge, it sends one back.
 */
function ChallengeButton({ run, answering }: { run: WayRun; answering: WayChallenge | null }) {
  const [sent, setSent] = useState("");
  async function send() {
    const text = wayChallengeText(run, window.location.href, answering ?? undefined);
    setSent(CHALLENGE_NOTE[await sendShare(text, navigator)]);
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
            headToHead={wayHeadToHead(run, answering, window.location.href)}
            replyText={() => wayChallengeText(run, window.location.href, answering)}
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

/** Today's Which way? once it has ended. */
function WayDayResult({ day, entry, now }: { day: string; entry: DailyRun; now?: () => Date }) {
  const cleared = entry.ended === "cleared";
  return (
    <DailyRunResult
      game="Which way?"
      day={day}
      headline={cleared ? "You travelled the whole world" : `${stops(entry.streak)} in a row`}
      summary={
        (cleared
          ? `${stops(entry.streak)} in a row, as far as today's photos go.`
          : "That's today's journey travelled.") +
        (entry.atlasPlayed > 0
          ? ` Atlas got ${entry.atlasRight} of the ${stops(entry.atlasPlayed)} it played.`
          : "")
      }
      shareText={(href) => wayDailyShare(day, entry, href)}
      freeHref="/which-way"
      now={now}
    />
  );
}
