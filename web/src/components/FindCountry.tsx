"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { countryName } from "@/lib/countries";
import { isShortcut } from "@/lib/controls";
import { runToday } from "@/lib/game/dailyRuns";
import { atlasPercent } from "@/lib/game/nameCountry";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  FIND_ROUNDS,
  atlasFindScore,
  atlasWeight,
  dealFindRounds,
  findReducer,
  findScore,
  initialFind,
  judgeFind,
  loadBestFind,
  rememberFind,
  type FindResult,
  type FindRound,
} from "@/lib/game/findCountry";
import {
  FIND_CHALLENGE_PARAM,
  findChallengeLine,
  findChallengeScore,
  findChallengeText,
  findFriendTap,
  findFriendWords,
  findHeadToHead,
  parseFindChallenge,
  type FindChallenge,
} from "@/lib/game/findChallenge";
import {
  dailyFindRounds,
  findDailyShare,
  findDayResults,
  findResume,
  loadFindDay,
  rememberFindDay,
  type FindDayTap,
} from "@/lib/game/findDaily";
import { keepFindRound } from "@/lib/game/findMixUps";
import { placeholderUrl, sources } from "@/lib/photoSources";
import { sendShare, type ShareOutcome } from "@/lib/share";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import { HeadToHeadButton } from "./HeadToHeadButton";

