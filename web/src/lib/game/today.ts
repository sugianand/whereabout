/**
 * Today: every daily game on one page. Each game already keeps its own day in this browser, so
 * this reads those records back and adds none of its own: the Daily Five's first score and the
 * game in progress (./dailyArchive.ts, ./saved.ts), the streak games' runs (./dailyRuns.ts)
 * and the photos and rows of How far apart?, Hot and cold, Line them up, Close-up, Which climate?,
 * What's on the ground?, Bullseye, Spot the clue and Trust Atlas? (./farDaily.ts, ./hotDaily.ts,
 * ./lineDaily.ts, ./closeDaily.ts, ./climateDaily.ts, ./groundDaily.ts, ./bullseyeDaily.ts,
 * ./spotDaily.ts, ./trustDaily.ts), the bets of Hedge your bets (./hedgeDaily.ts) and the boards
 * of Match up (./matchDaily.ts), the pins of Think like Atlas (./thinkDaily.ts) and the names of
 * Photo by photo (./pbpDaily.ts), the runs of Push your luck (./luckDaily.ts), the pins of
 * Second opinion (./secondDaily.ts), the calls of Same country? (./sameDaily.ts), the taps of
 * Find the country (./findDaily.ts), the taps of Next door (./nextDoorDaily.ts) and the calls of
 * How far to the sea? (./seaDaily.ts). Which
 * fooled Atlas?, North or south?, East or west? and Four corners are streak games too
 * (./fooledDaily.ts, ./hemiDaily.ts, ./ewDaily.ts, ./fcDaily.ts). What a game can't read back counts as
 * not started.
 *
 * Like every share in the game, the combined line is scores and counts only, so it spoils no
 * photo. Only finished games go in it: a run still going has no result yet.
 *
 * The full day (`dayTallies` on) is read the same way, so a day counts as soon as its last game
 * is finished, and the days already played count from the start. Every game keeps at least
 * `ARCHIVE_DAYS` days, which is as far back as a streak can be seen: past that it reads "30+"
 * rather than guess. A Daily Five played later from its archive fills in its own day, as its
 * score keeps no date of its own.
 */

import { MAX_POINTS, formatPoints } from "@/lib/geo";

import {
  BULLSEYE_PHOTOS,
  PHOTO_POINTS as BULLSEYE_POINTS,
  atlasBullseyeTotal,
  bullseyeTotal,
} from "./bullseye";
import { loadBullseyeDay } from "./bullseyeDaily";
import { loadClimateDay } from "./climateDaily";
import { SPOT_MAX, SPOT_PHOTOS, spotTotals } from "./spotClue";
import { loadSpotDay } from "./spotDaily";
import { TRUST_PHOTOS, trustTotals } from "./trustAtlas";
import { loadTrustDay } from "./trustDaily";
import { loadClueDay } from "./clueDaily";
import { loadCloseDay } from "./closeDaily";
import { CLOSE_PHOTOS, CLOSE_POINTS, closeTotals } from "./closeUp";
import { ARCHIVE_DAYS, archiveDays, loadDailyScores } from "./dailyArchive";
import { dailyRunUrl, type DailyRun } from "./dailyRuns";
import { loadFarDay } from "./farDaily";
import { loadFooledDay } from "./fooledDaily";
import { loadGroundDay } from "./groundDaily";
import { HEDGE_MAX, HEDGE_PHOTOS, hedgeTotals } from "./hedge";
import { loadHedgeDay } from "./hedgeDaily";
import { BOARD, BOARDS } from "./matchUp";
import { loadMatchDay, matchTotals } from "./matchDaily";
import { THINK_PHOTOS, THINK_PHOTO_POINTS, thinkTotals } from "./thinkAtlas";
import { loadThinkDay } from "./thinkDaily";
import { PBP_COUNTRIES, PBP_PHOTOS, pbpTotals } from "./photoByPhoto";
import { loadPbpDay } from "./pbpDaily";
import { LUCK_PHOTOS, LUCK_PHOTO_MAX, luckTotals } from "./pushLuck";
import { loadLuckDay } from "./luckDaily";
import { SECOND_PHOTOS, SECOND_PHOTO_POINTS, secondTotals } from "./secondOpinion";
import { loadSecondDay } from "./secondDaily";
import { SAME_PAIRS, atlasSameScore, sameScore } from "./sameCountry";
import { loadSameDay, sameDayResults } from "./sameDaily";
import { FIND_ROUNDS, atlasFindScore, findScore } from "./findCountry";
import { findDayResults, loadFindDay } from "./findDaily";
import { NEXT_DOOR_ROUNDS, atlasNextDoorScore, nextDoorScore } from "./nextDoor";
import { loadNextDoorDay, nextDoorDayResults } from "./nextDoorDaily";
import { SEA_PHOTOS, seaTotals } from "./toTheSea";
import { loadSeaDay, seaDayResults } from "./seaDaily";
import { EQUATOR_PHOTOS, equatorTotals } from "./equator";
import { equatorDayResults, loadEquatorDay } from "./equatorDaily";
import { hemiDayRun, loadHemiDay } from "./hemiDaily";
import { ewDayRun, loadEwDay } from "./ewDaily";
import { fcDayRun, loadFcDay } from "./fcDaily";
import { HOT_PHOTOS, PHOTO_POINTS, atlasTotal as hotAtlasTotal, hotTotal } from "./hotCold";
import { loadHotDay } from "./hotDaily";
import { PAIRS, PAIR_POINTS, atlasTotal, totalPoints } from "./howFar";
import { loadLineDay } from "./lineDaily";
import { ROW, ROWS, atlasLinePoints, linePoints } from "./lineUp";
import { loadNameDay } from "./nameDaily";
import { loadNorthDay } from "./northDaily";
import { loadOddDay } from "./oddDaily";
import { GROUND_PHOTOS, groundTotals } from "./onTheGround";
import { loadSaved } from "./saved";
import { loadSideDay } from "./sideDaily";
import { ROUNDS_PER_GAME } from "./state";
import { loadWayDay } from "./wayDaily";
import { CLIMATE_PHOTOS, climateTotals } from "./whichClimate";

export type TodayGameId =
  | "daily-five"
  | "further-north"
  | "odd-one-out"
  | "which-way"
  | "how-far"
  | "name-country"
  | "hot-cold"
  | "line-up"
  | "close-up"
  | "left-right"
  | "which-climate"
  | "clue-mix"
  | "on-the-ground"
  | "bullseye"
  | "spot-the-clue"
  | "trust-atlas"
  | "fooled-atlas"
  | "hedge"
  | "match-up"
  | "think-like-atlas"
  | "photo-by-photo"
  | "push-your-luck"
  | "second-opinion"
  | "same-country"
  | "find-country"
  | "next-door"
  | "to-the-sea"
  | "equator"
  | "north-or-south"
  | "east-or-west"
  | "four-corners";

/** One daily game: where it lives, whatever the browser holds. */
export interface TodayGameInfo {
  id: TodayGameId;
  name: string;
  /** Today's game, which says for itself when it is already played. */
  href: string;
  /** Marks the game's line in the share. */
  icon: string;
  blurb: string;
  /**
   * The first day it was dealt, for a game added to Today later: earlier days never had it, so a
   * full day from before it still counts as full and a run of them isn't broken by its arrival.
   */
  since?: string;
}

