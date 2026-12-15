"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { isShortcut } from "@/lib/controls";
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  NEXT_DOOR_ROUNDS,
  atlasNextDoorScore,
  dealNextDoor,
  initialNextDoor,
  judgeNextDoor,
  loadBestNextDoor,
  nextDoorReducer,
  nextDoorScore,
  rememberNextDoor,
  type NextDoorResult,
  type NextDoorRound,
} from "@/lib/game/nextDoor";
import {
  NEXT_DOOR_CHALLENGE_PARAM,
  nextDoorChallengeLine,
  nextDoorChallengeScore,
  nextDoorChallengeText,
  nextDoorFriendTap,
  nextDoorFriendWords,
  nextDoorHeadToHead,
  parseNextDoorChallenge,
  type NextDoorChallenge,
} from "@/lib/game/nextDoorChallenge";
import {
  dailyNextDoorRounds,
  nextDoorDailyShare,
  nextDoorDayResults,
  nextDoorKept,
  nextDoorResume,
  nextDoorTap,
  loadNextDoorDay,
  rememberNextDoorDay,
  type NextDoorDayTap,
} from "@/lib/game/nextDoorDaily";
import { keepNextDoorRound } from "@/lib/game/nextDoorSense";
import { formatDistance } from "@/lib/geo";
import { placeholderUrl, sources } from "@/lib/photoSources";
import { sendShare, type ShareOutcome } from "@/lib/share";
import type { Units } from "@/lib/units";
import { useUnits } from "@/lib/useUnits";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import { HeadToHeadButton } from "./HeadToHeadButton";

