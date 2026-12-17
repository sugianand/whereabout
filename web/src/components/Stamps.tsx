"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { Continent } from "@/lib/continents";
import { runToday } from "@/lib/game/dailyRuns";
import { dayTallies } from "@/lib/game/today";
import { loadPlayed } from "@/lib/playedMap";
import { loadRecord } from "@/lib/playerRecord";
import {
  STAMP_GROUPS,
  keepStamps,
  loadBullseyeSources,
  loadClueSources,
  loadFooledSources,
  loadHedgeSources,
  loadMatchSources,
  loadThinkSources,
  loadPbpSources,
  loadLuckSources,
  loadSecondSources,
  loadSameSources,
  loadFindSources,
  loadNextDoorSources,
  loadSeaSources,
  loadEquatorSources,
  loadHemiSources,
  loadEastWestSources,
  loadFourCornersSources,
  loadSpotSources,
  loadTrustSources,
  nextStamps,
  readStamps,
  toGo,
  type Stamp,
  type StampId,
} from "@/lib/stamps";
import { loadTour } from "@/lib/tour";
import { useUnits } from "@/lib/useUnits";

import GamesMenu from "./GamesMenu";
import ListSwitch from "./ListSwitch";

/** Which stamps the page lists: every one, or only those collected or still to collect. */
type StampList = "all" | "earned" | "left";

/** How many of the stamps closest to being collected are named at the top. */
const NEXT_UP = 3;

const systemNow = () => new Date();

function progressWords(stamp: Stamp): string | null {
  const p = stamp.progress;
  if (!p) return null;
  const [one, many] = p.unit;
  const n = (x: number) => x.toLocaleString("en-US");
  return `${n(Math.min(p.have, p.need))} of ${n(p.need)} ${p.need === 1 ? one : many}`;
}