export const TODAY_GAMES: readonly TodayGameInfo[] = [
  {
    id: "daily-five",
    name: "Daily Five",
    href: "/?daily",
    icon: "🌍",
    blurb: "The same five photos for everyone: pin each one on the globe.",
  },
  {
    id: "further-north",
    name: "Further North",
    href: "/further-north/daily",
    icon: "⬆️",
    blurb: "Pick the photo taken further north, until your first miss.",
  },
  {
    id: "odd-one-out",
    name: "Odd one out",
    href: "/odd-one-out/daily",
    icon: "🧩",
    blurb: "Four photos, one from another continent, until your first miss.",
  },
  {
    id: "which-way",
    name: "Which way?",
    href: "/which-way/daily",
    icon: "🧭",
    blurb: "Pick the compass point to the next photo and travel on.",
  },
  {
    id: "how-far",
    name: "How far apart?",
    href: "/how-far/daily",
    icon: "📏",
    blurb: "Five pairs of photos, one slider: how far apart were they taken?",
  },
  {
    id: "name-country",
    name: "Name the country",
    href: "/name-country/daily",
    icon: "🗺️",
    blurb: "One photo, four names from its continent, until your first miss.",
  },
  {
    id: "hot-cold",
    name: "Hot and cold",
    href: "/hot-cold/daily",
    icon: "🔥",
    blurb: "Three pins to find each of five countries, an arrow after every miss.",
  },
  {
    id: "line-up",
    name: "Line them up",
    href: "/line-up/daily",
    icon: "↔️",
    blurb: "Five rows of four photos to put in order from west to east.",
    since: "2026-11-06",
  },
  {
    id: "close-up",
    name: "Close-up",
    href: "/close-up/daily",
    icon: "🔍",
    blurb: "Five tight crops and four names each: every wrong name zooms out.",
    since: "2026-11-07",
  },
  {
    id: "left-right",
    name: "Left or right?",
    href: "/left-right/daily",
    icon: "🛣️",
    blurb: "Which side of the road do they drive on? Call it until your first miss.",
    since: "2026-11-13",
  },
  {
    id: "which-climate",
    name: "Which climate?",
    href: "/which-climate/daily",
    icon: "🌦️",
    blurb: "Five photos: tropical, arid, temperate, continental or polar?",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-11-14",
  },
  {
    id: "clue-mix",
    name: "Clue mix",
    href: "/clue-mix/daily",
    icon: "🔀",
    blurb:
      "The road, the climate, the continent, then the ground: a new clue each photo, until your first miss.",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-11-15",
  },
  {
    id: "on-the-ground",
    name: "What's on the ground?",
    href: "/on-the-ground/daily",
    icon: "🌱",
    blurb: "Five photos: built-up, trees, grassland, water or bare ground?",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-11-19",
  },
  {
    id: "bullseye",
    name: "Bullseye",
    href: "/bullseye/daily",
    icon: "🎯",
    blurb: "Five photos: pin each and bet a ring around it, the tighter the more it pays.",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-11-21",
  },
  {
    id: "spot-the-clue",
    name: "Spot the clue",
    href: "/spot-the-clue/daily",
    icon: "🔍",
    blurb: "Five photos: tap the part of each you think told Atlas most.",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-11-23",
  },
  {
    id: "trust-atlas",
    name: "Trust Atlas?",
    href: "/trust-atlas/daily",
    icon: "🤔",
    blurb: "Ten photos: Atlas names a country and how sure it is. Trust it or doubt it.",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-11-25",
  },
  {
    id: "fooled-atlas",
    name: "Which fooled Atlas?",
    href: "/fooled-atlas/daily",
    icon: "🤖",
    blurb: "Two photos: pick the one Atlas placed further from home, until your first miss.",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-11-26",
  },
  {
    id: "hedge",
    name: "Hedge your bets",
    href: "/hedge/daily",
    icon: "🎲",
    blurb: "Five photos, four countries each: spread ten chips the way you rate the odds.",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-11-28",
  },
  {
    id: "match-up",
    name: "Match up",
    href: "/match-up/daily",
    icon: "🧩",
    blurb: "Three boards of five photos from one continent: pair each with where it was taken.",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-11-30",
  },
  {
    id: "think-like-atlas",
    name: "Think like Atlas",
    href: "/think-like-atlas/daily",
    icon: "🧠",
    blurb: "Five photos Atlas got wrong: pin where it guessed, not where they were taken.",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-12-01",
  },
  {
    id: "photo-by-photo",
    name: "Photo by photo",
    href: "/photo-by-photo/daily",
    icon: "📷",
    blurb: "Five countries, a photo at a time: name each from as few as you dare.",
    // From the next UTC day, so a day already played in full isn't left one game short.
    since: "2026-12-02",
  },
  {
    id: "push-your-luck",
    name: "Push your luck",
    href: "/push-your-luck/daily",
    icon: "🎰",
    blurb: "Continent, country, pin: bank the pot or go on, before a wrong answer loses it.",
    // A day after Photo by photo joins, so each joins a day of full games on its own.
    since: "2026-12-03",
  },
  {
    id: "second-opinion",
    name: "Second opinion",
    href: "/second-opinion/daily",
    icon: "🤝",
    blurb: "Atlas pins first: keep its pin, or move yours to where the photo really is.",
    // A day after Push your luck joins, so each joins a day of full games on its own.
    since: "2026-12-04",
  },
  {
    id: "same-country",
    name: "Same country?",
    href: "/same-country/daily",
    icon: "🛂",
    blurb: "Two photos at a time: one country, or two neighbours? Eight pairs against Atlas.",
    // A day after Second opinion joins, so each joins a day of full games on its own.
    since: "2026-12-05",
  },
  {
    id: "find-country",
    name: "Find the country",
    href: "/find-country/daily",
    icon: "🔎",
    blurb: "One country named, four photos from its continent: tap the one taken there.",
    // A day after Same country? joins, so each joins a day of full games on its own.
    since: "2026-12-06",
  },
  {
    id: "next-door",
    name: "Next door",
    href: "/next-door/daily",
    icon: "🏘️",
    blurb: "One photo and three more: tap the one taken nearest to it.",
    // The day after it ships, so no day already played gains a game to finish.
    since: "2026-12-08",
  },
  {
    id: "to-the-sea",
    name: "How far to the sea?",
    href: "/to-the-sea/daily",
    icon: "🌊",
    blurb: "One photo and four bands: how far is it from the sea?",
    // The UTC day after it ships, so no day already played gains a game to finish.
    since: "2026-12-10",
  },
  {
    id: "equator",
    name: "How far from the equator?",
    href: "/equator/daily",
    icon: "☀️",
    blurb: "One photo and four bands of latitude: how far from the equator was it taken?",
    // The UTC day after it ships, so no day already played gains a game to finish.
    since: "2026-12-11",
  },
  {
    id: "north-or-south",
    name: "North or south?",
    href: "/north-or-south/daily",
    icon: "🌐",
    blurb: "Call each photo's side of the equator until your first miss.",
    // The UTC day after it ships, so no day already played gains a game to finish.
    since: "2026-12-12",
  },
  {
    id: "east-or-west",
    name: "East or west?",
    href: "/east-or-west/daily",
    icon: "🧭",
    blurb: "Call each photo's side of Greenwich until your first miss.",
    // The UTC day after it ships, so no day already played gains a game to finish.
    since: "2026-12-13",
  },
  {
    id: "four-corners",
    name: "Four corners",
    href: "/four-corners/daily",
    icon: "➕",
    blurb: "Call each photo's quarter of the globe until your first miss.",
    // The UTC day after it ships, so no day already played gains a game to finish.
    since: "2026-12-14",
  },
];

export type TodayStatus = "new" | "going" | "done";

/** How one daily game stands in this browser today. */
export interface TodayGame extends TodayGameInfo {
  status: TodayStatus;
  /** Where it stands in words, for the card; a finished game's is also its line in the share. */
  line: string;
  /** Atlas's result on the same photos, when the game keeps one. */
  atlas: string | null;
  /**
   * You and Atlas side by side on a finished game, only when Atlas played every photo or row you
   * did: on fewer, its tally isn't a score to set against yours (see `atlasDay`).
   */
  versus: Versus | null;
  /** A streak game's run so far, once it has started. */
  streak?: number;
}

/** Who came out ahead on one game, or on the whole day. */
export type AtlasCall = "you" | "atlas" | "level";

/** One finished game's tally for you and for Atlas, in the game's own unit. */
export interface Versus {
  you: number;
  atlas: number;
  /** "right", "points" or "in place". */
  unit: string;
  call: AtlasCall;
}

function versus(you: number, atlas: number, unit: string): Versus {
  return { you, atlas, unit, call: you > atlas ? "you" : you < atlas ? "atlas" : "level" };
}

const NOT_STARTED = "Not started";

