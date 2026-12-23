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
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import { atlasPercent } from "@/lib/game/nameCountry";
import {
  PBP_COUNTRIES,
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
  type PbpRound,
} from "@/lib/game/photoByPhoto";
import {
  PBP_CHALLENGE_PARAM,
  parsePbpChallenge,
  pbpChallengeLine,
  pbpChallengeScore,
  pbpChallengeText,
  pbpFriendWords,
  pbpHeadToHead,
  type PbpChallenge,
} from "@/lib/game/pbpChallenge";
import { recordPbpCall } from "@/lib/game/pbpCalls";
import {
  dailyPbpRounds,
  dailyPbpSeed,
  loadPbpDay,
  pbpResume,
  pbpDailyShare,
  rememberPbpDay,
} from "@/lib/game/pbpDaily";
import { sources } from "@/lib/photoSources";
import { sendShare, type ShareOutcome } from "@/lib/share";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult } from "./DailyRunShare";
import GamesMenu from "./GamesMenu";
import { HeadToHeadButton } from "./HeadToHeadButton";
import PhotoViewer from "./PhotoViewer";

type PhotoByPhotoProps = {
  deck: Deck;
  /** The countries a game can deal, with their photos (`bundledPbpCountries`). */
  countries: Record<string, readonly string[]>;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that deals each game. */
  random?: () => number;
  /**
   * Today's game (src/lib/game/pbpDaily.ts): the day's five countries and photos, one try a day,
   * picked back up after a reload at the first country not yet named.
   */
  daily?: boolean;
  /** For tests: the clock that picks today's game. */
  now?: () => Date;
};