function StampCard({ stamp, fresh }: { stamp: Stamp; fresh: boolean }) {
  const p = stamp.progress;
  const words = stamp.earned ? null : progressWords(stamp);
  return (
    <li
      id={`stamp-${stamp.id}`}
      data-testid={`stamp-${stamp.id}`}
      data-earned={stamp.earned}
      className={`flex min-w-0 scroll-mt-6 gap-3 rounded-2xl border p-4 target:outline-2 target:outline-offset-2 target:outline-sonar ${
        stamp.earned ? "border-gold/60 bg-gold/5" : "border-graticule"
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex size-14 shrink-0 items-center justify-center rounded-xl border-2 border-dashed text-3xl ${
          stamp.earned ? "border-gold bg-ocean-deep" : "border-chalk/20 opacity-40 grayscale"
        }`}
      >
        {stamp.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-sign text-xl font-bold">{stamp.name}</span>
          {fresh && (
            <span className="rounded-full bg-flare px-2 text-xs font-semibold text-ocean-deep">
              New
            </span>
          )}
        </span>
        <span className="block text-sm text-chalk-dim">{stamp.how}.</span>
        <span className="sr-only">{stamp.earned ? "Collected." : "Not collected yet."}</span>
        {words && p && (
          <span className="mt-2 block">
            <span
              role="progressbar"
              aria-label={`${stamp.name}: ${words}`}
              aria-valuemin={0}
              aria-valuemax={p.need}
              aria-valuenow={Math.min(p.have, p.need)}
              className="block h-1.5 overflow-hidden rounded-full bg-chalk/10"
            >
              <span
                className="block h-full rounded-full bg-sonar"
                style={{ width: `${(100 * Math.min(p.have, p.need)) / p.need}%` }}
              />
            </span>
            <span className="tabular mt-1 block text-sm" data-testid={`stamp-${stamp.id}-progress`}>
              {words}
            </span>
          </span>
        )}
        {!stamp.earned && stamp.note && (
          <span className="mt-1 block text-sm text-gold">{stamp.note}</span>
        )}
      </span>
    </li>
  );
}

/**
 * Stamps: every stamp there is, collected or not, each with how it is earned and how far along
 * it is (`lib/stamps.ts`). Read after mount, since everything it shows lives in this browser, and
 * a stamp seen earned for the first time is kept and marked new.
 */
export default function Stamps({
  countries,
  deckIds,
  album,
  tourRoute,
  now = systemNow,
}: {
  /** The countries the game deals photos from, by continent. */
  countries: Partial<Record<Continent, readonly string[]>>;
  deckIds: readonly string[];
  /** Each photo the album holds, with its continent; no album stamps without it. */
  album?: Readonly<Record<string, Continent>>;
  /** The World Tour's legs in route order; no tour stamps without it. */
  tourRoute?: readonly Continent[];
  now?: () => Date;
}) {
  const units = useUnits();
  const [view, setView] = useState<{ stamps: Stamp[]; fresh: StampId[] } | null>(null);
  const [list, setList] = useState<StampList>("all");

  useEffect(() => {
    // Storage only exists in the browser, so the stamps are read once the page is mounted.
    const at = now();
    const today = runToday(at);
    const stamps = readStamps({
      record: loadRecord(),
      played: loadPlayed(),
      tallies: dayTallies(today, deckIds, at),
      countries,
      now: at,
      units,
      clues: loadClueSources(),
      album,
      tour: tourRoute ? { route: tourRoute, record: loadTour() } : undefined,
      bullseye: loadBullseyeSources(),
      spot: loadSpotSources(),
      trust: loadTrustSources(),
      fooled: loadFooledSources(),
      hedge: loadHedgeSources(),
      match: loadMatchSources(),
      think: loadThinkSources(),
      pbp: loadPbpSources(),
      luck: loadLuckSources(),
      second: loadSecondSources(),
      same: loadSameSources(),
      find: loadFindSources(),
      nextDoor: loadNextDoorSources(),
      sea: loadSeaSources(),
      equator: loadEquatorSources(),
      hemisphere: loadHemiSources(),
      eastWest: loadEastWestSources(),
      fourCorners: loadFourCornersSources(),
    });
    const { stamps: collected, fresh } = keepStamps(stamps, today);
    // Units change only the closest pin's words, so a new stamp stays new across a switch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setView((was) => ({ stamps: collected, fresh: was ? was.fresh : fresh }));
  }, [countries, deckIds, album, tourRoute, now, units]);

  const earned = view?.stamps.filter((s) => s.earned).length ?? 0;
  const next = view ? nextStamps(view.stamps, NEXT_UP) : [];
  const total = view?.stamps.length ?? 0;
  // With none collected, or every one, there is nothing to narrow the page to.
  const narrows = earned > 0 && earned < total;
  const listed =
    view && narrows && list !== "all"
      ? view.stamps.filter((s) => s.earned === (list === "earned"))
      : view?.stamps;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="font-sign text-3xl font-extrabold tracking-tight">
          Whereabout
        </Link>
        <GamesMenu screen="stamps" streakHref="/streak" />
      </div>
      <h1 className="mt-8 font-sign text-6xl font-extrabold leading-none tracking-tight">Stamps</h1>
      <p className="mt-3 min-h-7 text-lg" role="status" data-testid="stamps-standing">
        {view ? `${earned} of ${view.stamps.length} collected.` : ""}
        {view && view.fresh.length > 0 && (
          <span className="text-flare">
            {" "}
            {view.fresh.length === 1 ? "1 new stamp" : `${view.fresh.length} new stamps`} since you
            last looked.
          </span>
        )}
      </p>
      {next.length > 0 && (
        <div className="mt-4" data-testid="stamps-next">
          <h2 id="stamps-next-heading" className="text-sm font-semibold text-gold">
            Next up
          </h2>
          <ul aria-labelledby="stamps-next-heading" className="mt-2 grid gap-2 sm:grid-cols-3">
            {next.map((s) => (
              <li key={s.id} className="min-w-0">
                {/* Down to the stamp's card, which the collected list leaves out. */}
                <a
                  href={`#stamp-${s.id}`}
                  onClick={() => {
                    if (list === "earned") setList("all");
                  }}
                  className="flex h-full min-h-11 items-center gap-3 rounded-xl border border-graticule px-3 py-2 transition hover:border-chalk/50"
                >
                  <span aria-hidden="true" className="text-2xl">
                    {s.icon}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold">{s.name}</span>{" "}
                    <span className="tabular block text-sm text-chalk-dim">
                      {toGo(s.progress!)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {narrows && (
        <ListSwitch
          label="Stamps to list"
          choices={[
            ["all", `All ${total}`],
            ["earned", `Collected: ${earned}`],
            ["left", `Still to collect: ${total - earned}`],
          ]}
          chosen={list}
          onChange={setList}
        />
      )}

      {view &&
        listed &&
        STAMP_GROUPS.map((group) => {
          const stamps = listed.filter((s) => s.group === group.id);
          if (stamps.length === 0) return null;
          return (
            <section key={group.id} aria-labelledby={`stamps-${group.id}`} className="mt-8">
              <h2 id={`stamps-${group.id}`} className="font-sign text-2xl font-bold">
                {group.title}
              </h2>
              {group.id === "atlas" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-atlas-intro">
                  One for each daily game, on a day you beat Atlas on the same photos.{" "}
                  <Link href="/today" className="underline underline-offset-2 hover:text-chalk">
                    Atlas&apos;s day on Today
                  </Link>{" "}
                  shows how today&apos;s games stand.
                </p>
              )}
              {group.id === "clues" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-clues-intro">
                  From{" "}
                  <Link
                    href="/left-right"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Left or right?
                  </Link>
                  ,{" "}
                  <Link
                    href="/which-climate"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Which climate?
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/on-the-ground"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    What&apos;s on the ground?
                  </Link>
                  , free games and today&apos;s, and your clue reading on Your map.
                </p>
              )}
              {group.id === "album" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-album-intro">
                  From the photos in{" "}
                  <Link href="/album" className="underline underline-offset-2 hover:text-chalk">
                    your album
                  </Link>
                  .{" "}
                  <Link href="/?find" className="underline underline-offset-2 hover:text-chalk">
                    Find the rest
                  </Link>{" "}
                  deals only photos you haven&apos;t found.
                </p>
              )}
              {group.id === "tour" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-tour-intro">
                  From the{" "}
                  <Link href="/tour" className="underline underline-offset-2 hover:text-chalk">
                    World Tour
                  </Link>
                  : any five-photo game on a continent counts toward its leg.
                </p>
              )}
              {group.id === "bullseye" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-bullseye-intro">
                  From{" "}
                  <Link href="/bullseye" className="underline underline-offset-2 hover:text-chalk">
                    Bullseye
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/bullseye/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s Bullseye
                  </Link>
                  . How often your rings hold is{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your calibration on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "spot" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-spot-intro">
                  From{" "}
                  <Link
                    href="/spot-the-clue"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Spot the clue
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/spot-the-clue/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s Spot the clue
                  </Link>
                  . Every square you pick is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your read of Atlas on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "trust" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-trust-intro">
                  From{" "}
                  <Link
                    href="/trust-atlas"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Trust Atlas?
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/trust-atlas/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s Trust Atlas?
                  </Link>
                  . Every call you make is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your trust on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "fooled" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-fooled-intro">
                  From{" "}
                  <Link
                    href="/fooled-atlas"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Which fooled Atlas?
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/fooled-atlas/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s run
                  </Link>
                  . Every pair you pick is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    what fools Atlas on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "hedge" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-hedge-intro">
                  From{" "}
                  <Link href="/hedge" className="underline underline-offset-2 hover:text-chalk">
                    Hedge your bets
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/hedge/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every photo you bet on is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your odds on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "think" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-think-intro">
                  From{" "}
                  <Link
                    href="/think-like-atlas"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Think like Atlas
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/think-like-atlas/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every photo you guess is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    how you read Atlas on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "second" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-second-intro">
                  From{" "}
                  <Link
                    href="/second-opinion"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Second opinion
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/second-opinion/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every photo you play is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    when to overrule on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "same" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-same-intro">
                  From{" "}
                  <Link
                    href="/same-country"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Same country?
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/same-country/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every pair you call is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    where borders blur on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "find" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-find-intro">
                  From{" "}
                  <Link
                    href="/find-country"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Find the country
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/find-country/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every round you tap is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    who you mistake for whom on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "next-door" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-next-door-intro">
                  From{" "}
                  <Link href="/next-door" className="underline underline-offset-2 hover:text-chalk">
                    Next door
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/next-door/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every round you tap is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your sense of distance on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "sea" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-sea-intro">
                  From{" "}
                  <Link
                    href="/to-the-sea"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    How far to the sea?
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/to-the-sea/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every photo you call is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your sense of the sea on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "equator" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-equator-intro">
                  From{" "}
                  <Link href="/equator" className="underline underline-offset-2 hover:text-chalk">
                    How far from the equator?
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/equator/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every photo you call is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your sense of latitude on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "hemisphere" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-hemisphere-intro">
                  From{" "}
                  <Link
                    href="/north-or-south"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    North or south?
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/north-or-south/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s run
                  </Link>
                  . Every photo you call is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your sense of the hemispheres on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "eastWest" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-east-west-intro">
                  From{" "}
                  <Link
                    href="/east-or-west"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    East or west?
                  </Link>
                  . Every photo you call is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your sense of the meridian on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "fourCorners" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-four-corners-intro">
                  From{" "}
                  <Link
                    href="/four-corners"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Four corners
                  </Link>
                  . Every photo you call is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    your sense of the quarters on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "compass" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-compass-intro">
                  From North or south?, East or west? and Four corners together.{" "}
                  <Link
                    href="/map#compass-sense-heading"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Your map sets the three side by side
                  </Link>
                  .
                </p>
              )}
              {group.id === "luck" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-luck-intro">
                  From{" "}
                  <Link
                    href="/push-your-luck"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Push your luck
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/push-your-luck/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every photo you play is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    when to stop on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "pbp" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-pbp-intro">
                  From{" "}
                  <Link
                    href="/photo-by-photo"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    Photo by photo
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/photo-by-photo/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every country you name is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    how early you call it on Your map
                  </Link>
                  .
                </p>
              )}
              {group.id === "match" && (
                <p className="mt-1 text-sm text-chalk-dim" data-testid="stamps-match-intro">
                  From{" "}
                  <Link href="/match-up" className="underline underline-offset-2 hover:text-chalk">
                    Match up
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/match-up/daily"
                    className="underline underline-offset-2 hover:text-chalk"
                  >
                    today&apos;s game
                  </Link>
                  . Every board you lock is counted in{" "}
                  <Link href="/map" className="underline underline-offset-2 hover:text-chalk">
                    the places you mix up on Your map
                  </Link>
                  .
                </p>
              )}
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {stamps.map((s) => (
                  <StampCard key={s.id} stamp={s} fresh={view.fresh.includes(s.id)} />
                ))}
              </ul>
            </section>
          );
        })}

      <p className="mt-10 text-sm text-chalk-dim">
        Stamps come from what you&apos;ve played in this browser: your record, your map and album,
        the clue games, the World Tour, Bullseye, Spot the clue, Trust Atlas?, Which fooled Atlas?,
        Hedge your bets, Match up, Think like Atlas and the days kept on{" "}
        <Link href="/today" className="underline underline-offset-2 hover:text-chalk">
          Today
        </Link>
        . Once collected, a stamp stays. Nothing leaves this browser.
      </p>
    </main>
  );
}
