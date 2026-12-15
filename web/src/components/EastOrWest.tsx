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
  BEST_EAST_WEST_KEY,
  BEST_EW_GREENWICH_KEY,
  GREENWICH_NEAR_DEG,
  MERIDIAN_SIDES,
  MERIDIAN_SIDE_NAME,
  MERIDIAN_SLIP_DEG,
  dealEastWest,
  dealEwPractice,
  eastWestOver,
  eastWestReducer,
  eastWestTotals,
  greenwichMap,
  initialEastWest,
  lngStripPos,
  loadBestEastWest,
  meridianTally,
  nearestMeridian,
  rememberEastWest,
  type EastWestMap,
  type EastWestResult,
  type MeridianSide,
  type SideTally,
} from "@/lib/game/eastWest";
import {
  dailyEwOrder,
  ewCall,
  ewDailyShare,
  ewDayEnded,
  ewDayResults,
  ewResume,
  loadEwDay,
  rememberEwDay,
} from "@/lib/game/ewDaily";
import {
  EW_CHALLENGE_PARAM,
  ewChallengeLine,
  ewChallengeOrder,
  ewChallengeText,
  ewFriendWords,
  ewHeadToHead,
  parseEwChallenge,
  type EwChallenge,
} from "@/lib/game/ewChallenge";
import { formatLongitude } from "@/lib/game/lineUp";
import {
  keepMeridianCall,
  loadMeridianCalls,
  meridianPracticeSide,
  meridianSideWords,
} from "@/lib/game/meridianSense";
import { placeholderUrl, sources } from "@/lib/photoSources";
import { sendShare, type ShareOutcome } from "@/lib/share";

import CompassNext from "./CompassNext";
import ControlsHelp from "./ControlsHelp";
import { DailyRunResult, ShareDay } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import { HeadToHeadButton } from "./HeadToHeadButton";

type EastOrWestProps = {
  deck: Deck;
  /** Each dealable photo's longitude, and Atlas's pin's (`bundledEastWest`). */
  eastWest: EastWestMap;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that picks each run's seed. */
  random?: () => number;
  /**
   * Today's run (src/lib/game/ewDaily.ts): dealt from the UTC date, one try a day, each call kept
   * so a reload picks up at the next photo. It never touches the free runs' best.
   */
  daily?: boolean;
  /**
   * Near Greenwich: runs dealt only from photos within `GREENWICH_NEAR_DEG` of the prime meridian,
   * where Britain, Spain and Ghana sit west and France and Nigeria east, with a best of their own.
   */
  nearGreenwich?: boolean;
  /**
   * A practice run (src/lib/game/meridianSense.ts): photos weighted to the side you miss most,
   * dealt from the calls this browser keeps. It never counts as a best and sends no challenge.
   */
  practice?: boolean;
  /** For tests: the clock that picks today's run. */
  now?: () => Date;
};

/** Today's run once it has ended: its calls, and how it ended. */
interface EwDayOver {
  results: readonly EastWestResult[];
  ended: "miss" | "cleared";
}

/** 1 calls west and 2 east, in the order the buttons show them: west on the left, as on a map. */
const KEY_SIDE: Record<string, MeridianSide> = Object.fromEntries(
  MERIDIAN_SIDES.map((side, i) => [String(i + 1), side]),
);

/** Why a challenge link was set aside for a fresh run. */
export const EW_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh run instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh run instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh run, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(EW_CHALLENGE_PARAM)) return;
  url.searchParams.delete(EW_CHALLENGE_PARAM);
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

/** The answer in a line: the photo's longitude and the side of Greenwich it is on. */
export function eastWestTruthLine(r: EastWestResult): string {
  return `${formatLongitude(r.lng)}: ${r.truth} of Greenwich.`;
}

/** Degrees of longitude past a meridian: a tenth under 10°, whole degrees beyond. */
const formatDegrees = (deg: number) => `${deg < 10 ? deg.toFixed(1) : Math.round(deg)}°`;