function streakGame(
  run: DailyRun | null,
  noun: string,
  nouns: string = `${noun}s`,
): Pick<TodayGame, "status" | "line" | "atlas" | "versus" | "streak"> {
  // A run writes itself after its first answer, so a run with nothing to show isn't started.
  if (!run || (run.ended === null && run.streak === 0)) {
    return { status: "new", line: NOT_STARTED, atlas: null, versus: null };
  }
  const inARow = `${run.streak} ${run.streak === 1 ? noun : nouns} in a row`;
  const atlas = run.atlasPlayed > 0 ? `${run.atlasRight} of ${run.atlasPlayed}` : null;
  if (run.ended === null) {
    return { status: "going", line: `${inARow} so far`, atlas, versus: null, streak: run.streak };
  }
  // The photos you were shown: every one you got right, and the one you missed.
  const played = run.streak + (run.ended === "miss" ? 1 : 0);
  return {
    status: "done",
    line: run.ended === "cleared" ? `${inARow}, every photo` : inARow,
    atlas,
    versus: run.atlasPlayed === played ? versus(run.streak, run.atlasRight, "right") : null,
    streak: run.streak,
  };
}

function dailyFive(day: string, deckIds: readonly string[], now: Date) {
  const score = loadDailyScores(day)[day];
  if (score !== undefined) {
    const of = formatPoints(MAX_POINTS * ROUNDS_PER_GAME);
    return {
      status: "done" as const,
      line: `${formatPoints(score)} of ${of}`,
      atlas: null,
      versus: null,
    };
  }
  const saved = loadSaved(deckIds, now.getTime());
  if (saved?.mode.kind === "daily" && !saved.mode.archive && saved.mode.day === day) {
    const photo = Math.min(saved.results.length + 1, ROUNDS_PER_GAME);
    return {
      status: "going" as const,
      line: `Photo ${photo} of ${ROUNDS_PER_GAME}`,
      atlas: null,
      versus: null,
    };
  }
  return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
}

