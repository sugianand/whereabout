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

import { continentOf, type Continent } from "@/lib/continents";
import { countryName } from "@/lib/countries";
import { ROUND_KEYS, isShortcut } from "@/lib/controls";
import { hashSeed, seededShuffle } from "@/lib/game/daily";
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import { recordLuckStop } from "@/lib/game/luckStops";
import {
  LUCK_CHALLENGE_PARAM,
  luckChallengeLine,
  luckChallengeScore,
  luckChallengeText,
  luckFriendWords,
  luckHeadToHead,
  parseLuckChallenge,
  type LuckChallenge,
} from "@/lib/game/luckChallenge";
import {
  dailyLuckOrder,
  dailyLuckSeed,
  loadLuckDay,
  luckDailyShare,
  luckResume,
  rememberLuckDay,
} from "@/lib/game/luckDaily";
import { nameOptions } from "@/lib/game/nameCountry";
import {
  COUNTRY_POT,
  CONTINENT_POT,
  LUCK_PHOTOS,
  LUCK_PHOTO_MAX,
  PIN_KM,
  atlasLuck,
  atlasLuckLine,
  initialLuck,
  loadBestLuck,
  luckContinents,
  luckHeadline,
  luckReducer,
  luckTotals,
  luckVerdict,
  rememberLuck,
  rememberLuckPaid,
  type AtlasLuck,
  type LuckAction,
  type LuckPlay,
  type LuckResult,
} from "@/lib/game/pushLuck";
import { formatDistance, formatPoints, type LngLat } from "@/lib/geo";
import type { RevealView } from "@/lib/reveal";
import { sendShare, type ShareOutcome } from "@/lib/share";
import type { Units } from "@/lib/units";
import { useUnits } from "@/lib/useUnits";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import { HeadToHeadButton } from "./HeadToHeadButton";
import Globe from "./Globe";
import PhotoViewer from "./PhotoViewer";
import UnitsSwitch from "./UnitsSwitch";

type PushYourLuckProps = {
  deck: Deck;
  /** The photos a game can deal (`bundledLuckIds`). */
  ids: readonly string[];
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that deals each game. */
  random?: () => number;
  /**
   * Today's game (src/lib/game/luckDaily.ts): the day's five photos, one try a day, picked back up
   * after a reload at the first photo not yet played.
   */
  daily?: boolean;
  /** For tests: the clock that picks today's game. */
  now?: () => Date;
};