/** What Atlas called, from the side its own pin is on. */
export function eastWestAtlasLine(r: EastWestResult): string {
  if (r.atlas === null || r.atlasLng === null) return "Atlas never pinned this photo.";
  const head = `Atlas called ${r.atlas}, from its pin at ${formatLongitude(r.atlasLng)}`;
  if (r.atlas === r.truth) return `${head}, and got it.`;
  // A wrong side from a pin just over a line is a slip; from far over it, Atlas was fooled outright.
  const { meridian, deg } = nearestMeridian(r.atlasLng);
  const past = `its pin ${formatDegrees(deg)} past ${meridian === "greenwich" ? "Greenwich" : "the 180th meridian"}`;
  return deg < MERIDIAN_SLIP_DEG
    ? `${head}, wrong: a slip, ${past}.`
    : `${head}, wrong: a wild miss, ${past}.`;
}

/**
 * On your miss, the meridian your call crossed and how far over it the photo sat: Greenwich, or
 * the 180th when the photo is nearer that, a slip within `MERIDIAN_SLIP_DEG` as Atlas's line
 * reads. Null on a right call.
 */
export function eastWestMissLine(r: EastWestResult): string | null {
  if (r.correct) return null;
  const { meridian, deg } = nearestMeridian(r.lng);
  const greenwich = meridian === "greenwich";
  // Past the 180th the sides turn round: 178° E is west of it.
  const east = greenwich ? r.lng > 0 : r.lng < 0;
  const line = greenwich ? "Greenwich" : "the 180th meridian";
  return `Your call crossed ${line}: the photo sat ${formatDegrees(deg)} ${east ? "east" : "west"} of it, ${deg < MERIDIAN_SLIP_DEG ? "a slip" : "a wild miss"}.`;
}

/**
 * East or west? (src/lib/game/eastWest.ts): one photo at a time, called west or east of the prime
 * meridian by tapping a side or pressing 1 or 2. A run plays on while the calls are right and ends
 * at the first miss; the best run is kept in this browser.
 */