function howFar(day: string) {
  const results = loadFarDay(day)?.results ?? [];
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const points = formatPoints(totalPoints(results));
  const atlas = atlasTotal(results);
  const rival = atlas.played > 0 ? `${formatPoints(atlas.points)} points` : null;
  if (results.length < PAIRS) {
    const line = `${results.length} of ${PAIRS} pairs, ${points} points`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${points} of ${formatPoints(PAIRS * PAIR_POINTS)}`;
  const called =
    atlas.played === PAIRS ? versus(totalPoints(results), atlas.points, "points") : null;
  return { status: "done" as const, line, atlas: rival, versus: called };
}

function hotCold(day: string) {
  const kept = loadHotDay(day);
  if (!kept || (kept.results.length === 0 && kept.pins.length === 0)) {
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  }
  const { results } = kept;
  const points = formatPoints(hotTotal(results));
  const atlas = hotAtlasTotal(results);
  const rival = atlas.played > 0 ? `${formatPoints(atlas.total)} points` : null;
  if (results.length < HOT_PHOTOS) {
    const line = `${results.length} of ${HOT_PHOTOS} photos, ${points} points`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${points} of ${formatPoints(HOT_PHOTOS * PHOTO_POINTS)}`;
  const called =
    atlas.played === HOT_PHOTOS ? versus(hotTotal(results), atlas.total, "points") : null;
  return { status: "done" as const, line, atlas: rival, versus: called };
}

function lineUp(day: string) {
  const results = loadLineDay(day)?.results ?? [];
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const points = linePoints(results);
  const { points: atlasPoints, rows } = atlasLinePoints(results);
  const atlas = rows > 0 ? `${atlasPoints} of ${rows * ROW}` : null;
  if (results.length < ROWS) {
    const line = `${results.length} of ${ROWS} rows, ${points} in place`;
    return { status: "going" as const, line, atlas, versus: null };
  }
  const called = rows === ROWS ? versus(points, atlasPoints, "in place") : null;
  return {
    status: "done" as const,
    line: `${points} of ${ROWS * ROW} in place`,
    atlas,
    versus: called,
  };
}

function closeUp(day: string) {
  const kept = loadCloseDay(day);
  if (!kept || (kept.results.length === 0 && kept.wrong.length === 0)) {
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  }
  const { results } = kept;
  const { you, atlas, atlasPlayed } = closeTotals(results);
  const rival = atlasPlayed > 0 ? `${atlas} of ${atlasPlayed * CLOSE_POINTS[0]}` : null;
  if (results.length < CLOSE_PHOTOS) {
    const line = `${results.length} of ${CLOSE_PHOTOS} photos, ${you} points`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${you} of ${CLOSE_PHOTOS * CLOSE_POINTS[0]} points`;
  const called = atlasPlayed === CLOSE_PHOTOS ? versus(you, atlas, "points") : null;
  return { status: "done" as const, line, atlas: rival, versus: called };
}

/** A game of a set number of photos, each called right or wrong, with Atlas's read on some. */
function photoCalls(
  results: readonly { correct: boolean }[],
  photos: number,
  { right, atlasRight, atlasRead }: { right: number; atlasRight: number; atlasRead: number },
) {
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const atlas = atlasRead > 0 ? `${atlasRight} of ${atlasRead}` : null;
  if (results.length < photos) {
    const line = `${results.length} of ${photos} photos, ${right} right`;
    return { status: "going" as const, line, atlas, versus: null };
  }
  // Atlas's tally is only a score against yours when it read every photo.
  const called = atlasRead === photos ? versus(right, atlasRight, "right") : null;
  return { status: "done" as const, line: `${right} of ${photos} right`, atlas, versus: called };
}

function whichClimate(day: string) {
  const results = loadClimateDay(day)?.results ?? [];
  return photoCalls(results, CLIMATE_PHOTOS, climateTotals(results));
}

function onTheGround(day: string) {
  const results = loadGroundDay(day)?.results ?? [];
  return photoCalls(results, GROUND_PHOTOS, groundTotals(results));
}

function bullseye(day: string) {
  const results = loadBullseyeDay(day)?.results ?? [];
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const you = bullseyeTotal(results);
  const atlas = atlasBullseyeTotal(results);
  const rival = atlas.played > 0 ? `${formatPoints(atlas.total)} points` : null;
  if (results.length < BULLSEYE_PHOTOS) {
    const line = `${results.length} of ${BULLSEYE_PHOTOS} photos, ${formatPoints(you)} points`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${formatPoints(you)} of ${formatPoints(BULLSEYE_PHOTOS * BULLSEYE_POINTS)}`;
  // Atlas's points are only a score against yours when it bet on every photo.
  const called = atlas.played === BULLSEYE_PHOTOS ? versus(you, atlas.total, "points") : null;
  return { status: "done" as const, line, atlas: rival, versus: called };
}

function spotTheClue(day: string) {
  const results = loadSpotDay(day)?.results ?? [];
  // Atlas is the answer here, not a rival, so there is no score of its own to set against yours.
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const points = formatPoints(spotTotals(results).points);
  if (results.length < SPOT_PHOTOS) {
    const line = `${results.length} of ${SPOT_PHOTOS} photos, ${points} points`;
    return { status: "going" as const, line, atlas: null, versus: null };
  }
  const line = `${points} of ${formatPoints(SPOT_PHOTOS * SPOT_MAX)}`;
  return { status: "done" as const, line, atlas: null, versus: null };
}

function hedge(day: string) {
  const results = loadHedgeDay(day)?.results ?? [];
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const { total, atlas } = hedgeTotals(results);
  // Atlas bets every photo with its own probabilities, so it always has points beside yours.
  const rival = `${formatPoints(atlas)} points`;
  if (results.length < HEDGE_PHOTOS) {
    const line = `${results.length} of ${HEDGE_PHOTOS} photos, ${formatPoints(total)} points`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${formatPoints(total)} of ${formatPoints(HEDGE_PHOTOS * HEDGE_MAX)}`;
  return { status: "done" as const, line, atlas: rival, versus: versus(total, atlas, "points") };
}

function matchUp(day: string) {
  const boards = loadMatchDay(day)?.boards ?? [];
  if (boards.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const { total, atlas } = matchTotals(boards);
  // Atlas pairs every board it is dealt, so it always has pairs beside yours.
  const rival = `${atlas} ${atlas === 1 ? "pair" : "pairs"}`;
  if (boards.length < BOARDS) {
    const line = `${boards.length} of ${BOARDS} boards, ${total} ${total === 1 ? "pair" : "pairs"}`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${total} of ${BOARDS * BOARD} pairs`;
  return { status: "done" as const, line, atlas: rival, versus: versus(total, atlas, "pairs") };
}

function trustAtlas(day: string) {
  const results = loadTrustDay(day)?.results ?? [];
  const { correct, atlasCorrect } = trustTotals(results);
  // Atlas's own sureness makes a call on every photo, so it always has a tally to set beside yours.
  return photoCalls(results, TRUST_PHOTOS, {
    right: correct,
    atlasRight: atlasCorrect,
    atlasRead: results.length,
  });
}

/** Every daily game dealt on `day`, with its standing in this browser. */
export function todayGames(
  day: string,
  deckIds: readonly string[],
  now: Date = new Date(),
): TodayGame[] {
  const dealt = TODAY_GAMES.filter((info) => !info.since || day >= info.since);
  return dealt.map((info) => {
    switch (info.id) {
      case "daily-five":
        return { ...info, ...dailyFive(day, deckIds, now) };
      case "further-north":
        return { ...info, ...streakGame(loadNorthDay(day), "pair") };
      case "odd-one-out":
        return { ...info, ...streakGame(loadOddDay(day), "quad") };
      case "which-way":
        return { ...info, ...streakGame(loadWayDay(day), "stop") };
      case "how-far":
        return { ...info, ...howFar(day) };
      case "name-country":
        return { ...info, ...streakGame(loadNameDay(day), "country", "countries") };
      case "hot-cold":
        return { ...info, ...hotCold(day) };
      case "line-up":
        return { ...info, ...lineUp(day) };
      case "close-up":
        return { ...info, ...closeUp(day) };
      case "left-right":
        return { ...info, ...streakGame(loadSideDay(day), "photo") };
      case "which-climate":
        return { ...info, ...whichClimate(day) };
      case "clue-mix":
        return { ...info, ...streakGame(loadClueDay(day), "clue") };
      case "on-the-ground":
        return { ...info, ...onTheGround(day) };
      case "bullseye":
        return { ...info, ...bullseye(day) };
      case "spot-the-clue":
        return { ...info, ...spotTheClue(day) };
      case "trust-atlas":
        return { ...info, ...trustAtlas(day) };
      case "fooled-atlas":
        return { ...info, ...streakGame(loadFooledDay(day), "pair") };
      case "hedge":
        return { ...info, ...hedge(day) };
      case "match-up":
        return { ...info, ...matchUp(day) };
      case "think-like-atlas":
        return { ...info, ...thinkLikeAtlas(day) };
      case "photo-by-photo":
        return { ...info, ...photoByPhoto(day) };
      case "push-your-luck":
        return { ...info, ...pushYourLuck(day) };
      case "second-opinion":
        return { ...info, ...secondOpinion(day) };
      case "same-country":
        return { ...info, ...sameCountry(day) };
      case "find-country":
        return { ...info, ...findCountry(day) };
      case "next-door":
        return { ...info, ...nextDoor(day) };
      case "to-the-sea":
        return { ...info, ...toTheSea(day) };
      case "equator":
        return { ...info, ...equator(day) };
      case "north-or-south": {
        const kept = loadHemiDay(day);
        return { ...info, ...streakGame(kept && hemiDayRun(kept), "photo") };
      }
      case "east-or-west": {
        const kept = loadEwDay(day);
        return { ...info, ...streakGame(kept && ewDayRun(kept), "photo") };
      }
      case "four-corners": {
        const kept = loadFcDay(day);
        return { ...info, ...streakGame(kept && fcDayRun(kept), "photo") };
      }
    }
  });
}

/**
 * Today's Think like Atlas. Its rival is the right answer: a pin on the real place scores Atlas's
 * own miss on the main game's curve, which is Atlas's own score on the same photos.
 */
function thinkLikeAtlas(day: string) {
  const results = loadThinkDay(day)?.results ?? [];
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const { total, answer } = thinkTotals(results);
  const rival = `${formatPoints(answer)} points`;
  if (results.length < THINK_PHOTOS) {
    const line = `${results.length} of ${THINK_PHOTOS} photos, ${formatPoints(total)} points`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${formatPoints(total)} of ${formatPoints(THINK_PHOTOS * THINK_PHOTO_POINTS)}`;
  return { status: "done" as const, line, atlas: rival, versus: versus(total, answer, "points") };
}

/** Today's Photo by photo, against Atlas's points from its pooled reads of the same photos. */
function photoByPhoto(day: string) {
  const results = loadPbpDay(day)?.results ?? [];
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const { you, atlas } = pbpTotals(results);
  const rival = `${atlas} points`;
  if (results.length < PBP_COUNTRIES) {
    const line = `${results.length} of ${PBP_COUNTRIES} countries, ${you} points`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${you} of ${PBP_COUNTRIES * PBP_PHOTOS}`;
  return { status: "done" as const, line, atlas: rival, versus: versus(you, atlas, "points") };
}

/** Today's Push your luck, against Atlas's points from its own runs on the same photos. */
function pushYourLuck(day: string) {
  const results = loadLuckDay(day)?.results ?? [];
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const { you, atlas } = luckTotals(results);
  const rival = `${formatPoints(atlas)} points`;
  if (results.length < LUCK_PHOTOS) {
    const line = `${results.length} of ${LUCK_PHOTOS} photos, ${formatPoints(you)} points`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${formatPoints(you)} of ${formatPoints(LUCK_PHOTOS * LUCK_PHOTO_MAX)}`;
  return { status: "done" as const, line, atlas: rival, versus: versus(you, atlas, "points") };
}

/** Today's Second opinion, against the points Atlas's own pins scored on the same photos. */
function secondOpinion(day: string) {
  const results = loadSecondDay(day)?.results ?? [];
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const { you, atlas } = secondTotals(results);
  const rival = `${formatPoints(atlas)} points`;
  if (results.length < SECOND_PHOTOS) {
    const line = `${results.length} of ${SECOND_PHOTOS} photos, ${formatPoints(you)} points`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${formatPoints(you)} of ${formatPoints(SECOND_PHOTOS * SECOND_PHOTO_POINTS)}`;
  return { status: "done" as const, line, atlas: rival, versus: versus(you, atlas, "points") };
}

/**
 * Today's Same country?, against Atlas's calls from its own country picks: set side by side only
 * when Atlas named a country for every photo of the day.
 */
function sameCountry(day: string) {
  const results = sameDayResults(loadSameDay(day)?.calls ?? []);
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const right = sameScore(results);
  const atlas = atlasSameScore(results);
  const rival = atlas.played > 0 ? `${atlas.right} of ${atlas.played}` : null;
  if (results.length < SAME_PAIRS) {
    const line = `${results.length} of ${SAME_PAIRS} pairs, ${right} right`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${right} of ${SAME_PAIRS} right`;
  const called = atlas.played === SAME_PAIRS ? versus(right, atlas.right, "right") : null;
  return { status: "done" as const, line, atlas: rival, versus: called };
}

/**
 * Today's Find the country, against Atlas's taps from its own country weights: set side by side
 * only when Atlas played every round of the day.
 */
function findCountry(day: string) {
  const results = findDayResults(loadFindDay(day)?.taps ?? []);
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const right = findScore(results);
  const atlas = atlasFindScore(results);
  const rival = atlas.played > 0 ? `${atlas.right} of ${atlas.played}` : null;
  if (results.length < FIND_ROUNDS) {
    const line = `${results.length} of ${FIND_ROUNDS} rounds, ${right} found`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${right} of ${FIND_ROUNDS} found`;
  const called = atlas.played === FIND_ROUNDS ? versus(right, atlas.right, "found") : null;
  return { status: "done" as const, line, atlas: rival, versus: called };
}

/**
 * Today's Next door, against Atlas's taps from its own pins: set side by side only when Atlas
 * played every round of the day.
 */
function nextDoor(day: string) {
  const results = nextDoorDayResults(loadNextDoorDay(day)?.taps ?? []);
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const right = nextDoorScore(results);
  const atlas = atlasNextDoorScore(results);
  const rival = atlas.played > 0 ? `${atlas.right} of ${atlas.played}` : null;
  if (results.length < NEXT_DOOR_ROUNDS) {
    const line = `${results.length} of ${NEXT_DOOR_ROUNDS} rounds, ${right} right`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${right} of ${NEXT_DOOR_ROUNDS} right`;
  const called = atlas.played === NEXT_DOOR_ROUNDS ? versus(right, atlas.right, "right") : null;
  return { status: "done" as const, line, atlas: rival, versus: called };
}

/**
 * Today's How far to the sea?, against the bands of Atlas's own pins: set side by side only when
 * Atlas pinned every photo of the day.
 */
function toTheSea(day: string) {
  const results = seaDayResults(loadSeaDay(day)?.calls ?? []);
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const { right, atlasRight, atlasPlayed } = seaTotals(results);
  const rival = atlasPlayed > 0 ? `${atlasRight} of ${atlasPlayed}` : null;
  if (results.length < SEA_PHOTOS) {
    const line = `${results.length} of ${SEA_PHOTOS} photos, ${right} right`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${right} of ${SEA_PHOTOS} right`;
  const called = atlasPlayed === SEA_PHOTOS ? versus(right, atlasRight, "right") : null;
  return { status: "done" as const, line, atlas: rival, versus: called };
}

/**
 * Today's How far from the equator?, against the bands of Atlas's own pins: set side by side only
 * when Atlas pinned every photo of the day.
 */
function equator(day: string) {
  const results = equatorDayResults(loadEquatorDay(day)?.calls ?? []);
  if (results.length === 0)
    return { status: "new" as const, line: NOT_STARTED, atlas: null, versus: null };
  const { right, atlasRight, atlasPlayed } = equatorTotals(results);
  const rival = atlasPlayed > 0 ? `${atlasRight} of ${atlasPlayed}` : null;
  if (results.length < EQUATOR_PHOTOS) {
    const line = `${results.length} of ${EQUATOR_PHOTOS} photos, ${right} right`;
    return { status: "going" as const, line, atlas: rival, versus: null };
  }
  const line = `${right} of ${EQUATOR_PHOTOS} right`;
  const called = atlasPlayed === EQUATOR_PHOTOS ? versus(right, atlasRight, "right") : null;
  return { status: "done" as const, line, atlas: rival, versus: called };
}

/** How many of the day's games are finished. */
export function gamesDone(games: readonly TodayGame[]): number {
  return games.filter((g) => g.status === "done").length;
}

/** You against Atlas across the day's finished games. */
export interface AtlasDay {
  /** Finished games with a call, in Today's order. */
  called: TodayGame[];
  /** Finished games with no call: Atlas sat some of it out, or its score isn't kept. */
  uncalled: TodayGame[];
  /** Games each side took, and games level. */
  you: number;
  atlas: number;
  level: number;
  /** Who took the day on games won, or null before any game can be called. */
  call: AtlasCall | null;
}

/**
 * Atlas's day: every finished game where Atlas played the same photos all the way through, and
 * who took more of them. A game still going has no result yet, so it waits until it is done.
 */
export function atlasDay(games: readonly TodayGame[]): AtlasDay {
  const done = games.filter((g) => g.status === "done");
  const called = done.filter((g) => g.versus !== null);
  const count = (c: AtlasCall) => called.filter((g) => g.versus!.call === c).length;
  const you = count("you");
  const atlas = count("atlas");
  return {
    called,
    uncalled: done.filter((g) => g.versus === null),
    you,
    atlas,
    level: count("level"),
    call: called.length === 0 ? null : you > atlas ? "you" : you < atlas ? "atlas" : "level",
  };
}

/**
 * "You took the day from Atlas, 3–1", "Atlas took the day, 2–1, 1 level" or "Level with Atlas,
 * 1–1"; null before any game can be called. `prize` names what was taken when it isn't the day.
 */
export function atlasDayWords(day: AtlasDay, prize = "the day"): string | null {
  if (day.call === null) return null;
  const head =
    day.call === "you"
      ? `You took ${prize} from Atlas, ${day.you}–${day.atlas}`
      : day.call === "atlas"
        ? `Atlas took ${prize}, ${day.atlas}–${day.you}`
        : `Level with Atlas, ${day.you}–${day.atlas}`;
  return day.level > 0 ? `${head}, ${day.level} level` : head;
}

/**
 * The daily games that can be called against Atlas: every one but the Daily Five, whose score
 * against Atlas isn't kept, and Spot the clue, where Atlas is the answer rather than a rival.
 */
export const VERSUS_GAMES: readonly TodayGameInfo[] = TODAY_GAMES.filter(
  (g) => g.id !== "daily-five" && g.id !== "spot-the-clue",
);

/** How many of a day's daily games this browser finished. */
export interface DayTally {
  day: string;
  done: number;
  /** The daily games dealt that day. */
  of: number;
  /** The games finished that day, in Today's order. Absent reads as none. */
  finished?: readonly TodayGameId[];
  /**
   * You against Atlas on each game finished that day that can be called (`TodayGame.versus`).
   * Absent reads as none.
   */
  versus?: Partial<Record<TodayGameId, Versus>>;
}

/** Weeks the calendar shows, this one included; all of them lie within what every game keeps. */
export const CALENDAR_WEEKS = 4;

/** Every day any game still keeps, newest first, starting with `today`. */
export function dayTallies(
  today: string,
  deckIds: readonly string[],
  now: Date = new Date(),
): DayTally[] {
  return archiveDays(today).map((day) => {
    const games = todayGames(day, deckIds, now);
    const versus: Partial<Record<TodayGameId, Versus>> = {};
    const ended = games.filter((g) => g.status === "done");
    for (const g of ended) if (g.versus) versus[g.id] = g.versus;
    return {
      day,
      done: ended.length,
      of: games.length,
      finished: ended.map((g) => g.id),
      versus,
    };
  });
}

/** Days in a row with every daily game finished, or every game of a set (`dayRun`). */
export interface FullDayStreak {
  days: number;
  /** The run reaches the oldest day kept, so it may well be longer. */
  orMore: boolean;
  /** Today is one of them. Until it is, an unfinished today hasn't broken the run. */
  today: boolean;
}

/**
 * The run of days `kept` up to today, or up to yesterday while today can still be finished, from
 * the tallies newest first.
 */
export function dayRun(
  tallies: readonly DayTally[],
  kept: (tally: DayTally) => boolean,
): FullDayStreak {
  const today = tallies.length > 0 && kept(tallies[0]);
  let days = 0;
  for (let i = today ? 0 : 1; i < tallies.length && kept(tallies[i]); i++) days++;
  const seen = today ? days : days + 1;
  return { days, orMore: days > 0 && seen === ARCHIVE_DAYS, today };
}

/** The run of days with every daily game finished. */
export function fullDayStreak(tallies: readonly DayTally[]): FullDayStreak {
  return dayRun(tallies, (t) => t.done >= t.of);
}

/**
 * The longest run of full days among those kept, today's included. `orMore` when the run reaches
 * the oldest day kept, as it may have begun before it.
 */
export function bestFullDays(tallies: readonly DayTally[]): Pick<FullDayStreak, "days" | "orMore"> {
  let best = { days: 0, orMore: false };
  let run = 0;
  tallies.forEach((t, i) => {
    run = t.done >= t.of ? run + 1 : 0;
    if (run > best.days) best = { days: run, orMore: i === ARCHIVE_DAYS - 1 };
  });
  return best;
}

/**
 * The days of the run `bestFullDays` names, newest first: the most recent of the longest runs, as
 * it counts them. Empty when no day was full.
 */
export function bestFullDayDates(tallies: readonly DayTally[]): string[] {
  let best: string[] = [];
  let run: string[] = [];
  for (const t of tallies) {
    run = t.done >= t.of ? [...run, t.day] : [];
    if (run.length > best.length) best = run;
  }
  return best;
}

/**
 * How yesterday went, for a player opening a new day: "Yesterday: a full day.", "Yesterday: 12 of
 * 23 played." or "Yesterday: none of 23 played.". Null when yesterday isn't kept.
 */
export function yesterdayWords(tallies: readonly DayTally[]): string | null {
  const y = tallies[1];
  if (!y) return null;
  if (y.done >= y.of) return "Yesterday: a full day.";
  return `Yesterday: ${y.done > 0 ? y.done : "none"} of ${y.of} played.`;
}

/** "A", "A and B", "A, B and C". */
function listWords(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * Which games a part-played day on the calendar came to, naming whichever side is shorter:
 * "Played: Further North and Odd one out." or "Missed: Which way?.". Today's unplayed games aren't
 * missed while the day lasts, so on `today` they are "Still to play: Which way?.". Null for a day
 * with none or every game finished, which its count already says.
 */
export function dayPlayedWords(tally: DayTally, today = false): string | null {
  if (tally.done === 0 || tally.done >= tally.of) return null;
  const finished = new Set(tally.finished ?? []);
  const dealt = TODAY_GAMES.filter((info) => !info.since || tally.day >= info.since);
  const played = dealt.filter((info) => finished.has(info.id)).map((info) => info.name);
  const missed = dealt.filter((info) => !finished.has(info.id)).map((info) => info.name);
  if (played.length === 0) return null;
  return missed.length < played.length
    ? `${today ? "Still to play" : "Missed"}: ${listWords(missed)}.`
    : `Played: ${listWords(played)}.`;
}

/**
 * The first game dealt on a day and not yet finished there, in Today's own order, for the
 * calendar to lead on into a day still under way. Null once every game is finished.
 */
export function dayNextGame(tally: DayTally): TodayGameInfo | null {
  if (tally.done >= tally.of) return null;
  const finished = new Set(tally.finished ?? []);
  const dealt = TODAY_GAMES.filter((info) => !info.since || tally.day >= info.since);
  return dealt.find((info) => !finished.has(info.id)) ?? null;
}

/**
 * How a day on the calendar went against Atlas, over its finished games that can be called: "You
 * beat Atlas at 3 of 5." or "You beat Atlas at 1 of 4, level at 2.". Null when none can be.
 */
export function dayVersusWords(tally: DayTally): string | null {
  const calls = Object.values(tally.versus ?? {}).map((v) => v.call);
  if (calls.length === 0) return null;
  const won = calls.filter((c) => c === "you").length;
  const level = calls.filter((c) => c === "level").length;
  const tied = level > 0 ? `, level at ${level}` : "";
  return `You beat Atlas at ${won} of ${calls.length}${tied}.`;
}

/** Games named by `dayWinsWords` and `dayLossesWords` before the rest are counted. */
const WINS_NAMED = 3;

/** The games a day went to `call` on, in Today's order: three named and the rest counted. */
function dayGamesCalled(tally: DayTally, call: "you" | "atlas"): string | null {
  const versus = tally.versus ?? {};
  const games = TODAY_GAMES.filter((g) => versus[g.id]?.call === call).map((g) => g.name);
  if (games.length === 0) return null;
  const named = games.slice(0, WINS_NAMED);
  const rest = games.length - named.length;
  return [...named, ...(rest > 0 ? [`${rest} more`] : [])].join(" · ");
}

/**
 * The games a day on the calendar was won on against Atlas, in Today's order: "Beat Atlas at:
 * Further North · Which way?", the first three named and the rest counted ("· 2 more"). Null when
 * no game that day was won.
 */
export function dayWinsWords(tally: DayTally): string | null {
  const games = dayGamesCalled(tally, "you");
  return games ? `Beat Atlas at: ${games}` : null;
}

/**
 * The games Atlas beat you at on a day on the calendar, in Today's order: "Atlas beat you at: Odd
 * one out", named and counted as `dayWinsWords` does. Null when Atlas won no game that day.
 */
export function dayLossesWords(tally: DayTally): string | null {
  const games = dayGamesCalled(tally, "atlas");
  return games ? `Atlas beat you at: ${games}` : null;
}

/**
 * Who took a day on the calendar on games won, over its finished games that can be called: "you"
 * when you beat Atlas at more of them than it beat you, "atlas" for the reverse, "level" when
 * even. Null when none can be called.
 */
export function dayAtlasCall(tally: DayTally): AtlasCall | null {
  const calls = Object.values(tally.versus ?? {}).map((v) => v.call);
  if (calls.length === 0) return null;
  const you = calls.filter((c) => c === "you").length;
  const atlas = calls.filter((c) => c === "atlas").length;
  return you > atlas ? "you" : you < atlas ? "atlas" : "level";
}

/** The run of days taken from Atlas (`dayAtlasCall`), counted as the run of full days is. */
export function atlasDayRun(tallies: readonly DayTally[]): FullDayStreak {
  return dayRun(tallies, (t) => dayAtlasCall(t) === "you");
}

/**
 * A run of days taken from Atlas, once it reaches two: "3 days in a row taken from Atlas.", and
 * while today isn't taken yet, "Take today to make it 4." after it. Null under two days.
 */
export function atlasRunWords(run: FullDayStreak): string | null {
  if (run.days < 2) return null;
  const words = `${run.days}${run.orMore ? "+" : ""} days in a row taken from Atlas.`;
  if (run.today || run.orMore) return words;
  return `${words} Take today to make it ${run.days + 1}.`;
}

/**
 * The month's longest run of days taken from Atlas (`dayAtlasCall`), over the days kept from the
 * first of `today`'s month (UTC) up to today: its first day and its length, the latest run winning
 * a tie. Null under two days, and unless it is longer than the run now (`atlasDayRun`), which
 * already has its own line.
 */
export function monthBestAtlasRun(
  tallies: readonly DayTally[],
  today: string,
): { first: string; days: number } | null {
  const month = today.slice(0, 7);
  const days = tallies.filter((t) => t.day.slice(0, 7) === month && t.day <= today).reverse();
  let best: { first: string; days: number } | null = null;
  let first = "";
  let run = 0;
  for (const t of days) {
    if (dayAtlasCall(t) === "you") {
      if (run === 0) first = t.day;
      run++;
      if (!best || run >= best.days) best = { first, days: run };
    } else {
      run = 0;
    }
  }
  if (!best || best.days < 2 || best.days <= atlasDayRun(tallies).days) return null;
  return best;
}

/**
 * Atlas's own run of days taken from you, once it reaches two and while today isn't yours: "Atlas
 * has taken 2 days in a row. Take today back." Null otherwise, so a run of yours or today taken
 * back says nothing of it.
 */
export function atlasRunAgainstWords(tallies: readonly DayTally[]): string | null {
  if (tallies.length > 0 && dayAtlasCall(tallies[0]) === "you") return null;
  const run = dayRun(tallies, (t) => dayAtlasCall(t) === "atlas");
  if (run.days < 2) return null;
  return `Atlas has taken ${run.days}${run.orMore ? "+" : ""} days in a row. Take today back.`;
}

/** "3 full days", "1 full day" or "30+ full days". */
export function fullDaysWords({ days, orMore }: Pick<FullDayStreak, "days" | "orMore">): string {
  return `${days}${orMore ? "+" : ""} full ${days === 1 && !orMore ? "day" : "days"}`;
}

/**
 * The month so far, over the days kept from the first of `today`'s month (UTC) up to today:
 * "December so far: 3 full days, 61 games finished." Null until a game is finished this month.
 */
export function monthWords(tallies: readonly DayTally[], today: string): string | null {
  const month = today.slice(0, 7);
  const days = tallies.filter((t) => t.day.slice(0, 7) === month && t.day <= today);
  const games = days.reduce((sum, t) => sum + t.done, 0);
  if (games === 0) return null;
  const full = days.filter((t) => t.done >= t.of).length;
  const name = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
  const fullWords = full === 0 ? "no full days yet" : fullDaysWords({ days: full, orMore: false });
  return `${name} so far: ${fullWords}, ${games} ${games === 1 ? "game" : "games"} finished.`;
}

/**
 * The month's fullest day so far, over the days kept from the first of `today`'s month (UTC) up
 * to today: the most games finished in one day, and the latest day it came on. Null until games
 * were finished on two days this month, since one day is the month's count already, and while no
 * day has more than one game finished.
 */
export function monthFullestDay(
  tallies: readonly DayTally[],
  today: string,
): { day: string; games: number } | null {
  const month = today.slice(0, 7);
  const played = tallies.filter((t) => t.day.slice(0, 7) === month && t.day <= today && t.done > 0);
  if (played.length < 2) return null;
  let best = played[0];
  for (const t of played) {
    if (t.done > best.done || (t.done === best.done && t.day > best.day)) best = t;
  }
  if (best.done < 2) return null;
  return { day: best.day, games: best.done };
}

/** Days of a month's first week, in which the calendar still looks back on last month. */
const LAST_MONTH_DAYS = 7;

/**
 * How last month ended, in the first week of `today`'s month (UTC), over its days still kept:
 * "November: 9 full days, 214 games finished." Null after the first week, and when no game was
 * finished last month on the days kept.
 */
export function lastMonthWords(tallies: readonly DayTally[], today: string): string | null {
  if (Number(today.slice(8, 10)) > LAST_MONTH_DAYS) return null;
  const first = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  first.setUTCMonth(first.getUTCMonth() - 1);
  const month = first.toISOString().slice(0, 7);
  const days = tallies.filter((t) => t.day.slice(0, 7) === month);
  const games = days.reduce((sum, t) => sum + t.done, 0);
  if (games === 0) return null;
  const full = days.filter((t) => t.done >= t.of).length;
  const name = first.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  const fullWords = full === 0 ? "no full days" : fullDaysWords({ days: full, orMore: false });
  return `${name}: ${fullWords}, ${games} ${games === 1 ? "game" : "games"} finished.`;
}

/**
 * How last year went, in the first week of `today`'s year (UTC), over its days still kept (the
 * day ledger keeps a little over a year, `keepDays`): "2026: 58 full days, 1204 games finished.
 * You took 40 days from Atlas, Atlas took 31." Null after the first week, and when no game was
 * finished last year on the days kept.
 */
export function lastYearWords(tallies: readonly DayTally[], today: string): string | null {
  if (today.slice(5, 7) !== "01" || Number(today.slice(8, 10)) > LAST_MONTH_DAYS) return null;
  const year = String(Number(today.slice(0, 4)) - 1);
  const days = tallies.filter((t) => t.day.slice(0, 4) === year);
  const games = days.reduce((sum, t) => sum + t.done, 0);
  if (games === 0) return null;
  const full = days.filter((t) => t.done >= t.of).length;
  const fullWords = full === 0 ? "no full days" : fullDaysWords({ days: full, orMore: false });
  const words = `${year}: ${fullWords}, ${games} ${games === 1 ? "game" : "games"} finished.`;
  const calls = days.map(dayAtlasCall).filter((c): c is AtlasCall => c !== null);
  if (calls.length === 0) return words;
  const count = (call: AtlasCall) => calls.filter((c) => c === call).length;
  const level = count("level");
  const tied = level > 0 ? `, ${level} level` : "";
  return `${words} You took ${daysWord(count("you"))} from Atlas, Atlas took ${count("atlas")}${tied}.`;
}

/**
 * How last month's days went against Atlas, beside `lastMonthWords` in the first week of
 * `today`'s month (UTC): "You took 6 days from Atlas, Atlas took 3." Null after the first week,
 * and when none of last month's days kept can be called.
 */
export function lastMonthAtlasWords(tallies: readonly DayTally[], today: string): string | null {
  if (Number(today.slice(8, 10)) > LAST_MONTH_DAYS) return null;
  const first = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  first.setUTCMonth(first.getUTCMonth() - 1);
  const count = monthAtlasCount(tallies, first.toISOString().slice(0, 7), today);
  if (!count) return null;
  const tied = count.level > 0 ? `, ${count.level} level` : "";
  return `You took ${daysWord(count.you)} from Atlas, Atlas took ${count.atlas}${tied}.`;
}

/**
 * The month so far against Atlas, over the days kept from the first of `today`'s month (UTC) up to
 * today that can be called (`dayAtlasCall`): "Against Atlas: you took 4 days, Atlas took 2, 1
 * level." Null until a day this month can be called.
 */
export function monthAtlasWords(tallies: readonly DayTally[], today: string): string | null {
  const count = monthAtlasCount(tallies, today.slice(0, 7), today);
  if (!count) return null;
  const tied = count.level > 0 ? `, ${count.level} level` : "";
  return `Against Atlas: you took ${daysWord(count.you)}, Atlas took ${count.atlas}${tied}.`;
}

function daysWord(n: number): string {
  return `${n} ${n === 1 ? "day" : "days"}`;
}

/**
 * The called days kept in `month` ("2026-12") up to `upTo`, by who took them; null until one can
 * be called.
 */
function monthAtlasCount(
  tallies: readonly DayTally[],
  month: string,
  upTo: string,
): Record<AtlasCall, number> | null {
  const calls = tallies
    .filter((t) => t.day.slice(0, 7) === month && t.day <= upTo)
    .map(dayAtlasCall)
    .filter((c): c is AtlasCall => c !== null);
  if (calls.length === 0) return null;
  const count = (call: AtlasCall) => calls.filter((c) => c === call).length;
  return { you: count("you"), atlas: count("atlas"), level: count("level") };
}

/** One month kept against Atlas: its days that can be called, by who took them. */
export interface AtlasMonth {
  /** "2026-12" */
  month: string;
  you: number;
  atlas: number;
  level: number;
}

/**
 * Every month kept (the games' days and the day ledger's, `keepDays`) with a day that can be
 * called against Atlas (`dayAtlasCall`), newest first.
 */
export function atlasMonths(tallies: readonly DayTally[]): AtlasMonth[] {
  const months = [...new Set(tallies.map((t) => t.day.slice(0, 7)))].sort().reverse();
  return months.flatMap((month) => {
    const count = monthAtlasCount(tallies, month, `${month}-31`);
    return count ? [{ month, ...count }] : [];
  });
}

/**
 * Your best month kept against Atlas: the widest margin of days you took over the days Atlas took,
 * the newer month on a tie. Null until a month you won (`you > atlas`).
 */
export function bestAtlasMonth(months: readonly AtlasMonth[]): AtlasMonth | null {
  let best: AtlasMonth | null = null;
  for (const m of months) {
    const margin = m.you - m.atlas;
    if (margin <= 0) continue;
    if (
      best === null ||
      margin > best.you - best.atlas ||
      (margin === best.you - best.atlas && m.month > best.month)
    ) {
      best = m;
    }
  }
  return best;
}

/** Your best month in words: "Your best month against Atlas: December 2026, 12 days to 9." */
export function bestAtlasMonthWords(m: AtlasMonth): string {
  const name = new Date(`${m.month}-01T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return `Your best month against Atlas: ${name}, ${daysWord(m.you)} to ${m.atlas}.`;
}

/** A month kept against Atlas in words: "December 2026: you took 12 days, Atlas took 9, 1 level." */
export function atlasMonthWords(m: AtlasMonth): string {
  const name = new Date(`${m.month}-01T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const tied = m.level > 0 ? `, ${m.level} level` : "";
  return `${name}: you took ${daysWord(m.you)}, Atlas took ${m.atlas}${tied}.`;
}

/**
 * Who leads the month against Atlas, by days taken (`monthAtlasWords`): "You lead by 2.", "Atlas
 * leads by 1." or "Level so far." Null until a day this month can be called.
 */
export function monthAtlasLead(tallies: readonly DayTally[], today: string): string | null {
  const count = monthAtlasCount(tallies, today.slice(0, 7), today);
  if (!count) return null;
  const by = count.you - count.atlas;
  if (by === 0) return "Level so far.";
  return by > 0 ? `You lead by ${by}.` : `Atlas leads by ${-by}.`;
}

/**
 * The game you beat Atlas at on the most days this month (UTC), up to `today`: the game and its
 * wins, the earlier game in Today's order taking a tie. Null until a game this month is won.
 */
export function monthBestGame(
  tallies: readonly DayTally[],
  today: string,
): { game: TodayGameInfo; wins: number } | null {
  return monthTopGame(tallies, today, "you");
}

/**
 * The game Atlas beat you at on the most days this month (UTC), up to `today`: the game and
 * Atlas's wins, the earlier game in Today's order taking a tie. Null until Atlas wins a game.
 */
export function monthWorstGame(
  tallies: readonly DayTally[],
  today: string,
): { game: TodayGameInfo; wins: number } | null {
  return monthTopGame(tallies, today, "atlas");
}

/**
 * In a new month's first week (UTC), the game you beat Atlas at on the most days last month, with
 * its wins and the month's name ("December"), the earlier game in Today's order taking a tie. Null
 * after the first week, and when no game was won against Atlas last month on the days kept.
 */
export function lastMonthBestGame(
  tallies: readonly DayTally[],
  today: string,
): { game: TodayGameInfo; wins: number; month: string } | null {
  return lastMonthTopGame(tallies, today, "you");
}

/**
 * In a new month's first week (UTC), the game Atlas beat you at on the most days last month, with
 * Atlas's wins and the month's name, the earlier game in Today's order taking a tie. Null after
 * the first week, and when Atlas won no game last month on the days kept.
 */
export function lastMonthWorstGame(
  tallies: readonly DayTally[],
  today: string,
): { game: TodayGameInfo; wins: number; month: string } | null {
  return lastMonthTopGame(tallies, today, "atlas");
}

function lastMonthTopGame(
  tallies: readonly DayTally[],
  today: string,
  winner: "you" | "atlas",
): { game: TodayGameInfo; wins: number; month: string } | null {
  if (Number(today.slice(8, 10)) > LAST_MONTH_DAYS) return null;
  const first = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  first.setUTCMonth(first.getUTCMonth() - 1);
  const month = first.toISOString().slice(0, 7);
  const top = monthTopGame(tallies, today, winner, month);
  if (!top) return null;
  return { ...top, month: first.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }) };
}

/** One game's days this month against Atlas: the days you took and the days Atlas took. */
export interface MonthGameScore {
  you: number;
  atlas: number;
}

/**
 * Each game's score against Atlas this month (UTC), up to `today`: the days you won it and the
 * days Atlas did, a level day counting for neither. A game shows up once a day of it this month
 * can be called, so a month of only level days still reads "you 0, Atlas 0".
 */
export function monthGameScores(
  tallies: readonly DayTally[],
  today: string,
): Partial<Record<TodayGameId, MonthGameScore>> {
  const month = tallies.filter((t) => t.day.slice(0, 7) === today.slice(0, 7) && t.day <= today);
  const scores: Partial<Record<TodayGameId, MonthGameScore>> = {};
  for (const game of TODAY_GAMES) {
    const calls = month.map((t) => t.versus?.[game.id]?.call).filter((c) => c !== undefined);
    if (calls.length === 0) continue;
    scores[game.id] = {
      you: calls.filter((c) => c === "you").length,
      atlas: calls.filter((c) => c === "atlas").length,
    };
  }
  return scores;
}

/** A game's month against Atlas in words, for its card on Today. */
export function monthGameScoreWords(score: MonthGameScore): string {
  return `This month: you ${score.you}, Atlas ${score.atlas}`;
}

function monthTopGame(
  tallies: readonly DayTally[],
  today: string,
  winner: "you" | "atlas",
  monthKey = today.slice(0, 7),
): { game: TodayGameInfo; wins: number } | null {
  const month = tallies.filter((t) => t.day.slice(0, 7) === monthKey && t.day <= today);
  let top: { game: TodayGameInfo; wins: number } | null = null;
  for (const game of TODAY_GAMES) {
    const wins = month.filter((t) => t.versus?.[game.id]?.call === winner).length;
    if (wins > (top?.wins ?? 0)) top = { game, wins };
  }
  return top;
}

/**
 * What the month's last day decides against Atlas, on that day (UTC), from the days before it
 * that can be called: "Last day of December: take it and the month is yours." when level, "keep
 * Atlas from taking it and the month is yours." one ahead, "take it and the month ends level."
 * one behind, and that the month is already settled either way when two or more apart. Null on
 * other days, and when no earlier day this month can be called.
 */
export function monthLastDayWords(tallies: readonly DayTally[], today: string): string | null {
  const next = new Date(`${today}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  if (next.toISOString().slice(0, 7) === today.slice(0, 7)) return null;
  const before = new Date(`${today}T12:00:00Z`);
  before.setUTCDate(before.getUTCDate() - 1);
  const count = monthAtlasCount(tallies, today.slice(0, 7), before.toISOString().slice(0, 10));
  if (!count) return null;
  const name = new Date(`${today}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
  const by = count.you - count.atlas;
  const decides =
    by >= 2
      ? "the month is yours whatever today brings."
      : by === 1
        ? "keep Atlas from taking it and the month is yours."
        : by === 0
          ? "take it and the month is yours."
          : by === -1
            ? "take it and the month ends level."
            : "Atlas has the month whatever happens, but today is still yours to take.";
  return `Last day of ${name}: ${decides}`;
}

/**
 * The month's best day against Atlas, over the days kept from the first of `today`'s month (UTC)
 * up to today that you took (`dayAtlasCall`): the widest margin of games won over Atlas's, then the
 * most games won, then the latest. Null until you take a day this month.
 */
export function monthBestAtlasDay(tallies: readonly DayTally[], today: string): string | null {
  const month = today.slice(0, 7);
  let best: { day: string; margin: number; won: number } | null = null;
  for (const t of tallies) {
    if (t.day.slice(0, 7) !== month || t.day > today || dayAtlasCall(t) !== "you") continue;
    const calls = Object.values(t.versus ?? {}).map((v) => v.call);
    const won = calls.filter((c) => c === "you").length;
    const margin = won - calls.filter((c) => c === "atlas").length;
    const later = best !== null && t.day > best.day;
    if (
      best === null ||
      margin > best.margin ||
      (margin === best.margin && (won > best.won || (won === best.won && later)))
    ) {
      best = { day: t.day, margin, won };
    }
  }
  return best?.day ?? null;
}

/**
 * The calendar: the last `CALENDAR_WEEKS` weeks, Monday first and oldest first, with null for
 * the days still to come this week.
 */
export function calendarWeeks(tallies: readonly DayTally[]): (DayTally | null)[][] {
  if (tallies.length === 0) return [];
  const mondayFirst = (new Date(`${tallies[0].day}T12:00:00Z`).getUTCDay() + 6) % 7;
  const toCome: null[] = new Array<null>(6 - mondayFirst).fill(null);
  const shown = CALENDAR_WEEKS * 7 - toCome.length;
  const days = [...tallies.slice(0, shown)].reverse();
  const cells = [...days, ...toCome];
  return Array.from({ length: CALENDAR_WEEKS }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/**
 * The share line: the day, how many games are finished, one line per finished game, who took
 * the day between you and Atlas once a game can be called, who leads the month against Atlas once
 * a day of it can be called (`monthLead`, from `monthAtlasLead`), a run of days taken from Atlas
 * once today makes it two or more (`atlasRun`, from `atlasDayRun`), the game the month's wins
 * against Atlas come from most (`bestGame`, from `monthBestGame`), a run of full days once there
 * is one to tell, and the address of this page. Scores, counts and game names only, so it can
 * never name a place or a photo.
 */
export function todayShare(
  day: string,
  games: readonly TodayGame[],
  href: string,
  streak?: FullDayStreak,
  monthLead?: string | null,
  atlasRun?: FullDayStreak,
  bestGame?: { game: TodayGameInfo; wins: number } | null,
): string {
  const done = games.filter((g) => g.status === "done");
  const rival = atlasDayWords(atlasDay(games));
  const monthName = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    timeZone: "UTC",
  });
  // "You lead by 2." reads on after the colon as "you lead by 2."; Atlas keeps its capital.
  const lead = monthLead?.startsWith("Atlas")
    ? monthLead
    : monthLead && `${monthLead[0].toLowerCase()}${monthLead.slice(1)}`;
  const month = lead ? `🗓️ ${monthName} against Atlas: ${lead}` : null;
  // Only a run today belongs to: one waiting on today is a dare for the page, not a share.
  const run =
    atlasRun?.today && atlasRun.days > 1
      ? `⚔️ ${atlasRun.days}${atlasRun.orMore ? "+" : ""} days in a row taken from Atlas`
      : null;
  // The game's name and its wins, never a photo: Today's game names are the same for everyone.
  const best = bestGame
    ? `🏅 Best game against Atlas in ${monthName}: ${bestGame.game.name}, ${bestGame.wins} ${
        bestGame.wins === 1 ? "win" : "wins"
      }`
    : null;
  return [
    `Whereabout · Today · ${day}`,
    `${done.length} of ${games.length} daily games`,
    ...done.map((g) => `${g.icon} ${g.name}: ${g.line}`),
    ...(rival ? [`🤖 ${rival}`] : []),
    ...(month ? [month] : []),
    ...(run ? [run] : []),
    ...(best ? [best] : []),
    ...(streak?.today && streak.days > 1 ? [`🔥 ${fullDaysWords(streak)} in a row`] : []),
    dailyRunUrl(href),
  ].join("\n");
}