/** Why a challenge link was set aside for a fresh game. */
export const NEXT_DOOR_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh game instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh game, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(NEXT_DOOR_CHALLENGE_PARAM)) return;
  url.searchParams.delete(NEXT_DOOR_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it plays these eight rounds, in the same order.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

type NextDoorProps = {
  deck: Deck;
  /** The rounds the game can deal (`bundledNextDoorSets`). */
  sets: readonly NextDoorRound[];
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that deals each game. */
  random?: () => number;
  /**
   * Today's game (src/lib/game/nextDoorDaily.ts): the day's eight rounds, one try a day, picked
   * back up after a reload at the first round not yet tapped.
   */
  daily?: boolean;
  /** For tests: the clock that picks today's game. */
  now?: () => Date;
};

/** "1 round", "4 rounds". */
function rounds(n: number): string {
  return `${n} round${n === 1 ? "" : "s"}`;
}

/** What Atlas made of a round, for the answer card. */
export function nextDoorAtlasLine(result: NextDoorResult, units: Units): string {
  if (!result.atlas) return "Atlas didn't pin all four photos, so it sat this out.";
  const apart = formatDistance(result.atlas.km, units);
  return `Atlas tapped photo ${result.atlas.index + 1}, pinned ${apart} from its pin for this one: ${result.atlasCorrect ? "right" : "wrong"}.`;
}

/** How far the right photo and your tap were taken from the first, for the answer card. */
export function nextDoorTruthLine(result: NextDoorResult, units: Units): string {
  const away = (i: number) => formatDistance(result.km[i], units);
  const nearest = `Photo ${result.answer + 1} was taken ${away(result.answer)} away.`;
  return result.correct
    ? nearest
    : `${nearest} Yours, photo ${result.pick + 1}, was ${away(result.pick)} away.`;
}

/**
 * Next door (src/lib/game/nextDoor.ts): one photo and three more; tap the one taken nearest to
 * it. Eight rounds a game against Atlas's own pins.
 */
export default function NextDoor({
  deck,
  sets,
  loadRecords,
  random,
  daily = false,
  now,
}: NextDoorProps) {
  const [state, dispatch] = useReducer(nextDoorReducer, initialNextDoor);
  const [best, setBest] = useState(0);
  // The best before this game, so the end can say when it was beaten.
  const [bestBefore, setBestBefore] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const units = useUnits();
  // The day today's game was dealt for, kept when the clock passes midnight mid-game, and the
  // taps kept for it so far.
  const [day, setDay] = useState<string | null>(null);
  const dayTaps = useRef<NextDoorDayTap[]>([]);
  // A friend's challenge this game answers (src/lib/game/nextDoorChallenge.ts): their eight rounds
  // and the photo they tapped in each, shown once you've tapped yours.
  const [challenge, setChallenge] = useState<NextDoorChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(
    (ids: string[]) => (loadRecords ? loadRecords(ids) : fetchRecords(deck, ids)),
    [deck, loadRecords],
  );

  /** Deal a game; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        const dealt = dailyNextDoorRounds(sets, today);
        const resume = (kept: NextDoorDayTap[]) => {
          const from = nextDoorDayResults(kept);
          dayTaps.current = kept.slice(0, from.length);
          setDay(today);
          dispatch({ type: "start", rounds: dealt, from });
        };
        const kept = nextDoorKept(dealt, loadNextDoorDay(today)?.taps);
        if (kept.length === 0) {
          resume([]);
          return () => {};
        }
        // The page carries no coordinates, so the kept taps are checked against their records.
        let cancelled = false;
        load(kept.flatMap((t) => [t.anchor, ...t.ids]))
          .then((loaded) => {
            if (cancelled) return;
            const known = new Map(loaded.map((r) => [r.photo.id, r]));
            setRecords((was) => new Map([...was, ...known]));
            resume(nextDoorResume(dealt, kept, known));
          })
          .catch((err: Error) => !cancelled && setError(err.message));
        return () => {
          cancelled = true;
        };
      }
      const stored = loadBestNextDoor();
      setBest(stored);
      setBestBefore(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(NEXT_DOOR_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseNextDoorChallenge(value, sets);
      setNotice(linked && !linked.ok ? NEXT_DOOR_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        dispatch({ type: "start", rounds: linked.challenge.rounds });
        return () => {};
      }
      setChallenge(null);
      dropChallengeParam();
      dispatch({ type: "start", rounds: dealNextDoor(sets, random ?? Math.random) });
      return () => {};
    },
    [sets, random, daily, now, load],
  );

  // The game is dealt in the browser after hydration, never at build time.
  useEffect(() => {
    let stop = () => {};
    const id = requestAnimationFrame(() => {
      stop = start(true);
    });
    return () => {
      cancelAnimationFrame(id);
      stop();
    };
  }, [start]);

  const playing = state.phase === "picking" || state.phase === "answered" ? state : null;
  // The round on screen and the one after it, so the next round opens without waiting.
  const wanted = useMemo(
    () =>
      playing
        ? playing.rounds
            .slice(playing.index, playing.index + 2)
            .flatMap((r) => [r.anchor, ...r.ids])
        : [],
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

  const round = playing ? playing.rounds[playing.index] : null;
  const anchor = round ? records.get(round.anchor) : undefined;
  const shown = useMemo(() => round?.ids.map((id) => records.get(id)) ?? [], [round, records]);
  const loaded = anchor !== undefined && shown.length > 0 && shown.every((r) => r !== undefined);
  const ready = state.phase === "picking" && loaded;
  const answered = state.phase === "answered" ? state : null;
  const result = answered ? answered.results[answered.index] : null;

  // Warm the cache with the next round's photos while the player reads the answer.
  const upcoming = playing?.rounds[playing.index + 1];
  useEffect(() => {
    for (const id of upcoming ? [upcoming.anchor, ...upcoming.ids] : []) {
      const r = records.get(id);
      if (r) new Image().src = sources(r.photo).src;
    }
  }, [upcoming, records]);

  const pick = useCallback(
    (index: number) => {
      if (state.phase !== "picking" || !loaded) return;
      const action = {
        type: "picked",
        pick: index,
        anchor: { lng: anchor!.photo.lng, lat: anchor!.photo.lat },
        places: shown.map((r) => ({ lng: r!.photo.lng, lat: r!.photo.lat })),
        atlasAnchor: anchor!.atlas,
        atlas: shown.map((r) => r!.atlas),
      } as const;
      // Every round counts once toward your sense of distance on Your map, in any game.
      const judged = judgeNextDoor(
        state.rounds[state.index],
        index,
        action.anchor,
        action.places,
        action.atlasAnchor,
        action.atlas,
      );
      if (judged) {
        keepNextDoorRound(
          anchor!.photo.country,
          shown.map((r) => r!.photo.country),
          judged,
        );
      }
      // Today's taps are kept the moment each is made, so a reload can't take one back.
      if (day) {
        const tap = nextDoorTap(state.rounds[state.index], index, anchor!, shown as GameRecord[]);
        dayTaps.current = [...dayTaps.current, tap];
        rememberNextDoorDay(day, dayTaps.current);
        dispatch(action);
        return;
      }
      const after = nextDoorReducer(state, action);
      // The best is kept as soon as the last round is answered, so leaving from the answer keeps it.
      // A friend's challenge never counts as one: its rounds were picked by someone who had seen them.
      if (!challenge && after.phase === "answered" && after.index === after.rounds.length - 1) {
        setBest(rememberNextDoor(nextDoorScore(after.results), after.rounds.length));
      }
      dispatch(action);
    },
    [state, loaded, anchor, shown, day, challenge],
  );

  // 1 to 3 tap a photo from the keyboard.
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= shown.length) pick(n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready, pick, shown.length]);

  if (state.phase === "finished" && day && state.results.length > 0) {
    return <DayResult day={day} results={state.results} now={now} />;
  }

  if (state.phase === "finished") {
    const none = state.rounds.length === 0;
    const right = nextDoorScore(state.results);
    const whole = state.rounds.length === NEXT_DOOR_ROUNDS;
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
        <p className="text-sm text-gold">Next door</p>
        <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
          {none ? "No photos to play yet" : `${right} of ${rounds(state.rounds.length)} right`}
        </h1>
        {none ? (
          <p className="mt-4 text-lg text-chalk-dim">
            Next door needs photos Atlas has pinned, with near neighbours and photos far enough away
            to set against them.
          </p>
        ) : (
          <>
            <p className="mt-4 text-lg text-chalk" data-testid="next-door-versus">
              {versusLine(state.results)}
            </p>
            {challenge && (
              <p className="mt-2 text-chalk" data-testid="next-door-challenge-line">
                {nextDoorChallengeLine(state.results, challenge)}
              </p>
            )}
            {whole && !challenge && (
              <p className="mt-2 text-chalk-dim" data-testid="next-door-best">
                {right > bestBefore
                  ? "That's your new best!"
                  : `Your best is ${best} of ${NEXT_DOOR_ROUNDS}.`}
              </p>
            )}
            <TapRow results={state.results} />
            {challenge && <TapRow results={state.results} friend={challenge} />}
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
              {challenge ? "Play a fresh game" : "Play again"}
            </button>
          )}
          {whole && state.results.length === NEXT_DOOR_ROUNDS && (
            <ChallengeButton rounds={state.rounds} results={state.results} answering={challenge} />
          )}
          <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
            Back to the main game
          </Link>
        </div>
      </main>
    );
  }

  const right = playing ? nextDoorScore(playing.results) : 0;

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "picking"}
    >
      <h1 className="sr-only">{`Whereabout: Next door${daily ? ", today" : ""}, ${right} right`}</h1>

      <header className="wb-bar flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">
            {playing
              ? `Next door${daily ? " today" : ""}: round ${playing.index + 1} of ${playing.rounds.length}`
              : "Next door"}
          </p>
          {challenge && playing && (
            <p className="text-sm text-chalk-dim" data-testid="next-door-challenge">
              {"A friend's challenge: see their tap after each of yours"}
            </p>
          )}
          <Link
            href={daily ? "/next-door" : "/next-door/daily"}
            className="text-sm text-gold underline underline-offset-2 hover:brightness-110"
          >
            {daily ? "Free games" : "Today's game"}
          </Link>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          <GamesMenu screen="next-door" streakHref="/streak" />
          <ControlsHelp screen="next-door" />
          <dl className="text-right">
            <dt className="text-sm text-chalk-dim">Right</dt>
            <dd className="font-sign tabular text-3xl font-bold leading-none" aria-live="polite">
              {right}
            </dd>
            {challenge && playing && (
              <div className="mt-1 flex justify-end gap-1.5 text-sm text-chalk-dim">
                <dt>Friend</dt>
                <dd className="tabular text-flare" data-testid="next-door-friend-score">
                  {nextDoorChallengeScore(challenge, playing.results)}
                </dd>
              </div>
            )}
            {!daily && !challenge && (
              <div className="mt-1 flex justify-end gap-1.5 text-sm text-chalk-dim">
                <dt>Best</dt>
                <dd className="tabular">{best}</dd>
              </div>
            )}
          </dl>
        </div>
      </header>

      <p
        className="px-4 pb-2 text-center font-sign text-2xl font-extrabold leading-tight md:px-6 md:text-3xl"
        data-testid="next-door-ask"
      >
        Which photo was taken nearest to <span className="text-gold">this one</span>?
      </p>

      <div className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-2 px-2 pb-2 md:gap-3 md:px-6 md:pb-6">
        {round && <AnchorPhoto key={round.anchor} record={anchor} revealed={result !== null} />}
        <div
          role="group"
          aria-label="Photos: which was taken nearest to this one?"
          className="contents"
        >
          {(round?.ids ?? []).map((id, i) => (
            <ChoicePhoto
              key={id}
              n={i + 1}
              record={shown[i]}
              disabled={!ready}
              onPick={() => pick(i)}
              result={result}
              units={units}
            />
          ))}
        </div>
      </div>

      {notice && state.phase === "picking" && state.results.length === 0 && (
        <p role="status" className="px-4 pb-2 text-center text-sm text-chalk-dim">
          {notice}
        </p>
      )}

      {error && (
        <p role="alert" className="absolute inset-x-4 bottom-4 text-center text-sm text-flare">
          {error}
        </p>
      )}

      {answered && result && round && loaded && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center p-3 md:p-6">
          <NextDoorCard
            key={answered.index}
            result={result}
            units={units}
            atlasTally={atlasNextDoorScore(answered.results)}
            friend={
              challenge ? nextDoorFriendTap(challenge, answered.results, answered.index) : null
            }
            last={answered.index === answered.rounds.length - 1}
            onNext={() => dispatch({ type: "next" })}
          />
        </div>
      )}
    </main>
  );
}

/**
 * Your taps, round by round, as a row of ticks and crosses; with `friend`, the friend's taps in
 * the same rounds instead, judged by the same rounds, in a second row under yours.
 */
function TapRow({
  results,
  friend = null,
}: {
  results: readonly NextDoorResult[];
  friend?: NextDoorChallenge | null;
}) {
  const marks = friend
    ? results.map((_, i) => nextDoorFriendTap(friend, results, i)?.correct ?? false)
    : results.map((r) => r.correct);
  const who = friend ? "Your friend's" : "Your";
  return (
    <>
      {friend && <p className="mt-3 text-sm text-chalk-dim">Your friend</p>}
      <ol
        className={`${friend ? "mt-1" : "mt-6"} grid grid-cols-8 gap-1.5`}
        aria-label={`${who} taps, round by round`}
        data-testid={friend ? "next-door-friend-row" : undefined}
      >
        {marks.map((correct, i) => (
          <li
            key={i}
            className={`flex h-9 items-center justify-center rounded-lg font-sign text-lg font-bold text-ocean-deep ${correct ? "bg-sonar" : "bg-flare"}`}
          >
            <span className="sr-only">{`Round ${i + 1}: ${correct ? "right" : "wrong"}`}</span>
            <span aria-hidden="true">{correct ? "✓" : "✗"}</span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** You against Atlas over a game, in a sentence. */
function versusLine(results: readonly NextDoorResult[]): string {
  const right = nextDoorScore(results);
  const atlas = atlasNextDoorScore(results);
  if (atlas.played === 0) return "Atlas sat this game out.";
  const call =
    atlas.played === results.length
      ? right > atlas.right
        ? "You beat Atlas!"
        : right === atlas.right
          ? "You drew with Atlas."
          : "Atlas wins this one."
      : "";
  return `Atlas got ${atlas.right} of the ${rounds(atlas.played)} it played. ${call}`.trim();
}

/** Today's Next door once its last round is tapped, on this visit or an earlier one. */
function DayResult({
  day,
  results,
  now,
}: {
  day: string;
  results: readonly NextDoorResult[];
  now?: () => Date;
}) {
  return (
    <DailyRunResult
      game="Next door"
      day={day}
      unit="game"
      headline={`${nextDoorScore(results)} of ${rounds(results.length)} right`}
      summary={versusLine(results)}
      shareText={(href) => nextDoorDailyShare(day, results, href)}
      freeHref="/next-door"
      now={now}
    >
      <TapRow results={results} />
    </DailyRunResult>
  );
}

function Credit({ record, revealed }: { record: GameRecord; revealed: boolean }) {
  return (
    <a
      href={record.photo.credit.sourceUrl}
      target="_blank"
      rel="noreferrer"
      className={`absolute bottom-0.5 right-1.5 max-w-[85%] truncate text-[11px] leading-6 text-chalk-dim underline decoration-graticule underline-offset-2 hover:text-chalk ${revealed ? "" : "hidden md:block"}`}
    >
      Photo: {record.photo.credit.author}, {record.photo.credit.license}
    </a>
  );
}

function Picture({ record }: { record: GameRecord }) {
  const src = sources(record.photo);
  return (
    // Wikimedia thumbnails, already sized; next/image can't optimise a static export.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={record.photo.id}
      src={src.src}
      srcSet={src.srcSet}
      sizes="50vw"
      alt=""
      decoding="async"
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/** The photo to measure from, ringed in gold, never a button. */
function AnchorPhoto({ record, revealed }: { record: GameRecord | undefined; revealed: boolean }) {
  const blur = record ? placeholderUrl(record.photo.imageUrl) : null;
  return (
    <figure
      className="wb-night relative m-0 min-h-0 overflow-hidden rounded-2xl border-4 border-gold bg-graticule/40"
      data-testid="next-door-anchor"
      data-photo={record?.photo.id}
      aria-label="This photo"
      style={blur ? { backgroundImage: `url(${blur})`, backgroundSize: "cover" } : undefined}
    >
      {record && <Picture record={record} />}
      <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-gold px-2 py-0.5 font-sign text-base font-extrabold text-ocean-deep md:text-lg">
        This one
      </span>
      {revealed && record && (
        <figcaption className="pointer-events-none absolute inset-x-1.5 bottom-7 truncate rounded-full bg-ocean-deep/85 px-2 py-0.5 text-xs md:text-sm">
          {record.photo.place}
        </figcaption>
      )}
      {record && <Credit record={record} revealed={revealed} />}
    </figure>
  );
}

function ChoicePhoto({
  n,
  record,
  disabled,
  onPick,
  result,
  units,
}: {
  n: number;
  record: GameRecord | undefined;
  disabled: boolean;
  onPick: () => void;
  result: NextDoorResult | null;
  units: Units;
}) {
  const photo = record?.photo;
  const blur = photo ? placeholderUrl(photo.imageUrl) : null;
  const index = n - 1;
  const revealed = result !== null;
  const isAnswer = revealed && result.answer === index;
  const isWrongPick = revealed && !result.correct && result.pick === index;
  const atlasHere = revealed && result.atlas?.index === index;
  const ring = isAnswer ? "border-sonar" : isWrongPick ? "border-flare" : "border-graticule";
  return (
    <div
      className={`wb-night relative min-h-0 overflow-hidden rounded-2xl border-4 bg-graticule/40 ${ring}`}
      data-testid={`next-door-photo-${n}`}
      data-photo={photo?.id}
      data-answer={isAnswer ? "true" : undefined}
      style={blur ? { backgroundImage: `url(${blur})`, backgroundSize: "cover" } : undefined}
    >
      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        aria-keyshortcuts={String(n)}
        aria-label={`Photo ${n}`}
        className="absolute inset-0 h-full w-full disabled:cursor-default focus-visible:outline-4 focus-visible:outline-offset-[-6px] focus-visible:outline-gold"
      >
        {record && <Picture record={record} />}
      </button>
      <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-ocean-deep/85 px-2 py-0.5 font-sign text-base font-extrabold md:text-lg">
        {n}
      </span>
      {atlasHere && (
        <span className="pointer-events-none absolute right-1.5 top-1.5 rounded-full bg-ocean-deep/85 px-2 py-0.5 text-xs font-semibold text-gold">
          Atlas
        </span>
      )}
      {revealed && photo && (
        <span
          className="pointer-events-none absolute inset-x-1.5 bottom-7 truncate rounded-full bg-ocean-deep/85 px-2 py-0.5 text-xs md:text-sm"
          data-testid="next-door-away"
        >
          {`${formatDistance(result.km[index], units)} · ${photo.place}`}
        </span>
      )}
      {record && <Credit record={record} revealed={revealed} />}
    </div>
  );
}

function NextDoorCard({
  result,
  units,
  atlasTally,
  friend,
  last,
  onNext,
}: {
  result: NextDoorResult;
  units: Units;
  atlasTally: { right: number; played: number };
  /** On a friend's challenge: their tap in this round, shown once you've made yours. */
  friend: { pick: number; correct: boolean } | null;
  last: boolean;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section
      aria-labelledby="next-door-verdict"
      className="pointer-events-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-5"
    >
      <h2
        id="next-door-verdict"
        className={`font-sign text-3xl font-extrabold leading-tight ${result.correct ? "text-sonar" : "text-flare"}`}
      >
        {result.correct ? "Next door" : "Further off"}
      </h2>
      <p className="mt-1 text-chalk" data-testid="next-door-truth">
        {nextDoorTruthLine(result, units)}
      </p>
      <p className="mt-2 text-sm text-chalk-dim" data-testid="next-door-atlas">
        {`${nextDoorAtlasLine(result, units)} `}
        {atlasTally.played > 0 &&
          `Atlas this game: ${atlasTally.right} of ${rounds(atlasTally.played)}.`}
      </p>
      {friend && (
        <p className="mt-1 text-sm text-chalk-dim" data-testid="next-door-friend">
          <span className="text-flare">Friend</span>
          {`: ${nextDoorFriendWords(friend)}.`}
        </p>
      )}
      <button
        ref={nextRef}
        type="button"
        onClick={onNext}
        className="mt-3 rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
      >
        {last ? "See how you did" : "Next round"}
      </button>
    </section>
  );
}

/**
 * Challenge a friend from a whole free game (src/lib/game/nextDoorChallenge.ts): a link to the same
 * eight rounds with the photo you tapped in each. Answering a challenge, it sends one back, with
 * the head-to-head picture beside it.
 */
function ChallengeButton({
  rounds,
  results,
  answering,
}: {
  rounds: readonly NextDoorRound[];
  results: readonly NextDoorResult[];
  answering: NextDoorChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () =>
    nextDoorChallengeText(rounds, results, window.location.href, answering ?? undefined);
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
            headToHead={nextDoorHeadToHead(results, answering, window.location.href)}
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