export default function EastOrWest({
  deck,
  eastWest: catalog,
  loadRecords,
  random,
  daily = false,
  nearGreenwich = false,
  practice = false,
  now,
}: EastOrWestProps) {
  // The deck this page deals from: the whole catalog, or near Greenwich only the photos close to it.
  const eastWest = useMemo(
    () => (nearGreenwich ? greenwichMap(catalog) : catalog),
    [catalog, nearGreenwich],
  );
  const bestKey = nearGreenwich ? BEST_EW_GREENWICH_KEY : BEST_EAST_WEST_KEY;
  const [state, dispatch] = useReducer(eastWestReducer, initialEastWest);
  const [best, setBest] = useState(0);
  // The best before this run, so its end can say when it was beaten.
  const [bestBeforeRun, setBestBeforeRun] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // Today's run: the day it was dealt for (kept when the clock passes midnight mid-run) and,
  // once it has ended, how it went, which shows instead of the game.
  const [day, setDay] = useState<string | null>(null);
  const [dayOver, setDayOver] = useState<EwDayOver | null>(null);
  // A friend's challenge this run answers (src/lib/game/ewChallenge.ts), the notice when a link
  // was set aside, and the seed this run was dealt from, which a challenge link carries.
  const [challenge, setChallenge] = useState<EwChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [seed, setSeed] = useState(0);
  // A practice run's side, as it was dealt; null when there was nothing to practise yet.
  const [practising, setPractising] = useState<MeridianSide | null>(null);

  /** Deal a run; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        const order = dailyEwOrder(eastWest, today);
        const kept = ewResume(order, loadEwDay(today)?.calls, eastWest);
        const ended = ewDayEnded(kept, order);
        setDay(today);
        if (ended) {
          setDayOver({ results: ewDayResults(kept), ended });
          return;
        }
        dispatch({ type: "start", order, from: ewDayResults(kept) });
        return;
      }
      if (practice) {
        // Dealt from what this browser keeps now, so a run after a practice one follows it.
        const side = meridianPracticeSide(loadMeridianCalls());
        setPractising(side);
        const dealt = Math.floor((random ?? Math.random)() * 2 ** 32);
        dispatch({ type: "start", order: side ? dealEwPractice(eastWest, side, dealt) : [] });
        return;
      }
      const stored = loadBestEastWest(bestKey);
      setBest(stored);
      setBestBeforeRun(stored);
      // A link answers the deck of the page it was sent from: near Greenwich's photos there.
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(EW_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseEwChallenge(value, eastWest);
      setNotice(linked && !linked.ok ? EW_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        setSeed(linked.challenge.seed);
        dispatch({ type: "start", order: ewChallengeOrder(linked.challenge, eastWest) });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      const dealt = Math.floor((random ?? Math.random)() * 2 ** 32);
      setSeed(dealt);
      dispatch({ type: "start", order: dealEastWest(eastWest, dealt) });
    },
    [eastWest, random, daily, practice, now, bestKey],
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
    (side: MeridianSide) => {
      if (state.phase !== "picking" || !record) return;
      const entry = eastWest[record.photo.id];
      if (!entry) return;
      const action = { type: "picked", side, entry } as const;
      const after = eastWestReducer(state, action);
      // Every call feeds Your sense of the meridian on Your map, kept once as it is made.
      if (after.phase === "answered") keepMeridianCall(after.results.at(-1)!);
      if (day) {
        // Today's run keeps every call the moment it is made, the miss that ends it too.
        if (after.phase === "answered") {
          rememberEwDay(
            day,
            after.results.map((r) => ewCall(r.id, r.picked, { lng: r.lng, atlasLng: r.atlasLng })),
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
        setBest(rememberEastWest(eastWestTotals(after.results).streak, bestKey));
      }
      dispatch(action);
    },
    [state, record, eastWest, day, bestKey, challenge, practice],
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

  if (day && dayOver) return <EwDayResult day={day} over={dayOver} now={now} />;
  if (day && state.phase === "cleared" && state.order.length > 0) {
    return <EwDayResult day={day} over={{ results: state.results, ended: "cleared" }} now={now} />;
  }

  if (state.phase === "cleared") {
    const none = state.order.length === 0;
    const { streak } = eastWestTotals(state.results);
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
        <p className="text-sm text-gold">East or west?</p>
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
              ? "A practice run is dealt from the side you miss most. Miss a call in East or west? first."
              : "East or west? needs photos from both sides of Greenwich to deal a run."
            : `${inARow(streak)}, every photo the run could deal.`}
        </p>
        {challenge && !none && (
          <p className="mt-2 text-chalk" data-testid="ew-challenge-line">
            {ewChallengeLine(streak, challenge)}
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
              href="/east-or-west"
              className="text-chalk-dim underline underline-offset-2 hover:text-chalk"
            >
              Play East or west?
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
  const totals = eastWestTotals(results);
  const answered = state.phase === "answered" ? results[results.length - 1] : null;
  const over = eastWestOver(state);

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "picking"}
    >
      <h1 className="sr-only">{`Whereabout: East or west?${practice ? ", practice" : ""}, streak ${totals.streak}`}</h1>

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
              ? `East or west?, today's run (${day}): which side of Greenwich?`
              : challenge
                ? `A friend's challenge: ${inARow(challenge.streak)} to beat.`
                : practice && practising
                  ? `East or west?, practice: mostly ${meridianSideWords(practising)}, the side you miss most. It never counts as a best.`
                  : nearGreenwich
                    ? `East or west? near Greenwich: every photo is within ${GREENWICH_NEAR_DEG}° of the meridian.`
                    : "East or west? Which side of Greenwich was it taken on?"}
          </p>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm">
            {(daily || nearGreenwich || practice
              ? [["/east-or-west", "Free runs"]]
              : [
                  ["/east-or-west/daily", "Today's run"],
                  ["/east-or-west/near-greenwich", "Near Greenwich"],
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
          <GamesMenu screen="east-or-west" streakHref="/streak" />
          <ControlsHelp screen="east-or-west" />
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

      <EastWestPhoto record={record} answered={answered} />

      {!answered && (
        <div
          role="group"
          aria-label="Which side of Greenwich"
          className="grid grid-cols-2 gap-2 px-2 pb-3 md:mx-auto md:w-full md:max-w-xl md:gap-3 md:pb-6"
        >
          {MERIDIAN_SIDES.map((side, i) => (
            <button
              key={side}
              type="button"
              onClick={() => choose(side)}
              disabled={!ready}
              data-testid={`ew-${side}`}
              aria-keyshortcuts={String(i + 1)}
              className="flex min-w-0 flex-col items-center rounded-2xl bg-gold px-1 py-3 text-ocean-deep transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
            >
              <span className="font-sign text-xl font-extrabold leading-tight md:text-2xl">
                {MERIDIAN_SIDE_NAME[side]}
              </span>{" "}
              <span className="text-xs leading-tight">
                {side === "west" ? "← of Greenwich" : "of Greenwich →"}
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
          <EastWestCard
            key={results.length}
            result={answered}
            place={record.photo.place}
            streak={totals.streak}
            atlasTally={[totals.atlasRight, totals.atlasPlayed]}
            over={over}
            tally={over ? meridianTally(results) : null}
            best={practice ? 0 : best}
            newBest={!challenge && !practice && over && totals.streak > bestBeforeRun}
            friend={
              challenge
                ? {
                    words: ewFriendWords(challenge, results.length - 1, answered.truth),
                    line: over ? ewChallengeLine(totals.streak, challenge) : null,
                  }
                : null
            }
            challenge={
              over && !day && !practice ? (
                <ChallengeButton seed={seed} results={results} answering={challenge} />
              ) : null
            }
            share={over && day ? (href: string) => ewDailyShare(day, results, "miss", href) : null}
            onward={over && day ? <CompassNext after="east-or-west" day={day} now={now} /> : null}
            onNext={over ? () => start() : () => dispatch({ type: "next" })}
          />
        </div>
      )}
    </main>
  );
}

function EastWestPhoto({
  record,
  answered,
}: {
  record: GameRecord | undefined;
  answered: EastWestResult | null;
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
        data-testid="ew-photo"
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
 * The answer drawn from the 180th meridian round to the 180th: the photo's side of Greenwich lit,
 * the photo marked above the strip and Atlas's pin below it, so a call a few degrees from
 * Greenwich reads differently from one in Japan. Hidden from screen readers, since the card says
 * both longitudes.
 */
export function MeridianStrip({ result }: { result: EastWestResult }) {
  const pct = (x: number) => `${x * 100}%`;
  // Keep a mark's pill inside the card when the spot is near the 180th meridian.
  const at = (lng: number) => pct(Math.min(0.94, Math.max(0.06, lngStripPos(lng))));
  return (
    <div className="mt-3" aria-hidden="true" data-testid="ew-strip">
      <div className="relative h-14">
        <span
          data-testid="ew-strip-photo"
          className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-1.5 py-px text-[11px] font-semibold text-ocean-deep"
          style={{ left: at(result.lng) }}
        >
          Photo
        </span>
        <div className="absolute inset-x-0 top-1/2 flex h-3 -translate-y-1/2 overflow-hidden rounded-full">
          {MERIDIAN_SIDES.map((side) => (
            <span
              key={side}
              data-side={side}
              className={`h-full w-1/2 ${side === "east" ? "border-l-2 border-chalk/60" : ""} ${side === result.truth ? "bg-gold/70" : "bg-chalk/15"}`}
            />
          ))}
        </div>
        <span
          className="absolute top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-gold"
          style={{ left: pct(lngStripPos(result.lng)) }}
        />
        {result.atlasLng !== null && (
          <>
            <span
              className="absolute top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-chalk"
              style={{ left: pct(lngStripPos(result.atlasLng)) }}
            />
            <span
              data-testid="ew-strip-atlas"
              className="absolute bottom-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-chalk px-1.5 py-px text-[11px] font-semibold text-ocean-deep"
              style={{ left: at(result.atlasLng) }}
            >
              Atlas
            </span>
          </>
        )}
      </div>
      <div className="flex justify-between text-xs text-chalk-dim">
        <span>180°</span>
        <span>Greenwich</span>
        <span>180°</span>
      </div>
    </div>
  );
}

/** The fraction a side's cell shows: right calls of photos, or a dash when there were none. */
function ofPhotos(right: number, of: number): string {
  return of === 0 ? "–" : `${right}/${of}`;
}

/**
 * A finished run summed up by side, west on the left as on a map: on each side of Greenwich, the
 * photos you called right beside Atlas's on the photos it pinned there.
 */
export function MeridianTally({ tally }: { tally: Record<MeridianSide, SideTally> }) {
  return (
    <ul
      aria-label="This run by side"
      data-testid="ew-tally"
      className="mt-3 grid grid-cols-2 overflow-hidden rounded-md border border-chalk/40 text-xs"
    >
      {MERIDIAN_SIDES.map((side) => {
        const t = tally[side];
        const atlas =
          t.atlasPlayed === 0 ? "Atlas sat these out" : `Atlas ${t.atlas} of ${t.atlasPlayed}`;
        return (
          <li
            key={side}
            data-side={side}
            className={`px-2 py-1.5 ${t.photos === 0 ? "text-chalk-dim" : "text-chalk"} ${side === "east" ? "border-l-2 border-chalk/60" : ""}`}
          >
            <span className="block font-semibold">{MERIDIAN_SIDE_NAME[side]}</span>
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

function EastWestCard({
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
  result: EastWestResult;
  place: string;
  streak: number;
  atlasTally: readonly [number, number];
  over: boolean;
  /** Once the run is over: its calls by side, for the tally. */
  tally: Record<MeridianSide, SideTally> | null;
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
      aria-labelledby="ew-verdict"
      className="pointer-events-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-5"
    >
      <h2
        id="ew-verdict"
        className={`font-sign text-3xl font-extrabold leading-tight ${result.correct ? "text-sonar" : "text-flare"}`}
      >
        {result.correct ? "Right" : "Wrong"}
      </h2>
      <p className="mt-1 text-chalk">{eastWestTruthLine(result)}</p>
      <p className="text-sm text-chalk-dim">{place}</p>
      {!result.correct && (
        <p className="text-sm text-chalk" data-testid="ew-miss-line">
          {eastWestMissLine(result)}
        </p>
      )}
      <MeridianStrip result={result} />
      <p className="mt-2 text-sm text-chalk-dim">
        {`${eastWestAtlasLine(result)} Atlas this run: ${atlasRight} of ${played}.`}
      </p>
      {tally && <MeridianTally tally={tally} />}
      {friend && (
        <p className="text-sm text-chalk-dim" data-testid="ew-friend">
          {friend.words}
        </p>
      )}
      {over && share && (
        <p className="mt-2 text-chalk">{`Today's run is over: ${inARow(streak)}.`}</p>
      )}
      {over && !share && friend?.line && (
        <p className="mt-2 text-chalk" data-testid="ew-challenge-line">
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
        <ShareDay shareText={share} freeHref="/east-or-west" onward={onward} focus />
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
 * Challenge a friend from a finished free run (src/lib/game/ewChallenge.ts): a link to the same
 * photos in the same order, with your run to beat. Answering a challenge, it sends one back, with
 * the head-to-head picture beside it.
 */
function ChallengeButton({
  seed,
  results,
  answering,
}: {
  seed: number;
  results: readonly EastWestResult[];
  answering: EwChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () => ewChallengeText(seed, results, window.location.href, answering ?? undefined);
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
            headToHead={ewHeadToHead(results, answering, window.location.href)}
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

/** Today's East or west? once it has ended. */
function EwDayResult({ day, over, now }: { day: string; over: EwDayOver; now?: () => Date }) {
  const { streak, atlasRight, atlasPlayed } = eastWestTotals(over.results);
  const cleared = over.ended === "cleared";
  return (
    <DailyRunResult
      game="East or west?"
      day={day}
      headline={cleared ? "You called every photo" : inARow(streak)}
      summary={
        (cleared
          ? `${inARow(streak)}, every photo today's run could deal.`
          : "That's today's run played.") +
        (atlasPlayed > 0 ? ` Atlas got ${atlasRight} of the ${atlasPlayed} it called.` : "")
      }
      shareText={(href) => ewDailyShare(day, over.results, over.ended, href)}
      freeHref="/east-or-west"
      onward={<CompassNext after="east-or-west" day={day} now={now} />}
      now={now}
    />
  );
}