/** Why a challenge link was set aside for a fresh game. */
export const LUCK_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh game instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh game, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(LUCK_CHALLENGE_PARAM)) return;
  url.searchParams.delete(LUCK_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it plays these five photos, in the same order.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

/** The four country names for a photo in a game seeded `seed`. */
export function luckOptions(
  country: string,
  pool: Deck["countryPool"],
  seed: number,
  id: string,
): string[] {
  return nameOptions(country, pool, hashSeed(`whereabout:push-your-luck:${seed}:${id}`));
}

/**
 * Push your luck (src/lib/game/pushLuck.ts): five photos, each a run of up to three questions,
 * the continent, the country and a pin, banking the pot or going on after each right answer.
 * Atlas runs the same photos on its own sureness.
 */
export default function PushYourLuck({
  deck,
  ids,
  loadRecords,
  random,
  daily = false,
  now,
}: PushYourLuckProps) {
  const [state, dispatch] = useReducer(luckReducer, initialLuck);
  const [seed, setSeed] = useState(0);
  const [best, setBest] = useState(0);
  // The best before this game, so its end can say when it was beaten.
  const [bestBefore, setBestBefore] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const units = useUnits();
  // The day today's game was dealt for, kept when the clock passes midnight mid-game.
  const [day, setDay] = useState<string | null>(null);
  // A friend's challenge this game answers (src/lib/game/luckChallenge.ts): their photos, names
  // and how far they went on each, shown once you have finished that photo.
  const [challenge, setChallenge] = useState<LuckChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Deal a game; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        const order = dailyLuckOrder(ids, today);
        setDay(today);
        setSeed(dailyLuckSeed(today));
        dispatch({ type: "start", order, from: luckResume(order, loadLuckDay(today)?.results) });
        return;
      }
      const stored = loadBestLuck();
      setBest(stored);
      setBestBefore(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(LUCK_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseLuckChallenge(value, ids);
      setNotice(linked && !linked.ok ? LUCK_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        setSeed(linked.challenge.seed);
        dispatch({ type: "start", order: linked.challenge.ids });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      const next = Math.floor((random ?? Math.random)() * 2 ** 32);
      setSeed(next);
      dispatch({ type: "start", order: seededShuffle([...ids], next).slice(0, LUCK_PHOTOS) });
    },
    [daily, ids, now, random],
  );

  // The game is dealt in the browser after hydration, never at build time.
  useEffect(() => {
    const id = requestAnimationFrame(() => start(true));
    return () => cancelAnimationFrame(id);
  }, [start]);

  const load = useCallback(
    (want: string[]) => (loadRecords ? loadRecords(want) : fetchRecords(deck, want)),
    [deck, loadRecords],
  );

  // This photo and the next one, so the next photo opens without waiting.
  const wanted = useMemo(() => {
    if (state.phase !== "playing" && state.phase !== "answered") return [];
    return state.order.slice(state.index, state.index + 2);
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

  const playing = state.phase === "playing" ? state : null;
  const answered = state.phase === "answered" ? state : null;
  const live = playing ?? answered;
  const current = live ? records.get(live.order[live.index]!) : undefined;
  const upcoming = answered ? records.get(answered.order[answered.index + 1] ?? "") : undefined;

  useEffect(() => {
    if (upcoming) new Image().src = upcoming.photo.imageUrl;
  }, [upcoming]);

  const continents = useMemo(() => luckContinents(deck.regions), [deck.regions]);
  const options = useMemo(
    () =>
      current ? luckOptions(current.photo.country, deck.countryPool, seed, current.photo.id) : [],
    [current, deck.countryPool, seed],
  );

  // Atlas's run on this photo, settled from its belief before you answer; shown with the answer.
  const atlas = useMemo<AtlasLuck | null>(
    () => (current?.atlas ? atlasLuck(current.atlas, continents, options, current.photo) : null),
    [current, continents, options],
  );

  // Today's photos are kept the moment each one ends, so a reload can't take an answer back.
  const play = useCallback(
    (action: LuckAction) => {
      if (playing) {
        const after = luckReducer(playing, action);
        if (after.phase === "answered") {
          if (day) rememberLuckDay(day, after.results);
          // Every photo counts once toward when to stop on Your map, in any game.
          recordLuckStop(after.result);
        }
      }
      dispatch(action);
    },
    [day, playing],
  );

  const pickContinent = useCallback(
    (picked: Continent) => {
      const truth = current ? continentOf(current.photo.country) : null;
      if (playing?.step !== 1 || !truth) return;
      play({ type: "continent", picked, truth, atlas });
    },
    [atlas, current, play, playing],
  );

  const pickCountry = useCallback(
    (picked: string) => {
      if (playing?.step !== 2 || !current) return;
      play({ type: "country", picked, options, truth: current.photo.country, atlas });
    },
    [atlas, current, options, play, playing],
  );

  const bank = useCallback(() => {
    if (!playing || playing.step === 1 || !current) return;
    play({ type: "bank", atlas });
  }, [atlas, current, play, playing]);

  const onPinChange = useCallback((pin: LngLat) => dispatch({ type: "pinned", pin }), []);

  const guess = useCallback(() => {
    if (playing?.step !== 3 || !playing.pin || !current) return;
    play({ type: "guess", truth: current.photo, atlas });
  }, [atlas, current, play, playing]);

  const next = useCallback(() => {
    const after = luckReducer(state, { type: "next" });
    // Today's game is played once for the day, apart from the free games' best, and a friend's
    // challenge never counts as one: its photos were picked by someone who had seen them.
    if (after.phase === "finished" && !day && !challenge) {
      const totals = luckTotals(after.results);
      setBest(rememberLuck(totals.you));
      rememberLuckPaid(totals.allTheWay);
    }
    dispatch({ type: "next" });
  }, [challenge, day, state]);

  // 1 to 6 name the continent, 1 to 4 the country; B banks; G guesses with a pin. Attached
  // before paint, so a key pressed the moment the names appear is never lost.
  useLayoutEffect(() => {
    if (!playing || !current) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return;
      const key = e.key.toLowerCase();
      if (key === "b") {
        e.preventDefault();
        bank();
        return;
      }
      if (key === ROUND_KEYS.guess) {
        e.preventDefault();
        guess();
        return;
      }
      const n = Number(e.key) - 1;
      if (!Number.isInteger(n) || n < 0) return;
      if (playing.step === 1 && continents[n]) pickContinent(continents[n]!);
      else if (playing.step === 2 && options[n]) pickCountry(options[n]!);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, current, continents, options, bank, guess, pickContinent, pickCountry]);

  const reveal = useMemo<RevealView | null>(() => {
    if (!answered || !current) return null;
    const guesses: RevealView["guesses"] = [];
    if (answered.result.at) guesses.push({ actor: "player", at: answered.result.at });
    if (answered.result.atlas?.at) guesses.push({ actor: "atlas", at: answered.result.atlas.at });
    return { truth: current.photo, guesses };
  }, [answered, current]);

  if (state.phase === "finished" && day && state.results.length > 0) {
    return <DayResult day={day} results={state.results} units={units} now={now} />;
  }

  if (state.phase === "none" || state.phase === "finished") {
    return (
      <Finished
        results={state.phase === "finished" ? state.results : []}
        best={best}
        newBest={
          !challenge && state.phase === "finished" && luckTotals(state.results).you > bestBefore
        }
        units={units}
        seed={seed}
        challenge={challenge}
        onAgain={() => start()}
      />
    );
  }

  const results = live?.results ?? [];
  const totals = luckTotals(results);
  const of = live?.order.length ?? LUCK_PHOTOS;
  const step = playing?.step ?? 3;
  const pot = step === 3 ? COUNTRY_POT : step === 2 ? CONTINENT_POT : 0;
  const n = (live?.index ?? 0) + 1;

  const header = (
    <header
      className={
        step < 3 && !answered
          ? "flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6"
          : "wb-header pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-4 px-4 pt-4 md:px-6"
      }
    >
      <div className="min-w-0">
        <Link
          href="/"
          className="pointer-events-auto font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
        >
          Whereabout
        </Link>
        <p className="mt-1 text-sm text-chalk-dim">{`Push your luck${daily ? ", today" : ""}: photo ${n} of ${of}`}</p>
        <p className="text-sm text-chalk-dim" data-testid="luck-ask">
          {answered
            ? "Here's how it went."
            : step === 1
              ? `Which continent? Right puts ${formatPoints(CONTINENT_POT)} in the pot.`
              : step === 2
                ? `Bank ${formatPoints(CONTINENT_POT)}, or name the country for ${formatPoints(COUNTRY_POT)}.`
                : `Bank ${formatPoints(COUNTRY_POT)}, or pin it: within ${formatDistance(PIN_KM, units)} adds the pin's points.`}
        </p>
        {challenge && (
          <p className="text-sm text-chalk-dim" data-testid="luck-challenge">
            {`A friend's challenge: ${formatPoints(luckChallengeScore(challenge))} to beat`}
          </p>
        )}
        <div className="pointer-events-auto mt-2 flex items-center gap-2">
          <GamesMenu screen="push-your-luck" streakHref="/streak" />
          <ControlsHelp screen="push-your-luck" />
          <Link
            href={daily ? "/push-your-luck" : "/push-your-luck/daily"}
            className="tap-24 whitespace-nowrap text-sm text-gold underline underline-offset-2 hover:brightness-110"
          >
            {daily ? "Free games" : "Today's game"}
          </Link>
        </div>
      </div>
      <div className="pointer-events-auto shrink-0 text-right">
        <dl>
          <dt className="text-sm text-chalk-dim">Score</dt>
          <dd
            className="font-sign tabular text-3xl font-bold leading-none"
            aria-live="polite"
            data-testid="luck-score"
          >
            {formatPoints(totals.you)}
          </dd>
        </dl>
        <dl className="mt-1 text-sm text-chalk-dim">
          {!answered && (
            <div className="flex justify-end gap-1.5">
              <dt>Pot</dt>
              <dd className="tabular text-sonar" data-testid="luck-pot">
                {formatPoints(pot)}
              </dd>
            </div>
          )}
          {results.length > 0 && (
            <div className="flex justify-end gap-1.5">
              <dt>Atlas</dt>
              <dd className="tabular text-gold" data-testid="luck-atlas-score">
                {formatPoints(totals.atlas)}
              </dd>
            </div>
          )}
          {challenge && (
            <div className="flex justify-end gap-1.5">
              <dt>Friend</dt>
              <dd className="tabular text-flare" data-testid="luck-friend-score">
                {formatPoints(luckChallengeScore(challenge, results.length))}
              </dd>
            </div>
          )}
          {!daily && !challenge && (
            <div className="flex justify-end gap-1.5">
              <dt>Best</dt>
              <dd className="tabular">{formatPoints(best)}</dd>
            </div>
          )}
        </dl>
      </div>
    </header>
  );

  const photo = current ? (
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
  );

  const errorLine = (
    <>
      {notice && playing && results.length === 0 && step === 1 && (
        <p role="status" className="px-4 pt-2 text-center text-sm text-chalk-dim">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="px-4 pt-2 text-center text-sm text-flare">
          {error}
        </p>
      )}
    </>
  );

  // The continent and the country: the photo over a grid of names, like Name the country.
  if (playing && step < 3) {
    return (
      <main
        className="wb-aside relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
        data-phase="guessing"
        data-step={step}
        data-photo={current?.photo.id}
      >
        <h1 className="sr-only">{`Whereabout: Push your luck${daily ? ", today" : ""}, photo ${n} of ${of}`}</h1>
        {header}
        <div className="wb-aside-photo relative min-h-0 flex-1 overflow-hidden" data-testid="luck-photo">
          {photo}
        </div>
        <div
          className={`wb-aside-names z-10 mx-auto grid w-full max-w-3xl shrink-0 gap-2 px-2 pt-2 md:px-6 ${step === 1 ? "grid-cols-2 md:grid-cols-3" : "grid-cols-2 md:grid-cols-4"}`}
        >
          {step === 1
            ? continents.map((c, i) => (
                <Choice
                  key={c}
                  n={i + 1}
                  label={c}
                  testId={`luck-continent-${i + 1}`}
                  data={{ "data-continent": c }}
                  disabled={!current}
                  onPick={() => pickContinent(c)}
                />
              ))
            : options.map((c, i) => (
                <Choice
                  key={c}
                  n={i + 1}
                  label={countryName(c)}
                  testId={`luck-option-${i + 1}`}
                  data={{ "data-country": c }}
                  disabled={!current}
                  onPick={() => pickCountry(c)}
                />
              ))}
        </div>
        {errorLine}
        <div className="mx-auto flex w-full max-w-3xl shrink-0 justify-center px-2 pb-2 pt-2 md:px-6 md:pb-6">
          {step === 2 ? (
            <BankButton pot={CONTINENT_POT} onBank={bank} />
          ) : (
            current && <Credit credit={current.photo.credit} />
          )}
        </div>
      </main>
    );
  }

  // The pin, and every answer: the photo over the globe.
  return (
    <main
      className="wb-stage wb-score-tall relative h-dvh w-full overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "guessing"}
      data-step={answered ? "done" : step}
      data-photo={current?.photo.id}
    >
      <h1 className="sr-only">{`Whereabout: Push your luck${daily ? ", today" : ""}, photo ${n} of ${of}`}</h1>
      <div className="wb-photo">{photo}</div>
      {header}
      <div className="wb-globe-panel z-10" data-pinned={playing?.pin ? "true" : "false"}>
        <div className="wb-globe-frame">
          <Globe
            pin={playing?.pin ?? answered?.result.at ?? null}
            onPinChange={onPinChange}
            disabled={!playing || !current}
            reveal={reveal}
            className="h-full"
          />
        </div>
        {playing && (
          <div className="wb-guess-bar">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={guess}
                disabled={!playing.pin || !current}
                className="min-w-0 flex-1 rounded-full bg-flare px-4 py-3 font-semibold text-ocean-deep transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:bg-chalk/15 disabled:text-chalk-dim"
              >
                {playing.pin ? "Guess: go on with this pin" : "Tap the globe to pin it"}
              </button>
              <BankButton pot={COUNTRY_POT} onBank={bank} compact />
            </div>
            {errorLine}
          </div>
        )}
      </div>
      {answered && current && (
        <div className="wb-reveal pointer-events-none absolute z-30">
          <AnswerCard
            key={answered.index}
            result={answered.result}
            record={current}
            units={units}
            last={answered.index + 1 >= answered.order.length}
            friend={challenge?.plays[answered.index] ?? null}
            onNext={next}
          />
        </div>
      )}
    </main>
  );
}

function Choice({
  n,
  label,
  testId,
  data,
  disabled,
  onPick,
}: {
  n: number;
  label: string;
  testId: string;
  data: Record<string, string>;
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-keyshortcuts={String(n)}
      data-testid={testId}
      {...data}
      className="flex min-h-12 items-center gap-2 rounded-2xl border-2 border-graticule bg-ocean px-3 py-2 text-left font-semibold outline-none transition-colors hover:border-gold focus-visible:border-gold disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span aria-hidden="true" className="font-sign text-sm text-chalk-dim">
        {n}
      </span>
      <span className="min-w-0 flex-1 leading-tight">{label}</span>
    </button>
  );
}

function BankButton({
  pot,
  onBank,
  compact = false,
}: {
  pot: number;
  onBank: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onBank}
      aria-keyshortcuts="B"
      className={`shrink-0 rounded-full border-2 border-sonar font-semibold text-sonar transition hover:bg-sonar/10 ${compact ? "px-4 py-2.5" : "min-h-11 px-6 py-2"}`}
    >
      {`Bank ${formatPoints(pot)}`}
    </button>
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

function AnswerCard({
  result,
  record,
  units,
  last,
  friend,
  onNext,
}: {
  result: LuckResult;
  record: GameRecord;
  units: Units;
  last: boolean;
  /** On a friend's challenge: how far they went on this photo, shown once you've finished it. */
  friend: LuckPlay | null;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, []);
  const { place, credit } = record.photo;
  const kept = result.points > 0;
  return (
    <section
      aria-labelledby="luck-answer"
      className="wb-card wb-reveal-card pointer-events-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-6"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-chalk-dim">{`It was ${place}.`}</p>
        <UnitsSwitch />
      </div>
      <h2
        id="luck-answer"
        className={`font-sign text-3xl font-extrabold leading-tight md:text-4xl ${kept ? "text-sonar" : "text-flare"}`}
      >
        {luckHeadline(result.play, units)}
      </h2>
      <p className="mt-2 text-sm text-chalk-dim" data-testid="luck-atlas">
        {atlasLuckLine(result.atlas, units)}
      </p>
      {friend && (
        <p className="mt-1 text-sm text-chalk-dim" data-testid="luck-friend">
          <span className="text-flare">Friend</span>
          {`: ${luckFriendWords(friend, units)}.`}
        </p>
      )}
      <div className="mt-4 flex items-center gap-4 md:mt-5">
        <button
          ref={nextRef}
          type="button"
          onClick={onNext}
          className="shrink-0 rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
        >
          {last ? "See the result" : "Next photo"}
        </button>
        <a
          href={credit.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 truncate text-xs leading-6 text-chalk-dim underline decoration-graticule underline-offset-2 hover:text-chalk"
        >
          Photo: {credit.author}, {credit.license}
        </a>
      </div>
    </section>
  );
}

/** Each photo of a game: how far you went and what it paid, and Atlas's run. */
function PhotoList({
  results,
  units,
  friend = null,
}: {
  results: readonly LuckResult[];
  units: Units;
  /** On a friend's challenge: their run on each photo, listed under yours. */
  friend?: LuckChallenge | null;
}) {
  return (
    <ol className="mt-6 space-y-2" aria-label="Your photos">
      {results.map((r, i) => (
        <li key={r.id} className="text-sm" data-testid="luck-row">
          <span className="flex items-baseline justify-between gap-4">
            <span className="text-chalk-dim">{`Photo ${i + 1}: ${luckHeadline(r.play, units)}`}</span>
            <span className="tabular shrink-0 font-semibold">{formatPoints(r.points)}</span>
          </span>
          <span className="block text-chalk-dim">{atlasLuckLine(r.atlas, units)}</span>
          {friend?.plays[i] && (
            <span className="block text-chalk-dim">
              <span className="text-flare">Friend</span>
              {`: ${luckFriendWords(friend.plays[i], units)}.`}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Today's Push your luck once its last photo is played, on this visit or an earlier one. */
function DayResult({
  day,
  results,
  units,
  now,
}: {
  day: string;
  results: readonly LuckResult[];
  units: Units;
  now?: () => Date;
}) {
  const { you, atlas, allTheWay } = luckTotals(results);
  return (
    <DailyRunResult
      game="Push your luck"
      day={day}
      unit="game"
      headline={`${formatPoints(you)} points`}
      summary={`${luckVerdict(you, atlas)}: ${formatPoints(you)} to Atlas's ${formatPoints(atlas)}. You took ${allTheWay} of ${results.length} all the way.`}
      shareText={(href) => luckDailyShare(day, results, href)}
      freeHref="/push-your-luck"
      now={now}
    >
      <PhotoList results={results} units={units} />
    </DailyRunResult>
  );
}

function Finished({
  results,
  best,
  newBest,
  units,
  seed,
  challenge,
  onAgain,
}: {
  results: readonly LuckResult[];
  best: number;
  newBest: boolean;
  units: Units;
  /** The game's seed, for a challenge link. */
  seed: number;
  /** The friend's challenge this game answered, if it was one. */
  challenge: LuckChallenge | null;
  onAgain: () => void;
}) {
  const none = results.length === 0;
  const { you, atlas, allTheWay, atlasAllTheWay } = luckTotals(results);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
      <p className="text-sm text-gold">Push your luck</p>
      <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
        {none ? "No photos to play yet" : `${formatPoints(you)} points`}
      </h1>
      {none ? (
        <p className="mt-4 text-lg text-chalk-dim">
          Push your luck needs photos Atlas has guessed.
        </p>
      ) : (
        <>
          <p className="mt-4 text-lg text-chalk-dim" data-testid="luck-final">
            {`${luckVerdict(you, atlas)}: ${formatPoints(you)} to Atlas's ${formatPoints(atlas)}, of ${formatPoints(results.length * LUCK_PHOTO_MAX)}. You took ${allTheWay} of ${results.length} all the way, Atlas ${atlasAllTheWay}. `}
            {challenge
              ? ""
              : newBest
                ? "That's your new best!"
                : best > 0
                  ? `Your best is ${formatPoints(best)}.`
                  : ""}
          </p>
          {challenge && (
            <p className="mt-2 text-chalk" data-testid="luck-challenge-line">
              {luckChallengeLine(results, challenge)}
            </p>
          )}
          <PhotoList results={results} units={units} friend={challenge} />
        </>
      )}
      <div className="mt-8 flex flex-wrap items-center gap-4">
        {!none && (
          <button
            type="button"
            onClick={onAgain}
            className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
          >
            {challenge ? "Play a fresh game" : "Play again"}
          </button>
        )}
        {results.length === LUCK_PHOTOS && (
          <ChallengeButton seed={seed} results={results} answering={challenge} />
        )}
        <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
          Back to the main game
        </Link>
      </div>
    </main>
  );
}

/**
 * Challenge a friend from a whole free game (src/lib/game/luckChallenge.ts): a link to the same
 * five photos and names with how far you went on each. Answering a challenge, it sends one back,
 * with the head-to-head picture beside it.
 */
function ChallengeButton({
  seed,
  results,
  answering,
}: {
  seed: number;
  results: readonly LuckResult[];
  answering: LuckChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () => luckChallengeText(seed, results, window.location.href, answering ?? undefined);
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
            headToHead={luckHeadToHead(results, answering, window.location.href)}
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