/** Why a challenge link was set aside for a fresh game. */
export const PBP_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh game instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh game, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(PBP_CHALLENGE_PARAM)) return;
  url.searchParams.delete(PBP_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied: "Challenge link copied. Whoever opens it plays these five countries, photo by photo.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

/**
 * Photo by photo (src/lib/game/photoByPhoto.ts): five countries, each shown one photo at a time;
 * name it from four as early as you dare. Atlas pools its reads of the same photos and names one
 * when it is sure enough.
 */
export default function PhotoByPhoto({
  deck,
  countries,
  loadRecords,
  random,
  daily = false,
  now,
}: PhotoByPhotoProps) {
  const [state, dispatch] = useReducer(pbpReducer, initialPbp);
  const [seed, setSeed] = useState(0);
  const [best, setBest] = useState(0);
  // The best before this game, so its end can say when it was beaten.
  const [bestBefore, setBestBefore] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // Which of the photos out is on the big screen: the newest, unless one is tapped.
  const [viewing, setViewing] = useState(0);
  // The day today's game was dealt for, kept when the clock passes midnight mid-game.
  const [day, setDay] = useState<string | null>(null);
  // A friend's challenge this game answers (src/lib/game/pbpChallenge.ts): their countries,
  // photos and names, and how they played each, shown once you have named that country.
  const [challenge, setChallenge] = useState<PbpChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Deal a game; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      setViewing(0);
      if (daily) {
        const today = runToday(now?.());
        const rounds = dailyPbpRounds(countries, today);
        setDay(today);
        setSeed(dailyPbpSeed(today));
        dispatch({ type: "start", rounds, from: pbpResume(rounds, loadPbpDay(today)?.results) });
        return;
      }
      const stored = loadBestPbp();
      setBest(stored);
      setBestBefore(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(PBP_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parsePbpChallenge(value, countries);
      setNotice(linked && !linked.ok ? PBP_CHALLENGE_NOTICE[linked.reason] : null);
      if (linked?.ok) {
        setChallenge(linked.challenge);
        setSeed(linked.challenge.seed);
        dispatch({ type: "start", rounds: linked.challenge.rounds });
        return;
      }
      setChallenge(null);
      dropChallengeParam();
      const next = Math.floor((random ?? Math.random)() * 2 ** 32);
      setSeed(next);
      dispatch({ type: "start", rounds: dealPbp(countries, next) });
    },
    [countries, daily, now, random],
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
      const action = { type: "picked", country, options, atlas } as const;
      // Today's names are kept after every one, so a reload can't take one back.
      const after = pbpReducer(naming, action);
      if (after.phase === "answered") {
        if (day) rememberPbpDay(day, after.results);
        // Every country counts once toward how early you call it on Your map, in any game.
        recordPbpCall(after.result);
      }
      dispatch(action);
    },
    [naming, ready, roundRecords, options, day],
  );

  const next = useCallback(() => {
    const after = pbpReducer(state, { type: "next" });
    // Today's game is played once for the day, apart from the free games' best, and a friend's
    // challenge never counts as one: its countries were picked by someone who had seen them.
    if (after.phase === "finished" && !day && !challenge) {
      setBest(rememberPbp(pbpTotals(after.results).you));
    }
    setViewing(0);
    dispatch({ type: "next" });
  }, [challenge, day, state]);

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

  if (state.phase === "finished" && day && state.results.length > 0) {
    return <DayResult day={day} results={state.results} now={now} />;
  }

  if (state.phase === "none" || state.phase === "finished") {
    return (
      <Finished
        results={state.phase === "finished" ? state.results : []}
        rounds={state.phase === "finished" ? state.rounds : []}
        seed={seed}
        best={best}
        newBest={
          !challenge && state.phase === "finished" && pbpTotals(state.results).you > bestBefore
        }
        challenge={challenge}
        onAgain={() => start()}
      />
    );
  }

  const results = playing?.results ?? [];
  const totals = pbpTotals(results);
  const of = playing?.rounds.length ?? 0;
  const worth = pbpPoints(shown, true);

  return (
    <main
      className="wb-aside relative flex h-dvh w-full flex-col overflow-hidden bg-ocean-deep"
      data-phase={answered ? "revealed" : "guessing"}
      data-country={round?.country}
      data-shown={shown}
    >
      <h1 className="sr-only">{`Whereabout: Photo by photo${daily ? ", today" : ""}, country ${(playing?.index ?? 0) + 1} of ${of}`}</h1>

      <header className="flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">
            {`Photo by photo${daily ? ", today" : ""}: country ${(playing?.index ?? 0) + 1} of ${of}`}
          </p>
          <p className="text-sm text-chalk-dim" data-testid="pbp-worth">
            {answered
              ? `All ${PBP_PHOTOS} of its photos`
              : `${photosWord(shown)} out: a right name scores ${worth}`}
          </p>
          {challenge && (
            <p className="text-sm text-chalk-dim" data-testid="pbp-challenge">
              {`A friend's challenge: ${pbpChallengeScore(challenge)} to beat`}
            </p>
          )}
          <div className="mt-2 flex items-center gap-2">
            <GamesMenu screen="photo-by-photo" streakHref="/streak" />
            <ControlsHelp screen="photo-by-photo" />
            <Link
              href={daily ? "/photo-by-photo" : "/photo-by-photo/daily"}
              className="tap-24 whitespace-nowrap text-sm text-gold underline underline-offset-2 hover:brightness-110"
            >
              {daily ? "Free games" : "Today's game"}
            </Link>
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
            {challenge && (
              <div className="flex justify-end gap-1.5 text-sm text-chalk-dim">
                <dt>Friend</dt>
                <dd className="tabular text-flare" data-testid="pbp-friend-score">
                  {pbpChallengeScore(challenge, results.length)}
                </dd>
              </div>
            )}
            {!daily && !challenge && (
              <div className="flex justify-end gap-1.5 text-sm text-chalk-dim">
                <dt>Best</dt>
                <dd className="tabular">{best}</dd>
              </div>
            )}
          </dl>
        </div>
      </header>

      <div className="wb-aside-photo relative min-h-0 flex-1 overflow-hidden" data-testid="pbp-photo">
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
      <div className="wb-aside-names z-10 mx-auto grid w-full max-w-3xl shrink-0 grid-cols-2 gap-2 px-2 pt-2 md:grid-cols-4 md:px-6">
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

      {notice && naming && results.length === 0 && (
        <p role="status" className="px-4 pt-2 text-center text-sm text-chalk-dim">
          {notice}
        </p>
      )}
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
            friend={challenge?.plays[answered.index] ?? null}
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
  const box = "block h-11 w-11 sideways:max-md:h-9 sideways:max-md:w-9 overflow-hidden rounded-lg border-2";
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
  friend,
  credit,
  onNext,
}: {
  result: PbpResult;
  /** Where each of the country's photos was taken, in the order they came. */
  places: readonly string[];
  last: boolean;
  /** On a friend's challenge: how they played this country, shown once you've named it. */
  friend: { shown: number; right: boolean } | null;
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
      {friend && (
        <p className="mt-1 text-sm text-chalk-dim" data-testid="pbp-friend">
          <span className="text-flare">Friend</span>
          {`: ${pbpFriendWords(friend)}.`}
        </p>
      )}
      <div className="wb-aside-next mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 md:mt-3 sideways:flex-nowrap">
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

/** Each country of a game: what each side named, after how many photos, and the points. */
function CountryList({
  results,
  friend = null,
}: {
  results: readonly PbpResult[];
  /** On a friend's challenge: how they played each country, listed under yours. */
  friend?: PbpChallenge | null;
}) {
  return (
    <ol className="mt-6 space-y-3" aria-label="Your countries">
      {results.map((r, i) => (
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
          {friend?.plays[i] && (
            <p className="text-sm text-chalk-dim">
              <span className="text-flare">Friend</span>
              {`: ${pbpFriendWords(friend.plays[i])}.`}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Today's Photo by photo once its last country is named, on this visit or an earlier one. */
function DayResult({
  day,
  results,
  now,
}: {
  day: string;
  results: readonly PbpResult[];
  now?: () => Date;
}) {
  const { you, atlas, right, atlasRight } = pbpTotals(results);
  return (
    <DailyRunResult
      game="Photo by photo"
      day={day}
      unit="game"
      headline={`${you} of ${results.length * PBP_PHOTOS} points`}
      summary={`${pbpVerdict(you, atlas)}: ${pointsWord(you)} to Atlas's ${atlas}. You named ${right} of ${results.length} countries, Atlas ${atlasRight}.`}
      shareText={(href) => pbpDailyShare(day, results, href)}
      freeHref="/photo-by-photo"
      now={now}
    >
      <CountryList results={results} />
    </DailyRunResult>
  );
}

function Finished({
  results,
  rounds,
  seed,
  best,
  newBest,
  challenge,
  onAgain,
}: {
  results: readonly PbpResult[];
  /** The game's countries and photos, for a challenge link. */
  rounds: readonly PbpRound[];
  seed: number;
  best: number;
  newBest: boolean;
  /** The friend's challenge this game answered, if it was one. */
  challenge: PbpChallenge | null;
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
            {challenge
              ? ""
              : newBest
                ? "That's your new best!"
                : best > 0
                  ? `Your best is ${best}.`
                  : ""}
          </p>
          {challenge && (
            <p className="mt-2 text-chalk" data-testid="pbp-challenge-line">
              {pbpChallengeLine(results, challenge)}
            </p>
          )}
          <CountryList results={results} friend={challenge} />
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
        {results.length === PBP_COUNTRIES && rounds.length === PBP_COUNTRIES && (
          <ChallengeButton seed={seed} rounds={rounds} results={results} answering={challenge} />
        )}
        <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
          Back to the main game
        </Link>
      </div>
    </main>
  );
}

/**
 * Challenge a friend from a whole free game (src/lib/game/pbpChallenge.ts): a link to the same
 * countries, photos and names with how you played each. Answering a challenge, it sends one back,
 * with the head-to-head picture beside it.
 */
function ChallengeButton({
  seed,
  rounds,
  results,
  answering,
}: {
  seed: number;
  rounds: readonly PbpRound[];
  results: readonly PbpResult[];
  answering: PbpChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () =>
    pbpChallengeText(seed, rounds, results, window.location.href, answering ?? undefined);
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
            headToHead={pbpHeadToHead(results, answering, window.location.href)}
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
