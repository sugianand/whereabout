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

import { isShortcut } from "@/lib/controls";
import { runToday } from "@/lib/game/dailyRuns";
import { fetchRecords, type Deck, type GameRecord } from "@/lib/game/deck";
import {
  BOARD,
  BOARDS,
  MATCH_MAX,
  PLACE_KEYS,
  atlasPairs,
  boardVerdict,
  dealMatch,
  initialMatch,
  loadBestMatch,
  matchReducer,
  placeOrder,
  rememberMatch,
  rightPairs,
  type LockedBoard,
} from "@/lib/game/matchUp";
import {
  dailyMatchBoards,
  loadMatchDay,
  matchDailyShare,
  matchTotals,
  rememberMatchDay,
  resumeMatch,
  settleMatch,
} from "@/lib/game/matchDaily";
import {
  MATCH_CHALLENGE_PARAM,
  friendPairLine,
  friendScores,
  friendTotal,
  matchChallengeBoards,
  matchChallengeLine,
  matchChallengeText,
  matchHeadToHead,
  parseMatchChallenge,
  type MatchChallenge,
} from "@/lib/game/matchChallenge";
import { keepMatchBoard } from "@/lib/game/matchMixUps";
import { placeholderUrl, sources } from "@/lib/photoSources";
import { sendShare, type ShareOutcome } from "@/lib/share";

import ControlsHelp from "./ControlsHelp";
import { DailyRunResult } from "./DailyRunShare";
import GamePhoto from "./GamePhoto";
import GamesMenu from "./GamesMenu";
import { HeadToHeadButton } from "./HeadToHeadButton";

type MatchUpProps = {
  deck: Deck;
  /** The photos the game can deal, by country (`bundledMatchCountries`). */
  pool: Readonly<Record<string, string>>;
  /** For tests: load records without the network. Defaults to fetching the static files. */
  loadRecords?: (ids: string[]) => Promise<GameRecord[]>;
  /** For tests: the randomness that deals each game. */
  random?: () => number;
  /**
   * Today's game (src/lib/game/matchDaily.ts): the day's three boards, one try a day, picked
   * back up after a reload at the first board not yet locked.
   */
  daily?: boolean;
  /** For tests: the clock that picks today's game. */
  now?: () => Date;
};

const LETTERS = PLACE_KEYS.map((k) => k.toUpperCase());

/** Why a challenge link was set aside for a fresh game. */
export const MATCH_CHALLENGE_NOTICE = {
  malformed: "That challenge link was cut short, so here's a fresh game instead.",
  missing: "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
} as const;