/** Why a challenge link was set aside for a fresh game. */
export const FIND_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh game instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh game, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(FIND_CHALLENGE_PARAM)) return;
  url.searchParams.delete(FIND_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it plays these eight rounds, in the same order.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

type FindCountryProps = {
  deck: Deck;
  /** Photo id → country for every photo the game can deal (`bundledSameCountries`). */
  countries: Readonly<Record<string, string>>;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that deals each game. */
  random?: () => number;
  /**
   * Today's game (src/lib/game/findDaily.ts): the day's eight rounds, one try a day, picked back
   * up after a reload at the first round not yet tapped.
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
export function findAtlasLine(result: FindResult, country: string): string {
  const name = countryName(country);
  if (!result.atlas) return `Atlas didn't list ${name} for any of these four, so it sat this out.`;
  const sure = `${atlasPercent(result.atlas.p)}%`;
  return `Atlas tapped photo ${result.atlas.index + 1}, giving ${name} ${sure} there: ${result.atlasCorrect ? "right" : "wrong"}.`;
}

/** Where the right photo and your tap were taken, for the answer card. */
export function findTruthLine(
  result: FindResult,
  country: string,
  countries: readonly string[],
): string {
  const found = `Photo ${result.answer + 1} was taken in ${countryName(country)}.`;
  return result.correct
    ? found
    : `${found} Yours, photo ${result.pick + 1}, was taken in ${countryName(countries[result.pick])}.`;
}

/**
 * Find the country (src/lib/game/findCountry.ts): one country named, four photos from its
 * continent; tap the one taken there. Eight rounds a game against Atlas's own reads of the photos.
 */
export default function FindCountry({
  deck,
  countries,
  loadRecords,
  random,
  daily = false,
  now,
}: FindCountryProps) {
  const [state, dispatch] = useReducer(findReducer, initialFind);
  const [best, setBest] = useState(0);
  // The best before this game, so the end can say when it was beaten.
  const [bestBefore, setBestBefore] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // The day today's game was dealt for, kept when the clock passes midnight mid-game, and the
  // taps kept for it so far.
  const [day, setDay] = useState<string | null>(null);
  const dayTaps = useRef<FindDayTap[]>([]);
  // A friend's challenge this game answers (src/lib/game/findChallenge.ts): their eight rounds and
  // the photo they tapped in each, shown once you've tapped yours.
  const [challenge, setChallenge] = useState<FindChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Deal a game; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        const dealt = dailyFindRounds(countries, today);
        const kept = findResume(dealt, loadFindDay(today)?.taps, countries);
        const from = findDayResults(kept);
        dayTaps.current = kept.slice(0, from.length);
        setDay(today);
        dispatch({ type: "start", rounds: dealt, from });
        return;
      }
      const stored = loadBestFind();
      setBest(stored);
      setBestBefore(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(FIND_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseFindChallenge(value, countries);
      setNotice(linked && !linked.ok ? FIND_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        dispatch({ type: "start", rounds: linked.challenge.rounds });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      dispatch({ type: "start", rounds: dealFindRounds(countries, random ?? Math.random) });
    },
    [countries, daily, now, random],
  );

  // The game is dealt in the browser after hydration, never at build time.
  useEffect(() => {
    const id = requestAnimationFrame(() => start(true));
    return () => cancelAnimationFrame(id);
  }, [start]);

  const load = useCallback(
    (ids: string[]) => (loadRecords ? loadRecords(ids) : fetchRecords(deck, ids)),
    [deck, loadRecords],
  );

  const playing = state.phase === "picking" || state.phase === "answered" ? state : null;
  // The round on screen and the one after it, so the next round opens without waiting.
  const wanted = useMemo(
    () =>
      playing ? playing.rounds.slice(playing.index, playing.index + 2).flatMap((r) => r.ids) : [],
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
  const shown = useMemo(() => round?.ids.map((id) => records.get(id)) ?? [], [round, records]);
  const loaded = shown.length > 0 && shown.every((r) => r !== undefined);
  const ready = state.phase === "picking" && loaded;
  const answered = state.phase === "answered" ? state : null;
  const result = answered ? answered.results[answered.index] : null;

  // Warm the cache with the next round's photos while the player reads the answer.
  const upcoming = playing?.rounds[playing.index + 1];
  useEffect(() => {
    for (const id of upcoming?.ids ?? []) {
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
        countries: shown.map((r) => r!.photo.country.toUpperCase()),
        atlas: shown.map((r) => r!.atlas),
      } as const;
      // Every round counts once toward who you mistake for whom on Your map, in any game.
      const round = state.rounds[state.index];
      const judged = judgeFind(round, index, action.countries, action.atlas);
      if (judged) keepFindRound(round.country, action.countries, judged);
      // Today's taps are kept the moment each is made, so a reload can't take one back.
      if (day) {
        dayTaps.current = [
          ...dayTaps.current,
          {
            country: round.country,
            ids: round.ids,
            countries: action.countries,
            pick: index,
            atlas: action.atlas.map((guess) => atlasWeight(guess, round.country)),
          },
        ];
        rememberFindDay(day, dayTaps.current);
        dispatch(action);
        return;
      }
      const after = findReducer(state, action);
      // The best is kept as soon as the last round is answered, so leaving from the answer keeps it.
      // A friend's challenge never counts as one: its rounds were picked by someone who had seen them.
      if (!challenge && after.phase === "answered" && after.index === after.rounds.length - 1) {
        setBest(rememberFind(findScore(after.results), after.rounds.length));
      }
      dispatch(action);
    },
    [state, loaded, shown, day, challenge],
  );

  // 1 to 4 tap a photo from the keyboard.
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
    const right = findScore(state.results);
    const whole = state.rounds.length === FIND_ROUNDS;
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
        <p className="text-sm text-gold">Find the country</p>
        <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
          {none ? "No photos to play yet" : `${right} of ${rounds(state.rounds.length)} found`}
        </h1>
        {none ? (
          <p className="mt-4 text-lg text-chalk-dim">
            Find the country needs photos Atlas has guessed from at least four countries of a
            continent.
          </p>
        ) : (
          <>
            <p className="mt-4 text-lg text-chalk" data-testid="find-versus">
              {versusLine(state.results)}
            </p>
            {challenge && (
              <p className="mt-2 text-chalk" data-testid="find-challenge-line">
                {findChallengeLine(state.results, challenge)}
              </p>
            )}
            {whole && !challenge && (
              <p className="mt-2 text-chalk-dim" data-testid="find-best">
                {right > bestBefore
                  ? "That's your new best!"
                  : `Your best is ${best} of ${FIND_ROUNDS}.`}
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
          {whole && state.results.length === FIND_ROUNDS && (
            <ChallengeButton rounds={state.rounds} results={state.results} answering={challenge} />
          )}
          <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
            Back to the main game
          </Link>
        </div>
      </main>
    );
  }

  const right = playing ? findScore(playing.results) : 0;
  const target = round ? countryName(round.country) : null;

  return (
    <main
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "picking"}
    >
      <h1 className="sr-only">{`Whereabout: Find the country${daily ? ", today" : ""}, ${right} found`}</h1>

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
              ? `Find the country${daily ? " today" : ""}: round ${playing.index + 1} of ${playing.rounds.length}`
              : "Find the country"}
          </p>
          {challenge && (
            <p className="text-sm text-chalk-dim" data-testid="find-challenge">
              {`A friend's challenge: ${findChallengeScore(challenge)} of ${FIND_ROUNDS} to beat`}
            </p>
          )}
          <Link
            href={daily ? "/find-country" : "/find-country/daily"}
            className="text-sm text-gold underline underline-offset-2 hover:brightness-110"
          >
            {daily ? "Free games" : "Today's game"}
          </Link>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          <GamesMenu screen="find-country" streakHref="/streak" />
          <ControlsHelp screen="find-country" />
          <dl className="text-right">
            <dt className="text-sm text-chalk-dim">Found</dt>
            <dd className="font-sign tabular text-3xl font-bold leading-none" aria-live="polite">
              {right}
            </dd>
            {challenge && playing && (
              <div className="mt-1 flex justify-end gap-1.5 text-sm text-chalk-dim">
                <dt>Friend</dt>
                <dd className="tabular text-flare" data-testid="find-friend-score">
                  {findChallengeScore(challenge, playing.results.length)}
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
        data-testid="find-target"
        data-country={round?.country}
      >
        {target ? (
          <>
            Which photo was taken in <span className="text-gold">{target}</span>?
          </>
        ) : (
          " "
        )}
      </p>

      <div
        role="group"
        aria-label={target ? `Photos: which was taken in ${target}?` : "Photos"}
        className="grid min-h-0 flex-1 grid-cols-2 grid-rows-2 gap-2 px-2 pb-2 md:gap-3 md:px-6 md:pb-6"
      >
        {(round?.ids ?? []).map((id, i) => (
          <FindPhoto
            key={id}
            n={i + 1}
            record={shown[i]}
            disabled={!ready}
            onPick={() => pick(i)}
            result={result}
          />
        ))}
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
          <FindCard
            key={answered.index}
            result={result}
            country={round.country}
            countries={shown.map((r) => r!.photo.country)}
            atlasTally={atlasFindScore(answered.results)}
            friend={challenge ? findFriendTap(challenge, answered.index) : null}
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
 * the same rounds instead, in a second row under yours.
 */
function TapRow({
  results,
  friend = null,
}: {
  results: readonly FindResult[];
  friend?: FindChallenge | null;
}) {
  const marks = friend
    ? results.map((_, i) => findFriendTap(friend, i)?.correct ?? false)
    : results.map((r) => r.correct);
  const who = friend ? "Your friend's" : "Your";
  return (
    <>
      {friend && <p className="mt-3 text-sm text-chalk-dim">Your friend</p>}
      <ol
        className={`${friend ? "mt-1" : "mt-6"} grid grid-cols-8 gap-1.5`}
        aria-label={`${who} taps, round by round`}
        data-testid={friend ? "find-friend-row" : undefined}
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
function versusLine(results: readonly FindResult[]): string {
  const right = findScore(results);
  const atlas = atlasFindScore(results);
  if (atlas.played === 0) return "Atlas sat this game out.";
  const call =
    atlas.played === results.length
      ? right > atlas.right
        ? "You beat Atlas!"
        : right === atlas.right
          ? "You drew with Atlas."
          : "Atlas wins this one."
      : "";
  return `Atlas found ${atlas.right} of the ${rounds(atlas.played)} it played. ${call}`.trim();
}

/** Today's Find the country once its last round is tapped, on this visit or an earlier one. */
function DayResult({
  day,
  results,
  now,
}: {
  day: string;
  results: readonly FindResult[];
  now?: () => Date;
}) {
  return (
    <DailyRunResult
      game="Find the country"
      day={day}
      unit="game"
      headline={`${findScore(results)} of ${rounds(results.length)} found`}
      summary={versusLine(results)}
      shareText={(href) => findDailyShare(day, results, href)}
      freeHref="/find-country"
      now={now}
    >
      <TapRow results={results} />
    </DailyRunResult>
  );
}

function FindPhoto({
  n,
  record,
  disabled,
  onPick,
  result,
}: {
  n: number;
  record: GameRecord | undefined;
  disabled: boolean;
  onPick: () => void;
  result: FindResult | null;
}) {
  const photo = record?.photo;
  const src = photo ? sources(photo) : null;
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
      data-testid={`find-photo-${n}`}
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
        {src && (
          // Wikimedia thumbnails, already sized; next/image can't optimise a static export.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={photo!.id}
            src={src.src}
            srcSet={src.srcSet}
            sizes="(min-width: 768px) 50vw, 50vw"
            alt=""
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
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
        <span className="pointer-events-none absolute inset-x-1.5 bottom-7 truncate rounded-full bg-ocean-deep/85 px-2 py-0.5 text-xs md:text-sm">
          {countryName(photo.country)}
        </span>
      )}
      {photo && (
        <a
          href={photo.credit.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className={`absolute bottom-0.5 right-1.5 max-w-[85%] truncate text-[11px] leading-6 text-chalk-dim underline decoration-graticule underline-offset-2 hover:text-chalk ${revealed ? "" : "hidden md:block"}`}
        >
          Photo: {photo.credit.author}, {photo.credit.license}
        </a>
      )}
    </div>
  );
}

function FindCard({
  result,
  country,
  countries,
  atlasTally,
  friend,
  last,
  onNext,
}: {
  result: FindResult;
  country: string;
  countries: readonly string[];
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
      aria-labelledby="find-verdict"
      className="pointer-events-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-y-auto rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl md:p-5"
    >
      <h2
        id="find-verdict"
        className={`font-sign text-3xl font-extrabold leading-tight ${result.correct ? "text-sonar" : "text-flare"}`}
      >
        {result.correct ? "Found it" : "Not that one"}
      </h2>
      <p className="mt-1 text-chalk">{findTruthLine(result, country, countries)}</p>
      <p className="mt-2 text-sm text-chalk-dim" data-testid="find-atlas">
        {`${findAtlasLine(result, country)} `}
        {atlasTally.played > 0 &&
          `Atlas this game: ${atlasTally.right} of ${rounds(atlasTally.played)}.`}
      </p>
      {friend && (
        <p className="mt-1 text-sm text-chalk-dim" data-testid="find-friend">
          <span className="text-flare">Friend</span>
          {`: ${findFriendWords(friend)}.`}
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
 * Challenge a friend from a whole free game (src/lib/game/findChallenge.ts): a link to the same
 * eight rounds with the photo you tapped in each. Answering a challenge, it sends one back, with
 * the head-to-head picture beside it.
 */
function ChallengeButton({
  rounds,
  results,
  answering,
}: {
  rounds: readonly FindRound[];
  results: readonly FindResult[];
  answering: FindChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () =>
    findChallengeText(rounds, results, window.location.href, answering ?? undefined);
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
            headToHead={findHeadToHead(results, answering, window.location.href)}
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