/** Take the challenge out of the address, so a reload deals a fresh game, not the old link. */
function dropChallengeParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(MATCH_CHALLENGE_PARAM)) return;
  url.searchParams.delete(MATCH_CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

const CHALLENGE_NOTE: Record<ShareOutcome, string> = {
  shared: "Challenge sent.",
  copied:
    "Challenge link copied. Whoever opens it pairs these three boards, with the same five places on each.",
  cancelled: "",
  failed: "Couldn't copy the link. Your browser blocked the clipboard.",
};

/**
 * Match up (src/lib/game/matchUp.ts): five photos from five countries of one continent and the
 * five places they were taken. Tap a photo, then its place; lock the board in once every photo
 * has one. Atlas pairs the same photos by its own pins.
 */
export default function MatchUp({
  deck,
  pool,
  loadRecords,
  random,
  daily = false,
  now,
}: MatchUpProps) {
  const [state, dispatch] = useReducer(matchReducer, initialMatch);
  const [best, setBest] = useState(0);
  const [bestBefore, setBestBefore] = useState(0);
  const [records, setRecords] = useState<ReadonlyMap<string, GameRecord>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  // The day today's game was dealt for, kept when the clock passes midnight mid-game.
  const [day, setDay] = useState<string | null>(null);
  // A friend's challenge this game answers (src/lib/game/matchChallenge.ts): their three boards
  // and how they paired each, shown once you have locked a board in.
  const [challenge, setChallenge] = useState<MatchChallenge | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /** Deal a game; `fromLink` takes up a challenge the address carries, as the page opens. */
  const start = useCallback(
    (fromLink = false) => {
      if (daily) {
        const today = runToday(now?.());
        setDay(today);
        const boards = dailyMatchBoards(pool, today);
        const from = resumeMatch(boards, loadMatchDay(today)?.boards);
        dispatch({ type: "start", boards, from });
        return;
      }
      const stored = loadBestMatch();
      setBest(stored);
      setBestBefore(stored);
      const value = fromLink
        ? new URLSearchParams(window.location.search).get(MATCH_CHALLENGE_PARAM)
        : null;
      const linked = value === null ? null : parseMatchChallenge(value, pool);
      if (linked?.ok) {
        setNotice(null);
        setChallenge(linked.challenge);
        dispatch({ type: "start", boards: matchChallengeBoards(linked.challenge, pool) });
        return;
      }
      setChallenge(null);
      setNotice(linked ? MATCH_CHALLENGE_NOTICE[linked.reason] : null);
      dropChallengeParam();
      dispatch({ type: "start", boards: dealMatch(pool, random ?? Math.random) });
    },
    [daily, now, pool, random],
  );

  // The game is dealt in the browser after hydration, never at build time.
  useEffect(() => {
    const id = requestAnimationFrame(() => start(true));
    return () => cancelAnimationFrame(id);
  }, [start]);

  const load = useCallback(
    (wanted: string[]) => (loadRecords ? loadRecords(wanted) : fetchRecords(deck, wanted)),
    [deck, loadRecords],
  );

  // The board on screen and the next, so the next board opens without waiting.
  const playing = state.phase === "matching" || state.phase === "revealed" ? state : null;
  // A day already over shows its boards' places, so their records are fetched too.
  const dayOver = state.phase === "over" && day ? state.locked : null;
  const wanted = useMemo(
    () =>
      playing
        ? playing.boards.slice(playing.board, playing.board + 2).flatMap((b) => b.ids)
        : (dayOver?.flatMap((b) => [...b.ids]) ?? []),
    [playing, dayOver],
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

  const board = playing ? playing.boards[playing.board] : null;
  const boardRecords = useMemo(() => {
    if (!board) return null;
    const recs = board.ids.map((id) => records.get(id));
    return recs.every((r): r is GameRecord => r !== undefined) ? recs : null;
  }, [board, records]);
  const places = useMemo(() => (boardRecords ? placeOrder(boardRecords) : []), [boardRecords]);
  const byId = useMemo(
    () => new Map((boardRecords ?? []).map((r) => [r.photo.id, r])),
    [boardRecords],
  );

  // Warm the cache with the next board's photos while this one is played.
  useEffect(() => {
    if (!playing) return;
    for (const id of playing.boards[playing.board + 1]?.ids ?? []) {
      const r = records.get(id);
      if (r) new Image().src = sources(r.photo).src;
    }
  }, [playing, records]);

  const matching = state.phase === "matching" && boardRecords ? state : null;
  const revealed = state.phase === "revealed" ? state : null;
  const complete = matching !== null && board!.ids.every((id) => id in matching.pairs);

  const lock = useCallback(() => {
    if (!matching || !complete || !boardRecords) return;
    const atlas = atlasPairs(boardRecords);
    const after = matchReducer(matching, { type: "lock", atlas });
    // Every board counts toward your mix-ups on Your map as it locks, whatever the game.
    if (after.phase === "revealed") keepMatchBoard(after.locked[after.locked.length - 1], pool);
    if (day) {
      // Kept as each board locks, so a reload can't take a board back. Today's game is played
      // once for the day, apart from the free game's best.
      if (after.phase === "revealed") rememberMatchDay(day, after.locked);
    } else if (!challenge && after.phase === "revealed" && after.board + 1 >= after.boards.length) {
      // A whole game counts toward the best as its last board locks, but never a challenge: its
      // boards were dealt by a friend's link, not by the game.
      setBest(rememberMatch(after.total));
    }
    dispatch({ type: "lock", atlas });
  }, [matching, complete, boardRecords, day, challenge, pool]);

  // 1 to 5 select a photo, A to E pair it with a place, G locks the board in. A layout effect,
  // so a key pressed the moment the board appears already counts.
  useLayoutEffect(() => {
    if (!matching) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return;
      const key = e.key.toLowerCase();
      const n = Number(key);
      if (Number.isInteger(n) && n >= 1 && n <= BOARD) {
        dispatch({ type: "select", photo: board!.ids[n - 1] });
        return;
      }
      const letter = PLACE_KEYS.indexOf(key as (typeof PLACE_KEYS)[number]);
      if (letter >= 0 && places[letter]) {
        dispatch({ type: "place", place: places[letter] });
        return;
      }
      if (key === "g") lock();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [matching, board, places, lock]);

  // The end opens at its top: on a phone the last board's answer card leaves the page scrolled
  // down past where the score and the share will be.
  const over = state.phase === "over";
  useEffect(() => {
    if (over) window.scrollTo?.({ top: 0 });
  }, [over]);

  const letterOf = (place: string) => LETTERS[places.indexOf(place)];
  const friendSoFar = challenge && playing ? friendTotal(challenge, playing.locked.length) : 0;

  if (dayOver && dayOver.length > 0) {
    return (
      <MatchDayResult
        day={day!}
        boards={settleMatch(dayOver, records)}
        records={records}
        now={now}
      />
    );
  }

  if (state.phase === "over") {
    const none = state.boards.length === 0;
    const newBest = !none && !challenge && state.total > bestBefore;
    const theirs = challenge ? friendScores(challenge) : null;
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-6 py-16">
        <p className="text-sm text-gold">Match up</p>
        <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none tracking-tight">
          {none
            ? "No photos to play yet"
            : `${state.total} of ${state.boards.length * BOARD} pairs`}
        </h1>
        {none ? (
          <p className="mt-4 text-lg text-chalk-dim">
            Match up needs five photos Atlas has pinned, from five different countries.
          </p>
        ) : (
          <>
            <p className="mt-4 text-lg text-chalk-dim" data-testid="match-final">
              {`Atlas paired ${state.atlasTotal} of ${state.boards.length * BOARD} from its own pins. `}
              {state.total > state.atlasTotal
                ? "You out-matched it."
                : state.total < state.atlasTotal
                  ? "Atlas out-matched you."
                  : "Level with Atlas."}
            </p>
            {challenge && (
              <p className="mt-2 text-chalk" data-testid="match-challenge-line">
                {matchChallengeLine(
                  state.scores.map((s) => s.you),
                  challenge,
                )}
              </p>
            )}
            <ol className="mt-4 space-y-1 text-chalk">
              {state.scores.map((s, i) => (
                <li key={i} className="tabular" data-testid="match-board-score">
                  {`Board ${i + 1}${state.boards[i].continent ? ` (${state.boards[i].continent})` : ""}: you ${s.you}${theirs ? `, friend ${theirs[i]}` : ""}, Atlas ${s.atlas}`}
                </li>
              ))}
            </ol>
            {!challenge && (
              <p className="mt-2 text-chalk">
                {newBest
                  ? "That's your new best!"
                  : best > 0
                    ? `Your best is ${best} of ${MATCH_MAX}.`
                    : ""}
              </p>
            )}
          </>
        )}
        <div className="mt-8 flex flex-wrap items-center gap-4">
          {!none && (
            <button
              type="button"
              onClick={() => start()}
              className="rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
            >
              {challenge ? "Play a fresh game" : "Play again"}
            </button>
          )}
          {state.locked.length === BOARDS && (
            <ChallengeButton locked={state.locked} answering={challenge} />
          )}
          <Link href="/" className="text-chalk-dim underline underline-offset-2 hover:text-chalk">
            Back to the main game
          </Link>
        </div>
      </main>
    );
  }

  const total = playing?.total ?? 0;
  return (
    <main
      className="wb-match flex min-h-dvh w-full flex-col bg-ocean-deep"
      data-phase={revealed ? "revealed" : "matching"}
    >
      <h1 className="sr-only">{`Whereabout: Match up${daily ? ", today" : ""}, ${total} pairs right`}</h1>

      <header className="wb-bar flex items-start justify-between gap-4 px-4 pb-2 pt-4 md:px-6">
        <div className="min-w-0">
          <Link
            href="/"
            className="font-sign text-3xl font-extrabold leading-none tracking-tight md:text-4xl"
          >
            Whereabout
          </Link>
          <p className="mt-1 text-sm text-chalk-dim">
            {playing ? (
              <>
                {`Match up${daily ? " today" : ""}, board ${playing.board + 1} of ${playing.boards.length}${board?.continent ? `: five places in ${board.continent}` : ""}.`}
                <span className="wb-match-how"> Pair each photo with where it was taken.</span>
              </>
            ) : (
              "Match up: pair each photo with where it was taken."
            )}
          </p>
          <Link
            href={daily ? "/match-up" : "/match-up/daily"}
            className="tap-24 text-sm text-gold underline underline-offset-2 hover:brightness-110"
          >
            {daily ? "Free games" : "Today's game"}
          </Link>
        </div>
        <div className="flex shrink-0 items-start gap-3">
          <GamesMenu screen="match-up" streakHref="/streak" />
          <ControlsHelp screen="match-up" />
          <dl className="text-right">
            <dt className="text-sm text-chalk-dim">Pairs</dt>
            <dd className="font-sign tabular text-3xl font-bold leading-none" aria-live="polite">
              {total}
            </dd>
            {challenge && (
              <>
                <div className="mt-1 flex justify-end gap-1.5 text-sm text-chalk-dim">
                  <dt>Friend</dt>
                  <dd className="tabular text-chalk" data-testid="match-friend-score">
                    {friendSoFar}
                  </dd>
                </div>
                <div className="flex justify-end gap-1.5 text-sm text-chalk-dim">
                  <dt>
                    <span className="sr-only">A friend&apos;s challenge: pairs </span>To beat
                  </dt>
                  <dd className="tabular" data-testid="match-challenge">
                    {friendTotal(challenge)}
                  </dd>
                </div>
              </>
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

      {notice && playing && playing.board === 0 && !revealed && (
        <p role="status" className="px-4 pb-2 text-sm text-chalk-dim md:px-6">
          {notice}
        </p>
      )}

      <div className="wb-match-board mx-auto grid w-full max-w-6xl flex-1 gap-3 px-3 pb-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:px-6">
        <ul className="grid grid-cols-2 content-start gap-2 sm:grid-cols-3" aria-label="Photos">
          {board?.ids.map((id, i) => {
            const r = records.get(id);
            const paired = matching?.pairs[id] ?? revealed?.pairs[id] ?? null;
            return (
              <li key={id}>
                <PhotoTile
                  n={i + 1}
                  record={r}
                  selected={matching?.selected === id}
                  pairedLetter={paired && places.length ? letterOf(paired) : null}
                  pairedPlace={paired ? (byId.get(paired)?.photo.place ?? null) : null}
                  answer={
                    revealed && r
                      ? {
                          right: revealed.pairs[id] === id,
                          atlasRight: revealed.atlas[id] === id,
                          atlasLetter: letterOf(revealed.atlas[id]),
                          place: r.photo.place,
                          letter: letterOf(id),
                          friend: challenge
                            ? friendPairLine(challenge, revealed.board, id, letterOf)
                            : null,
                        }
                      : null
                  }
                  disabled={!matching}
                  onSelect={() => dispatch({ type: "select", photo: id })}
                />
              </li>
            );
          })}
        </ul>

        <div className="wb-match-side flex min-w-0 flex-col gap-3">
          <h2 id="match-places" className="text-sm text-chalk-dim">
            {matching
              ? matching.selected
                ? `Where was photo ${board!.ids.indexOf(matching.selected) + 1} taken?`
                : "Every photo has a place. Tap a photo to change its place."
              : "The places"}
          </h2>
          <ol className="wb-match-places space-y-2">
            {places.map((place, i) => {
              const on = Object.entries(matching?.pairs ?? revealed?.pairs ?? {}).find(
                ([, p]) => p === place,
              )?.[0];
              const photoNo = on ? board!.ids.indexOf(on) + 1 : null;
              return (
                <li key={place}>
                  <button
                    type="button"
                    data-testid="match-place"
                    data-place={place}
                    onClick={() => dispatch({ type: "place", place })}
                    disabled={!matching || matching.selected === null}
                    aria-keyshortcuts={PLACE_KEYS[i]}
                    className={`flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition disabled:cursor-default ${photoNo ? "border-gold/70 bg-gold/10" : "border-graticule bg-ocean/40"} enabled:hover:border-gold`}
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-chalk/15 font-sign text-lg font-extrabold">
                      {LETTERS[i]}
                    </span>
                    <span className="min-w-0 flex-1 break-words">
                      {byId.get(place)?.photo.place}
                    </span>
                    {photoNo && (
                      <span className="shrink-0 rounded-full bg-gold px-2 py-0.5 text-sm font-semibold text-ocean-deep">
                        <span className="wb-match-word">Photo</span>
                        {` ${photoNo}`}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>

          {matching && (
            <button
              type="button"
              onClick={lock}
              disabled={!complete}
              aria-keyshortcuts="g"
              className="wb-match-lock self-start rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Lock in
            </button>
          )}

          {revealed && (
            <BoardCard
              key={revealed.board}
              right={revealed.right}
              atlasRight={revealed.atlasRight}
              friendRight={challenge ? friendScores(challenge)[revealed.board] : undefined}
              last={revealed.board + 1 >= revealed.boards.length}
              onNext={() => dispatch({ type: "next" })}
            />
          )}

          {error && (
            <p role="alert" className="text-sm text-flare">
              {error}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

function PhotoTile({
  n,
  record,
  selected,
  pairedLetter,
  pairedPlace,
  answer,
  disabled,
  onSelect,
}: {
  n: number;
  record: GameRecord | undefined;
  selected: boolean;
  pairedLetter: string | null;
  pairedPlace: string | null;
  answer: {
    right: boolean;
    atlasRight: boolean;
    atlasLetter: string;
    place: string;
    letter: string;
    /** On a friend's challenge: how they paired this photo. */
    friend: string | null;
  } | null;
  disabled: boolean;
  onSelect: () => void;
}) {
  const photo = record?.photo;
  const blur = photo ? placeholderUrl(photo.imageUrl) : null;
  const ring = answer
    ? answer.right
      ? "border-sonar"
      : "border-flare"
    : selected
      ? "border-gold"
      : "border-graticule";
  return (
    <div data-testid={`match-photo-${n}`} data-photo={photo?.id} className="wb-match-tile flex flex-col">
      <div
        className={`wb-night relative aspect-[4/3] w-full overflow-hidden rounded-xl border-2 bg-graticule/40 transition-colors ${ring}`}
        style={blur ? { backgroundImage: `url(${blur})`, backgroundSize: "cover" } : undefined}
      >
        {photo && (
          <GamePhoto photo={photo} sizes="(min-width: 768px) 20vw, 50vw" alt={`Photo ${n}`} />
        )}
        <button
          type="button"
          onClick={onSelect}
          disabled={disabled || !photo}
          aria-pressed={disabled ? undefined : selected}
          aria-keyshortcuts={String(n)}
          aria-label={`Photo ${n}`}
          aria-describedby={pairedPlace && !answer ? `match-pair-${n}` : undefined}
          className="absolute inset-0 h-full w-full disabled:cursor-default focus-visible:outline-4 focus-visible:outline-offset-[-6px] focus-visible:outline-gold"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-ocean-deep/85 px-2 font-sign text-base font-extrabold"
        >
          {n}
        </span>
        {/* Beside the button, not in it, so the button's name stays "Photo n" as its label shows. */}
        {pairedLetter && !answer && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-1.5 top-1.5 rounded-full bg-gold px-2 font-sign text-base font-extrabold text-ocean-deep"
          >
            {pairedLetter}
          </span>
        )}
        {pairedPlace && !answer && (
          <span id={`match-pair-${n}`} className="sr-only">
            {`Paired with ${pairedLetter}, ${pairedPlace}`}
          </span>
        )}
      </div>
      {answer ? (
        <p className="mt-1 text-sm leading-snug" data-testid="match-answer">
          <span className={answer.right ? "font-semibold text-sonar" : "font-semibold text-flare"}>
            {answer.right ? "Right" : `Wrong (you said ${pairedLetter})`}
          </span>
          {`: ${answer.letter}, ${answer.place}. `}
          <span className="text-chalk-dim">
            {answer.atlasRight ? "Atlas got it" : `Atlas said ${answer.atlasLetter}`}
          </span>
          {answer.friend && (
            <span
              className="text-chalk"
              data-testid="match-friend-pair"
            >{`. ${answer.friend}`}</span>
          )}
        </p>
      ) : null}
      {photo && (
        <a
          href={photo.credit.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-0.5 truncate text-[11px] leading-5 text-chalk-dim underline decoration-graticule underline-offset-2 hover:text-chalk"
        >
          Photo: {photo.credit.author}, {photo.credit.license}
        </a>
      )}
    </div>
  );
}

function BoardCard({
  right,
  atlasRight,
  friendRight,
  last,
  onNext,
}: {
  right: number;
  atlasRight: number;
  /** On a friend's challenge: their right pairs on this board. */
  friendRight?: number;
  last: boolean;
  onNext: () => void;
}) {
  const nextRef = useRef<HTMLButtonElement>(null);
  // Focus the way on, and bring the card into view: on a phone it sits below the places.
  useEffect(() => {
    const next = nextRef.current;
    next?.focus({ preventScroll: true });
    next?.closest("section")?.scrollIntoView?.({ block: "nearest" });
  }, []);
  // Enter moves on from the answer, as it does in the other games.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && isShortcut(e) && document.activeElement !== nextRef.current)
        onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNext]);
  return (
    <section
      aria-labelledby="match-verdict"
      className="rounded-2xl border border-graticule/70 bg-ocean-deep/95 p-4 shadow-2xl"
    >
      <h2
        id="match-verdict"
        className={`font-sign text-2xl font-extrabold leading-tight ${right >= atlasRight ? "text-sonar" : "text-flare"}`}
      >
        {boardVerdict(right, atlasRight)}
      </h2>
      <p className="mt-1 text-sm text-chalk-dim">
        {`Atlas paired ${atlasRight} of ${BOARD} by putting its five pins as near the five places as it could.`}
      </p>
      {friendRight !== undefined && (
        <p className="mt-1 text-sm text-chalk" data-testid="match-friend-board">
          {`Your friend paired ${friendRight} of ${BOARD} on this board.`}
        </p>
      )}
      <button
        ref={nextRef}
        type="button"
        onClick={onNext}
        className="mt-3 rounded-full bg-gold px-6 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
      >
        {last ? "See your score" : "Next board"}
      </button>
    </section>
  );
}

/**
 * Challenge a friend from a whole free game (src/lib/game/matchChallenge.ts): a link to the same
 * three boards with your pairs on each. Answering a challenge, it sends one back, with the
 * head-to-head picture beside it.
 */
function ChallengeButton({
  locked,
  answering,
}: {
  locked: readonly LockedBoard[];
  /** The friend's challenge, when this game answered it. */
  answering: MatchChallenge | null;
}) {
  const [sent, setSent] = useState("");
  const text = () => matchChallengeText(locked, window.location.href, answering ?? undefined);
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
            headToHead={matchHeadToHead(
              locked.map((b) => rightPairs(b.pairs)),
              answering,
              window.location.href,
            )}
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

/** Today's Match up once its last board is locked, on this visit or an earlier one. */
function MatchDayResult({
  day,
  boards,
  records,
  now,
}: {
  day: string;
  boards: readonly LockedBoard[];
  records: ReadonlyMap<string, GameRecord>;
  now?: () => Date;
}) {
  const { total, atlas } = matchTotals(boards);
  const of = boards.length * BOARD;
  const call =
    total > atlas
      ? "You out-matched it."
      : total < atlas
        ? "Atlas out-matched you."
        : "Level with Atlas.";
  return (
    <DailyRunResult
      game="Match up"
      day={day}
      unit="game"
      headline={`${total} of ${of} pairs`}
      summary={`Atlas paired ${atlas} of ${of} from its own pins. ${call}`}
      shareText={(href) => matchDailyShare(day, boards, href)}
      freeHref="/match-up"
      now={now}
    >
      <ol className="mt-6 space-y-3" aria-label="Your boards">
        {boards.map((b, i) => (
          <li
            key={b.ids[0]}
            className="rounded-xl border border-graticule/70 px-3 py-2 text-sm"
            data-testid="match-day-board"
          >
            <span className="block font-semibold text-chalk">
              {`Board ${i + 1}: you ${rightPairs(b.pairs)}, Atlas ${rightPairs(b.atlas)}`}
            </span>
            <ul className="mt-1 space-y-0.5 text-chalk-dim">
              {b.ids.map((id, k) => {
                const place = records.get(id)?.photo.place ?? `Photo ${k + 1}`;
                const said = records.get(b.pairs[id])?.photo.place;
                return (
                  <li key={id}>
                    {b.pairs[id] === id
                      ? `${place}: right`
                      : `${place}: you said ${said ?? "another place"}`}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </DailyRunResult>
  );
}
