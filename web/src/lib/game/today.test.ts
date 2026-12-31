import { beforeEach, describe, expect, it } from "vitest";

import { bet, type BullseyeRound } from "./bullseye";
import { rememberBullseyeDay } from "./bullseyeDaily";
import type { TrustResult } from "./trustAtlas";
import { rememberTrustDay } from "./trustDaily";
import { rememberClimateDay } from "./climateDaily";
import { rememberClueDay } from "./clueDaily";
import { rememberCloseDay } from "./closeDaily";
import { type CloseResult } from "./closeUp";
import { ARCHIVE_DAYS, DAILY_SCORES_KEY, daysBefore } from "./dailyArchive";
import { rememberFarDay } from "./farDaily";
import { rememberFooledDay } from "./fooledDaily";
import { rememberGroundDay } from "./groundDaily";
import type { HedgeResult } from "./hedge";
import { rememberHedgeDay } from "./hedgeDaily";
import { thinkRound } from "./thinkAtlas";
import { rememberThinkDay } from "./thinkDaily";
import { rememberPbpDay } from "./pbpDaily";
import { rememberLuckDay } from "./luckDaily";
import type { LuckResult } from "./pushLuck";
import { rememberSecondDay } from "./secondDaily";
import { rememberSameDay, type SameDayCall } from "./sameDaily";
import { rememberFindDay, type FindDayTap } from "./findDaily";
import { rememberNextDoorDay, type NextDoorDayTap } from "./nextDoorDaily";
import { rememberSeaDay, type SeaDayCall } from "./seaDaily";
import { rememberEquatorDay, type EquatorDayCall } from "./equatorDaily";
import { rememberHemiDay, type HemiDayCall } from "./hemiDaily";
import { rememberEwDay, type EwDayCall } from "./ewDaily";
import { rememberFcDay, type FcDayCall } from "./fcDaily";
import { secondRound } from "./secondOpinion";
import type { PbpResult } from "./photoByPhoto";
import { hotAtlas, hotPin, hotRound } from "./hotCold";
import { rememberHotDay } from "./hotDaily";
import { type PairResult } from "./howFar";
import { rememberLineDay } from "./lineDaily";
import { rememberMatchDay } from "./matchDaily";
import type { LockedBoard } from "./matchUp";
import { type RowResult } from "./lineUp";
import { rememberNameDay } from "./nameDaily";
import { rememberNorthDay } from "./northDaily";
import { rememberOddDay } from "./oddDaily";
import { type GroundResult } from "./onTheGround";
import { SAVED_GAME_KEY } from "./saved";
import { rememberSideDay } from "./sideDaily";
import { type SpotResult } from "./spotClue";
import { rememberSpotDay } from "./spotDaily";
import {
  CALENDAR_WEEKS,
  TODAY_GAMES,
  atlasDay,
  atlasDayWords,
  calendarWeeks,
  dayTallies,
  fullDayStreak,
  bestFullDayDates,
  bestFullDays,
  yesterdayWords,
  dayNextGame,
  dayPlayedWords,
  dayAtlasCall,
  dayVersusWords,
  dayWinsWords,
  dayLossesWords,
  lastMonthAtlasWords,
  atlasMonths,
  atlasMonthWords,
  bestAtlasMonth,
  bestAtlasMonthWords,
  lastMonthBestGame,
  lastMonthWorstGame,
  lastMonthWords,
  lastYearWords,
  monthAtlasLead,
  monthBestGame,
  monthWorstGame,
  monthGameScores,
  monthGameScoreWords,
  atlasDayRun,
  monthBestAtlasRun,
  atlasRunWords,
  atlasRunAgainstWords,
  monthLastDayWords,
  monthAtlasWords,
  monthBestAtlasDay,
  monthFullestDay,
  monthWords,
  fullDaysWords,
  gamesDone,
  todayGames,
  todayShare,
  VERSUS_GAMES,
  type DayTally,
  type TodayGameId,
  type Versus,
} from "./today";
import { rememberWayDay } from "./wayDaily";
import { type ClimateResult } from "./whichClimate";

const DAY = "2026-11-03";
const NOW = new Date(`${DAY}T12:00:00Z`);
const HREF = "https://example.test/whereabout/today/?x=1#y";
const IDS = ["a", "b", "c", "d", "e"];

function pair(points: number, atlas: number | null = 500): PairResult {
  const estimate = (p: number) => ({ km: 100, ratio: 1.5, points: p, tooFar: false });
  return {
    actualKm: 100,
    you: estimate(points),
    atlas: atlas === null ? null : estimate(atlas),
  };
}

function savedDaily(day: string) {
  localStorage.setItem(
    SAVED_GAME_KEY,
    JSON.stringify({
      v: 1,
      savedAt: NOW.getTime() - 1000,
      mode: { kind: "daily", day },
      dealt: IDS,
      results: [],
      round: { photoId: "a", pin: { lng: 10, lat: 20 }, hintsUsed: 0 },
    }),
  );
}

const byId = (id: TodayGameId) => todayGames(DAY, IDS, NOW).find((g) => g.id === id)!;

beforeEach(() => localStorage.clear());

describe("todayGames", () => {
  it("lists all seven daily games, none started in a new browser", () => {
    const games = todayGames(DAY, IDS, NOW);
    expect(games.map((g) => g.id)).toEqual([
      "daily-five",
      "further-north",
      "odd-one-out",
      "which-way",
      "how-far",
      "name-country",
      "hot-cold",
    ]);
    expect(games.every((g) => g.status === "new" && g.line === "Not started")).toBe(true);
    expect(gamesDone(games)).toBe(0);
  });

  it("reads a finished Daily Five's score, ahead of a replay in progress", () => {
    localStorage.setItem(DAILY_SCORES_KEY, JSON.stringify({ [DAY]: 18240 }));
    savedDaily(DAY);
    expect(byId("daily-five")).toMatchObject({ status: "done", line: "18,240 of 25,000" });
  });

  it("shows today's Daily Five under way, but not another day's or another game", () => {
    savedDaily(DAY);
    expect(byId("daily-five")).toMatchObject({ status: "going", line: "Photo 1 of 5" });
    savedDaily("2026-11-02");
    expect(byId("daily-five").status).toBe("new");
  });

  it("reads each streak game's run, with its own noun and Atlas's tally", () => {
    rememberNorthDay(DAY, { streak: 1, atlasRight: 1, atlasPlayed: 2, ended: "miss" });
    rememberOddDay(DAY, { streak: 3, atlasRight: 0, atlasPlayed: 0, ended: null });
    rememberWayDay(DAY, { streak: 9, atlasRight: 4, atlasPlayed: 9, ended: "cleared", at: "a" });
    expect(byId("further-north")).toMatchObject({
      status: "done",
      line: "1 pair in a row",
      atlas: "1 of 2",
    });
    expect(byId("odd-one-out")).toMatchObject({
      status: "going",
      line: "3 quads in a row so far",
      atlas: null,
    });
    expect(byId("which-way")).toMatchObject({
      status: "done",
      line: "9 stops in a row, every photo",
      atlas: "4 of 9",
    });
  });

  it("reads today's Name the country, with its own plural", () => {
    rememberNameDay(DAY, { streak: 3, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    expect(byId("name-country")).toMatchObject({
      status: "done",
      line: "3 countries in a row",
      atlas: "2 of 3",
    });
    rememberNameDay(DAY, { streak: 1, atlasRight: 0, atlasPlayed: 0, ended: null });
    expect(byId("name-country").line).toBe("1 country in a row so far");
  });

  it("reads today's Hot and cold, under way from its first pin", () => {
    const truth = { lng: 2.35, lat: 48.86 };
    const pin = hotPin(truth, truth, true);
    const miss = hotPin({ lng: -150, lat: -5 }, truth, false);
    const round = hotRound("p1", [pin], hotAtlas(0, true));

    rememberHotDay(DAY, { results: [], pins: [] });
    expect(byId("hot-cold").status).toBe("new");
    rememberHotDay(DAY, { results: [], pins: [miss] });
    expect(byId("hot-cold")).toMatchObject({ status: "going", line: "0 of 5 photos, 0 points" });
    rememberHotDay(DAY, { results: [round], pins: [] });
    expect(byId("hot-cold")).toMatchObject({
      status: "going",
      line: "1 of 5 photos, 6,000 points",
      atlas: "6,000 points",
    });
    rememberHotDay(DAY, { results: Array<typeof round>(5).fill(round), pins: [] });
    expect(byId("hot-cold")).toMatchObject({
      status: "done",
      line: "30,000 of 30,000",
      atlas: "30,000 points",
    });
  });

  it("counts an empty run as not started, and a first-pick miss as played", () => {
    rememberNorthDay(DAY, { streak: 0, atlasRight: 0, atlasPlayed: 0, ended: null });
    expect(byId("further-north").status).toBe("new");
    rememberNorthDay(DAY, { streak: 0, atlasRight: 0, atlasPlayed: 1, ended: "miss" });
    expect(byId("further-north")).toMatchObject({ status: "done", line: "0 pairs in a row" });
  });

  it("reads How far apart?'s pairs, finished only when every pair is in", () => {
    rememberFarDay(DAY, { results: [pair(900), pair(100, null)] });
    expect(byId("how-far")).toMatchObject({
      status: "going",
      line: "2 of 5 pairs, 1,000 points",
      atlas: "500 points",
    });
    rememberFarDay(DAY, { results: [1, 2, 3, 4, 5].map(() => pair(700)) });
    expect(byId("how-far")).toMatchObject({
      status: "done",
      line: "3,500 of 5,000",
      atlas: "2,500 points",
    });
  });

  it("ignores another day's games and a malformed store", () => {
    rememberNorthDay("2026-11-02", { streak: 4, atlasRight: 0, atlasPlayed: 0, ended: "miss" });
    localStorage.setItem("whereabout:how-far-daily", "not json");
    localStorage.setItem(DAILY_SCORES_KEY, "{");
    expect(gamesDone(todayGames(DAY, IDS, NOW))).toBe(0);
  });
});

/** The games dealt on DAY, before Line them up joined. */
const ALL = todayGames(DAY, IDS, NOW).length;
/** Tallies newest first from DAY: one count per day, nothing after them. */
const tallies = (...done: number[]): DayTally[] =>
  Array.from({ length: ARCHIVE_DAYS }, (_, i) => ({
    day: daysBefore(DAY, i),
    done: done[i] ?? 0,
    of: ALL,
  }));

/** Every daily game finished on `day`, each in its own store, as the games write them. */
function finishDay(day: string) {
  const run = { streak: 3, atlasRight: 1, atlasPlayed: 2, ended: "miss" as const };
  const scores = JSON.parse(localStorage.getItem(DAILY_SCORES_KEY) ?? "{}") as object;
  localStorage.setItem(DAILY_SCORES_KEY, JSON.stringify({ ...scores, [day]: 18240 }));
  rememberNorthDay(day, run);
  rememberOddDay(day, run);
  rememberWayDay(day, run);
  rememberNameDay(day, run);
  rememberFarDay(day, { results: [1, 2, 3, 4, 5].map(() => pair(700)) });
  const photo = hotRound("a", [hotPin({ lng: 0, lat: 0 }, { lng: 0, lat: 1 }, true)], null);
  rememberHotDay(day, { results: [1, 2, 3, 4, 5].map(() => photo), pins: [] });
}

describe("dayTallies", () => {
  it("reads each kept day back through the games' own stores, newest first", () => {
    finishDay(DAY);
    finishDay(daysBefore(DAY, 2));
    rememberNorthDay(daysBefore(DAY, 1), {
      streak: 1,
      atlasRight: 0,
      atlasPlayed: 0,
      ended: "miss",
    });
    rememberOddDay(daysBefore(DAY, 1), { streak: 1, atlasRight: 0, atlasPlayed: 0, ended: null });
    const kept = dayTallies(DAY, IDS, NOW);
    expect(kept).toHaveLength(ARCHIVE_DAYS);
    expect(kept.slice(0, 4)).toMatchObject([
      { day: DAY, done: ALL, of: ALL },
      { day: "2026-11-02", done: 1, of: ALL },
      { day: "2026-11-01", done: ALL, of: ALL },
      { day: "2026-10-31", done: 0, of: ALL },
    ]);
  });

  it("gives every game the whole window: a day at its far end still reads full", () => {
    const oldest = daysBefore(DAY, ARCHIVE_DAYS - 1);
    finishDay(oldest);
    expect(dayTallies(DAY, IDS, NOW).at(-1)).toMatchObject({ day: oldest, done: ALL, of: ALL });
  });

  it("keeps each finished game's call against Atlas, and only those", () => {
    const yesterday = daysBefore(DAY, 1);
    rememberNameDay(yesterday, { streak: 3, atlasRight: 2, atlasPlayed: 4, ended: "miss" });
    // Atlas sat out a photo: no call.
    rememberNorthDay(yesterday, { streak: 3, atlasRight: 1, atlasPlayed: 3, ended: "miss" });
    // Still going: no call yet.
    rememberOddDay(yesterday, { streak: 2, atlasRight: 2, atlasPlayed: 2, ended: null });
    const [today, before] = dayTallies(DAY, IDS, NOW);
    expect(today.versus).toEqual({});
    expect(before.versus).toEqual({
      "name-country": { you: 3, atlas: 2, unit: "right", call: "you" },
    });
  });
});

const ROW: RowResult = {
  order: ["a", "b", "c", "d"],
  east: ["a", "b", "c", "d"],
  right: [true, true, false, false],
  points: 2,
  atlas: { order: ["b", "a", "c", "d"], points: 1 },
};
const CLOSE: CloseResult = {
  id: "a",
  wrong: ["DE"],
  points: 2,
  atlas: { order: ["DE", "FR"], rank: 1, points: 2 },
};

/** A whole Which climate? game: 3 right, Atlas 2 right of the 5 it read. */
const CLIMATE_GAME: ClimateResult[] = [
  { id: "a", picked: "Arid", truth: "Arid", correct: true, atlas: "Arid" },
  { id: "b", picked: "Polar", truth: "Polar", correct: true, atlas: "Temperate" },
  { id: "c", picked: "Tropical", truth: "Tropical", correct: true, atlas: "Arid" },
  { id: "d", picked: "Arid", truth: "Temperate", correct: false, atlas: "Temperate" },
  { id: "e", picked: "Polar", truth: "Continental", correct: false, atlas: "Temperate" },
];

/** A whole What's on the ground? game: 2 right, Atlas 3 right of the 5 it read. */
const GROUND_GAME: GroundResult[] = [
  { id: "a", picked: "Built-up", truth: "Built-up", correct: true, atlas: "Built-up" },
  { id: "b", picked: "Grassland", truth: "Tree cover", correct: false, atlas: "Built-up" },
  { id: "c", picked: "Grassland", truth: "Grassland", correct: true, atlas: "Grassland" },
  {
    id: "d",
    picked: "Built-up",
    truth: "Permanent water bodies",
    correct: false,
    atlas: "Permanent water bodies",
  },
  { id: "e", picked: "Tree cover", truth: "Grassland", correct: false, atlas: "Built-up" },
];

const PARIS = { lng: 2.35, lat: 48.86 };
const BERLIN = { lng: 13.4, lat: 52.52 };

/**
 * A whole Bullseye game: your 2,000 km ring holds every photo (1,250), and Atlas's 750 km ring
 * misses all but the photo it pinned on the spot (1,000).
 */
const BULLSEYE_GAME: BullseyeRound[] = ["a", "b", "c", "d", "e"].map((id, i) => ({
  id,
  you: bet(PARIS, 2, BERLIN),
  atlas: i === 0 ? bet(BERLIN, 0, BERLIN) : bet(PARIS, 1, BERLIN),
}));

/** A whole Spot the clue game: Atlas's hottest square on two photos, a warm one, two cold. */
const SPOT_GAME: SpotResult[] = [
  { id: "a", cell: 24, points: 1000, hottest: true },
  { id: "b", cell: 3, points: 1000, hottest: true },
  { id: "c", cell: 10, points: 640, hottest: false },
  { id: "d", cell: 0, points: 0, hottest: false },
  { id: "e", cell: 48, points: 0, hottest: false },
];

/**
 * A whole Trust Atlas? game: you call seven of ten right, Atlas's own sureness six (it trusted
 * itself on the first six photos, where it was right on the first four).
 */
const TRUST_GAME: TrustResult[] = Array.from({ length: 10 }, (_, i) => {
  const atlasRight = i < 4 || i >= 8;
  const call = i < 7 === atlasRight ? "trust" : "doubt";
  const atlasCall = i < 6 ? "trust" : "doubt";
  return {
    id: `t${i}`,
    call,
    atlasRight,
    correct: (call === "trust") === atlasRight,
    atlasCall,
    atlasCorrect: (atlasCall === "trust") === atlasRight,
  };
});

/**
 * A whole Hedge your bets game: all ten chips on the right country on four photos and on a wrong
 * one on the fifth, 4,000 points; Atlas puts six on a wrong country every time, 490 a photo.
 */
const HEDGE_GAME: HedgeResult[] = Array.from({ length: 5 }, (_, i) => ({
  id: `h${i}`,
  options: ["FR", "BE", "CH", "LU"],
  chips: i < 4 ? [10, 0, 0, 0] : [0, 10, 0, 0],
  atlasChips: [2, 6, 1, 1],
  right: 0,
  score: i < 4 ? 1000 : 0,
  atlasScore: 490,
}));

/** A Match up board of photos `${p}0` to `${p}4`: you get `right` pairs, Atlas `atlasRight`. */
function matchBoard(p: string, right: number, atlasRight: number): LockedBoard {
  const ids = [0, 1, 2, 3, 4].map((i) => `${p}${i}`);
  // The first `n` photos on their own place, the rest each on the next one along.
  const pairing = (n: number) =>
    Object.fromEntries(ids.map((id, i) => [id, i < n ? id : ids[i + 1 < 5 ? i + 1 : n]]));
  return { ids, pairs: pairing(right), atlas: pairing(atlasRight) };
}

/** A whole Match up game: 5, 3 and 2 pairs right, 10 of 15; Atlas 3 a board, 9. */
const MATCH_GAME: LockedBoard[] = [
  matchBoard("m", 5, 3),
  matchBoard("n", 3, 3),
  matchBoard("o", 2, 3),
];

/**
 * A whole Think like Atlas game: four pins right on Atlas's guess, 5,000 each, and one on the
 * real place; Atlas missed every photo by the same 1,000 km.
 */
const ATLAS_PIN = { lng: 0, lat: 0 };
const TRUTH = { lng: 0, lat: 8.993 };
const THINK_GAME = Array.from({ length: 5 }, (_, i) =>
  thinkRound(`t${i}`, i < 4 ? ATLAS_PIN : TRUTH, ATLAS_PIN, TRUTH),
);
const ANSWER = THINK_GAME[0]!.answerScore;

/**
 * A whole Photo by photo day: four countries named right on the first photo and one wrong, while
 * Atlas names every one right after two photos. 16 points to Atlas's 15.
 */
const PBP_GAME: PbpResult[] = ["FR", "DE", "IT", "ES", "PT"].map((country, i) => ({
  country,
  picked: i < 4 ? country : "GB",
  shown: 1,
  points: i < 4 ? 4 : 0,
  atlas: { picked: country, shown: 2, p: 0.7, correct: true, points: 3 },
}));

/**
 * A whole Push your luck day: the country banked on four photos and the pot lost on the last,
 * while Atlas banks every continent. 12,000 points to Atlas's 5,000.
 */
const LUCK_GAME: LuckResult[] = ["l0", "l1", "l2", "l3", "l4"].map((id, i) => ({
  id,
  play: { went: 2, right: i < 4, km: null },
  points: i < 4 ? 3000 : 0,
  at: null,
  atlas: { continent: "Europe", country: null, at: null, went: 1, right: true, km: null },
}));

/**
 * A whole Second opinion day: Atlas's pin kept on the first three photos and moved onto the real
 * place on the last two, where Atlas's pins were 2,000 km off.
 */
const SPOT = { lng: 2.35, lat: 48.86 };
const OFF = { lng: 2.35, lat: 48.86 - 2000 / 111.195 };
const SECOND_GAME = ["s0", "s1", "s2", "s3", "s4"].map((id, i) =>
  i < 3 ? secondRound(id, SPOT, SPOT, SPOT, true) : secondRound(id, SPOT, OFF, SPOT, false),
);

/**
 * A whole Same country? day: every call right, and Atlas right on all but the last pair, where
 * it put both photos of one country in two.
 */
const SAME_GAME: SameDayCall[] = Array.from({ length: 8 }, (_, i) => {
  const same = i % 2 === 0;
  const countries = same ? (["FR", "FR"] as const) : (["FR", "ES"] as const);
  const atlas = i === 6 ? (["FR", "BE"] as const) : countries;
  return { ids: [`q${i}a`, `q${i}b`], countries, call: same, atlas };
});

/**
 * A whole Find the country day: every country found, and Atlas right on all but the last round,
 * where it gave the named country more weight on a neighbour's photo.
 */
const FIND_GAME: FindDayTap[] = Array.from({ length: 8 }, (_, i) => ({
  country: "FR",
  ids: [0, 1, 2, 3].map((j) => `f${i}-${j}`),
  countries: ["FR", "ES", "PT", "IT"],
  pick: 0,
  atlas: i === 7 ? [0.2, 0.5, 0, 0] : [0.6, 0, 0, 0],
}));

/**
 * A whole Next door day: Seville found next to Lisbon each round, and Atlas right on all but the
 * last, where it pinned the Kraków photo nearest its Lisbon pin.
 */
const NEXT_DOOR_GAME: NextDoorDayTap[] = Array.from({ length: 8 }, (_, i) => ({
  anchor: `n${i}`,
  ids: [0, 1, 2].map((j) => `n${i}-${j}`),
  at: { lng: -9.14, lat: 38.72 },
  places: [
    { lng: -5.98, lat: 37.39 },
    { lng: 18.07, lat: 59.33 },
    { lng: 19.94, lat: 50.06 },
  ],
  pick: 0,
  atlas: [
    i === 7 ? { lng: 19, lat: 50 } : { lng: -9.14, lat: 38.72 },
    { lng: -5.98, lat: 37.39 },
    { lng: 18.07, lat: 59.33 },
    { lng: 19.94, lat: 50.06 },
  ],
}));

/**
 * A whole How far to the sea? day: six coastal photos called right, and Atlas's pin on the coast
 * for all but the last, which it put far inland.
 */
const SEA_GAME: SeaDayCall[] = Array.from({ length: 6 }, (_, i) => ({
  id: `s${i}`,
  picked: "coast",
  km: 3,
  atlasKm: i === 5 ? 800 : 4,
}));

/**
 * A whole How far from the equator? day: six tropical photos called right, and Atlas's pin in the
 * tropics for all but the last, which it put in the high latitudes.
 */
const EQUATOR_GAME: EquatorDayCall[] = Array.from({ length: 6 }, (_, i) => ({
  id: `e${i}`,
  picked: "tropics",
  lat: i % 2 ? -8 : 8,
  atlasLat: i === 5 ? 62 : 5,
}));

/**
 * A whole North or south? day: three northern photos called right, then a southern one called
 * north; Atlas's pin is on the right side of all four but the second.
 */
const HEMI_GAME: HemiDayCall[] = [
  { id: "h0", picked: "north", lat: 48, atlasLat: 50 },
  { id: "h1", picked: "north", lat: 35, atlasLat: -3 },
  { id: "h2", picked: "north", lat: 12, atlasLat: 9 },
  { id: "h3", picked: "north", lat: -33, atlasLat: -30 },
];

/**
 * A whole East or west? day: three western photos called right, then an eastern one called west;
 * Atlas's pin is on the right side of all four but the second.
 */
const EW_GAME: EwDayCall[] = [
  { id: "w0", picked: "west", lng: -74, atlasLng: -70 },
  { id: "w1", picked: "west", lng: -9.1, atlasLng: 2.3 },
  { id: "w2", picked: "west", lng: -46.6, atlasLng: -43 },
  { id: "w3", picked: "west", lng: 2.4, atlasLng: 2.2 },
];

/**
 * A whole Four corners day: three photos called right, then a south-eastern one called
 * north-east; Atlas's pin is in the right quarter of all four but the second.
 */
const FC_GAME: FcDayCall[] = [
  { id: "c0", picked: "nw", lat: 40.7, lng: -74, atlas: { lat: 41, lng: -70 } },
  { id: "c1", picked: "ne", lat: 48.9, lng: 2.4, atlas: { lat: 40.4, lng: -3.7 } },
  { id: "c2", picked: "sw", lat: -23.5, lng: -46.6, atlas: { lat: -22.9, lng: -43.2 } },
  { id: "c3", picked: "ne", lat: -33.9, lng: 151.2, atlas: { lat: -37.8, lng: 145 } },
];

/** Finish one game joined later on `day`, as it writes its own store. */
const finishJoined: Partial<Record<TodayGameId, (day: string) => void>> = {
  "line-up": (day) => rememberLineDay(day, { results: Array<RowResult>(5).fill(ROW) }),
  "close-up": (day) =>
    rememberCloseDay(day, {
      results: ["a", "b", "c", "d", "e"].map((id) => ({ ...CLOSE, id })),
      wrong: [],
    }),
  "left-right": (day) =>
    rememberSideDay(day, { streak: 4, atlasRight: 3, atlasPlayed: 5, ended: "miss" }),
  "which-climate": (day) => rememberClimateDay(day, CLIMATE_GAME),
  "clue-mix": (day) =>
    rememberClueDay(day, { streak: 5, atlasRight: 4, atlasPlayed: 6, ended: "miss" }),
  "on-the-ground": (day) => rememberGroundDay(day, GROUND_GAME),
  bullseye: (day) => rememberBullseyeDay(day, BULLSEYE_GAME),
  "spot-the-clue": (day) => rememberSpotDay(day, SPOT_GAME),
  "trust-atlas": (day) => rememberTrustDay(day, TRUST_GAME),
  "fooled-atlas": (day) =>
    rememberFooledDay(day, { streak: 3, atlasRight: 2, atlasPlayed: 4, ended: "miss" }),
  hedge: (day) => rememberHedgeDay(day, HEDGE_GAME),
  "match-up": (day) => rememberMatchDay(day, MATCH_GAME),
  "think-like-atlas": (day) => rememberThinkDay(day, THINK_GAME),
  "photo-by-photo": (day) => rememberPbpDay(day, PBP_GAME),
  "push-your-luck": (day) => rememberLuckDay(day, LUCK_GAME),
  "second-opinion": (day) => rememberSecondDay(day, SECOND_GAME),
  "same-country": (day) => rememberSameDay(day, SAME_GAME),
  "find-country": (day) => rememberFindDay(day, FIND_GAME),
  "next-door": (day) => rememberNextDoorDay(day, NEXT_DOOR_GAME),
  "to-the-sea": (day) => rememberSeaDay(day, SEA_GAME),
  equator: (day) => rememberEquatorDay(day, EQUATOR_GAME),
  "north-or-south": (day) => rememberHemiDay(day, HEMI_GAME, 40),
  "east-or-west": (day) => rememberEwDay(day, EW_GAME, 40),
  "four-corners": (day) => rememberFcDay(day, FC_GAME, 40),
};

/** Every daily game finished on `day` but `except`, each as it writes its own store. */
function finishAll(day: string, except?: TodayGameId) {
  finishDay(day);
  for (const [id, finish] of Object.entries(finishJoined)) if (id !== except) finish(day);
}

const JOINERS = TODAY_GAMES.filter((g) => g.since).map((g) => [g.id, g.since!] as const);

describe.each(JOINERS)("%s joining Today", (id, joined) => {
  const at = new Date(`${joined}T12:00:00Z`);
  const dealt = (day: string) => todayGames(day, IDS, at).some((g) => g.id === id);

  it("has a way to be finished in these tests", () => {
    expect(finishJoined[id]).toBeDefined();
  });

  it("is dealt from its first day on, and not before", () => {
    expect(dealt(joined)).toBe(true);
    expect(dealt(daysBefore(joined, -1))).toBe(true);
    expect(dealt(daysBefore(joined, 1))).toBe(false);
  });

  it("doesn't undo a run of full days from before it was dealt", () => {
    finishAll(daysBefore(joined, 1));
    finishAll(daysBefore(joined, 2));
    const run = dayTallies(joined, IDS, at);
    expect(run[1].of).toBe(run[0].of - 1);
    expect(run[1].done).toBe(run[1].of);
    // An unfinished first day hasn't broken it, and the old days stay full.
    expect(fullDayStreak(run)).toEqual({ days: 2, orMore: false, today: false });
  });

  it("counts towards a full day from then on", () => {
    finishAll(joined, id);
    expect(fullDayStreak(dayTallies(joined, IDS, at)).today).toBe(false);
    finishJoined[id]!(joined);
    expect(fullDayStreak(dayTallies(joined, IDS, at)).today).toBe(true);
  });
});

describe("the later games on Today", () => {
  const DAY_AFTER = "2026-11-08";
  const AT = new Date(`${DAY_AFTER}T12:00:00Z`);
  const game = (id: TodayGameId) => todayGames(DAY_AFTER, IDS, AT).find((g) => g.id === id)!;

  it("reads today's Line them up, under way from its first row", () => {
    expect(game("line-up")).toMatchObject({ status: "new", line: "Not started" });
    rememberLineDay(DAY_AFTER, { results: [ROW] });
    expect(game("line-up")).toMatchObject({
      status: "going",
      line: "1 of 5 rows, 2 in place",
      atlas: "1 of 4",
    });
    finishJoined["line-up"]!(DAY_AFTER);
    expect(game("line-up")).toMatchObject({
      status: "done",
      line: "10 of 20 in place",
      atlas: "5 of 20",
    });
  });

  it("reads today's Close-up, under way from its first wrong name", () => {
    expect(game("close-up")).toMatchObject({ status: "new", line: "Not started" });
    rememberCloseDay(DAY_AFTER, { results: [], wrong: ["DE"] });
    expect(game("close-up")).toMatchObject({ status: "going", line: "0 of 5 photos, 0 points" });
    rememberCloseDay(DAY_AFTER, {
      results: [CLOSE, { ...CLOSE, id: "b", atlas: null }],
      wrong: [],
    });
    expect(game("close-up")).toMatchObject({
      status: "going",
      line: "2 of 5 photos, 4 points",
      atlas: "2 of 3",
    });
    finishJoined["close-up"]!(DAY_AFTER);
    expect(game("close-up")).toMatchObject({
      status: "done",
      line: "10 of 15 points",
      atlas: "10 of 15",
    });
  });
});

describe("today's Left or right? on Today", () => {
  const DAY_IN = "2026-11-14";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "left-right")!;

  it("reads the run as it is kept, and calls it against Atlas when Atlas called every photo", () => {
    expect(game()).toMatchObject({ status: "new", line: "Not started", href: "/left-right/daily" });
    rememberSideDay(DAY_IN, { streak: 1, atlasRight: 1, atlasPlayed: 1, ended: null });
    expect(game()).toMatchObject({ status: "going", line: "1 photo in a row so far" });
    finishJoined["left-right"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "4 photos in a row",
      atlas: "3 of 5",
      versus: { you: 4, atlas: 3, unit: "right", call: "you" },
    });
  });
});

describe("today's Which climate? on Today", () => {
  const DAY_IN = "2026-11-14";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "which-climate")!;

  it("reads the calls as they are kept, and calls the game against Atlas when it read every photo", () => {
    expect(todayGames("2026-11-13", IDS, AT).some((g) => g.id === "which-climate")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/which-climate/daily",
    });
    rememberClimateDay(DAY_IN, CLIMATE_GAME.slice(0, 2));
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 5 photos, 2 right",
      atlas: "1 of 2",
    });
    finishJoined["which-climate"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "3 of 5 right",
      atlas: "2 of 5",
      versus: { you: 3, atlas: 2, unit: "right", call: "you" },
    });
  });

  it("makes no call against Atlas when it sat a photo out", () => {
    rememberClimateDay(DAY_IN, [{ ...CLIMATE_GAME[0], atlas: null }, ...CLIMATE_GAME.slice(1)]);
    expect(game()).toMatchObject({ status: "done", atlas: "1 of 4", versus: null });
  });
});

describe("today's Clue mix on Today", () => {
  const DAY_IN = "2026-11-15";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "clue-mix")!;

  it("reads the run as it is kept, and calls it against Atlas when Atlas read every step", () => {
    expect(game()).toMatchObject({ status: "new", line: "Not started", href: "/clue-mix/daily" });
    rememberClueDay(DAY_IN, { streak: 1, atlasRight: 0, atlasPlayed: 1, ended: null });
    expect(game()).toMatchObject({ status: "going", line: "1 clue in a row so far" });
    finishJoined["clue-mix"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "5 clues in a row",
      atlas: "4 of 6",
      versus: { you: 5, atlas: 4, unit: "right", call: "you" },
    });
  });

  it("leaves the call out when Atlas sat a step out", () => {
    rememberClueDay(DAY_IN, { streak: 5, atlasRight: 4, atlasPlayed: 5, ended: "miss" });
    expect(game()).toMatchObject({ status: "done", atlas: "4 of 5", versus: null });
  });
});

describe("today's What's on the ground? on Today", () => {
  const DAY_IN = "2026-11-19";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "on-the-ground")!;

  it("reads the calls as they are kept, and calls the game against Atlas when it read every photo", () => {
    expect(todayGames("2026-11-18", IDS, AT).some((g) => g.id === "on-the-ground")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/on-the-ground/daily",
    });
    rememberGroundDay(DAY_IN, GROUND_GAME.slice(0, 2));
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 5 photos, 1 right",
      atlas: "1 of 2",
    });
    finishJoined["on-the-ground"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "2 of 5 right",
      atlas: "3 of 5",
      versus: { you: 2, atlas: 3, unit: "right", call: "atlas" },
    });
  });

  it("makes no call against Atlas when its clues named no cover on a photo", () => {
    rememberGroundDay(DAY_IN, [...GROUND_GAME.slice(0, 4), { ...GROUND_GAME[4], atlas: null }]);
    expect(game()).toMatchObject({ status: "done", atlas: "3 of 4", versus: null });
  });
});

describe("today's Bullseye on Today", () => {
  const DAY_IN = "2026-11-21";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "bullseye")!;

  it("reads the bets as they are kept, and calls the game against Atlas when it bet every photo", () => {
    expect(todayGames("2026-11-20", IDS, AT).some((g) => g.id === "bullseye")).toBe(false);
    expect(game()).toMatchObject({ status: "new", line: "Not started", href: "/bullseye/daily" });
    rememberBullseyeDay(DAY_IN, BULLSEYE_GAME.slice(0, 2));
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 5 photos, 500 points",
      atlas: "1,000 points",
    });
    finishJoined.bullseye!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "1,250 of 5,000",
      atlas: "1,000 points",
      versus: { you: 1250, atlas: 1000, unit: "points", call: "you" },
    });
  });

  it("makes no call against Atlas when it never guessed a photo", () => {
    rememberBullseyeDay(DAY_IN, [
      ...BULLSEYE_GAME.slice(0, 4),
      { ...BULLSEYE_GAME[4]!, atlas: null },
    ]);
    expect(game()).toMatchObject({ status: "done", atlas: "1,000 points", versus: null });
  });
});

describe("today's Spot the clue on Today", () => {
  const DAY_IN = "2026-11-23";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "spot-the-clue")!;

  it("reads the squares as they are kept, and never calls it against Atlas, the answer", () => {
    expect(todayGames("2026-11-22", IDS, AT).some((g) => g.id === "spot-the-clue")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/spot-the-clue/daily",
    });
    rememberSpotDay(DAY_IN, SPOT_GAME.slice(0, 3));
    expect(game()).toMatchObject({
      status: "going",
      line: "3 of 5 photos, 2,640 points",
      atlas: null,
    });
    finishJoined["spot-the-clue"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "2,640 of 5,000",
      atlas: null,
      versus: null,
    });
  });

  it("has no Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "spot-the-clue")).toBe(false);
    expect(VERSUS_GAMES.some((g) => g.id === "bullseye")).toBe(true);
  });
});

describe("today's Trust Atlas? on Today", () => {
  const DAY_IN = "2026-11-25";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "trust-atlas")!;

  it("reads the calls as they are kept, and calls the game against Atlas's own sureness", () => {
    expect(todayGames("2026-11-24", IDS, AT).some((g) => g.id === "trust-atlas")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/trust-atlas/daily",
    });
    rememberTrustDay(DAY_IN, TRUST_GAME.slice(0, 5));
    expect(game()).toMatchObject({
      status: "going",
      line: "5 of 10 photos, 5 right",
      atlas: "4 of 5",
      versus: null,
    });
    finishJoined["trust-atlas"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "7 of 10 right",
      atlas: "6 of 10",
      versus: { you: 7, atlas: 6, unit: "right", call: "you" },
    });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "trust-atlas")).toBe(true);
  });
});

describe("today's Which fooled Atlas? on Today", () => {
  const DAY_IN = "2026-11-26";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "fooled-atlas")!;

  it("reads the run as it is kept, and calls it against Atlas's own pick", () => {
    expect(todayGames("2026-11-25", IDS, AT).some((g) => g.id === "fooled-atlas")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/fooled-atlas/daily",
    });
    rememberFooledDay(DAY_IN, { streak: 2, atlasRight: 1, atlasPlayed: 2, ended: null });
    expect(game()).toMatchObject({
      status: "going",
      line: "2 pairs in a row so far",
      atlas: "1 of 2",
      versus: null,
    });
    // Three right and the miss: four pairs, all of them played by Atlas too.
    finishJoined["fooled-atlas"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "3 pairs in a row",
      atlas: "2 of 4",
      versus: { you: 3, atlas: 2, unit: "right", call: "you" },
    });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "fooled-atlas")).toBe(true);
  });
});

describe("today's Hedge your bets on Today", () => {
  const DAY_IN = "2026-11-28";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "hedge")!;

  it("reads the bets as they are kept, and calls the game against Atlas's probabilities", () => {
    expect(todayGames("2026-11-27", IDS, AT).some((g) => g.id === "hedge")).toBe(false);
    expect(game()).toMatchObject({ status: "new", line: "Not started", href: "/hedge/daily" });
    rememberHedgeDay(DAY_IN, HEDGE_GAME.slice(0, 2));
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 5 photos, 2,000 points",
      atlas: "980 points",
      versus: null,
    });
    finishJoined.hedge!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "4,000 of 5,000",
      atlas: "2,450 points",
      versus: { you: 4000, atlas: 2450, unit: "points", call: "you" },
    });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "hedge")).toBe(true);
  });
});

describe("today's Match up on Today", () => {
  const DAY_IN = "2026-11-30";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "match-up")!;

  it("reads the boards as they lock, and calls the game against Atlas's pairing", () => {
    expect(todayGames("2026-11-29", IDS, AT).some((g) => g.id === "match-up")).toBe(false);
    expect(game()).toMatchObject({ status: "new", line: "Not started", href: "/match-up/daily" });
    rememberMatchDay(DAY_IN, MATCH_GAME.slice(0, 1));
    expect(game()).toMatchObject({
      status: "going",
      line: "1 of 3 boards, 5 pairs",
      atlas: "3 pairs",
      versus: null,
    });
    finishJoined["match-up"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "10 of 15 pairs",
      atlas: "9 pairs",
      versus: { you: 10, atlas: 9, unit: "pairs", call: "you" },
    });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "match-up")).toBe(true);
  });
});

describe("today's Think like Atlas on Today", () => {
  const DAY_IN = "2026-12-01";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "think-like-atlas")!;
  const fmt = (n: number) => n.toLocaleString("en-US");

  it("reads the pins as they're placed, and calls the game against the right answer", () => {
    // About 1,000 km on the main game's curve.
    expect(ANSWER).toBeGreaterThan(2500);
    expect(ANSWER).toBeLessThan(2600);
    expect(todayGames("2026-11-30", IDS, AT).some((g) => g.id === "think-like-atlas")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/think-like-atlas/daily",
    });
    rememberThinkDay(DAY_IN, THINK_GAME.slice(0, 2));
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 5 photos, 10,000 points",
      atlas: `${fmt(2 * ANSWER)} points`,
      versus: null,
    });
    finishJoined["think-like-atlas"]!(DAY_IN);
    const total = 20000 + ANSWER;
    expect(game()).toMatchObject({
      status: "done",
      line: `${fmt(total)} of 25,000`,
      atlas: `${fmt(5 * ANSWER)} points`,
      versus: { you: total, atlas: 5 * ANSWER, unit: "points", call: "you" },
    });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "think-like-atlas")).toBe(true);
  });
});

describe("today's Photo by photo on Today", () => {
  const DAY_IN = "2026-12-02";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "photo-by-photo")!;

  it("reads the countries as they're named, and calls the game against Atlas's points", () => {
    expect(todayGames("2026-12-01", IDS, AT).some((g) => g.id === "photo-by-photo")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/photo-by-photo/daily",
    });
    rememberPbpDay(DAY_IN, PBP_GAME.slice(0, 2));
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 5 countries, 8 points",
      atlas: "6 points",
      versus: null,
    });
    finishJoined["photo-by-photo"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "16 of 20",
      atlas: "15 points",
      versus: { you: 16, atlas: 15, unit: "points", call: "you" },
    });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "photo-by-photo")).toBe(true);
  });
});

describe("today's Push your luck on Today", () => {
  const DAY_IN = "2026-12-03";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "push-your-luck")!;

  it("reads the photos as they're played, and calls the game against Atlas's points", () => {
    expect(todayGames("2026-12-02", IDS, AT).some((g) => g.id === "push-your-luck")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/push-your-luck/daily",
    });
    rememberLuckDay(DAY_IN, LUCK_GAME.slice(0, 2));
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 5 photos, 6,000 points",
      atlas: "2,000 points",
      versus: null,
    });
    finishJoined["push-your-luck"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "12,000 of 40,000",
      atlas: "5,000 points",
      versus: { you: 12000, atlas: 5000, unit: "points", call: "you" },
    });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "push-your-luck")).toBe(true);
  });
});

describe("today's Second opinion on Today", () => {
  const DAY_IN = "2026-12-04";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "second-opinion")!;

  it("reads the photos as they're played, and calls the game against Atlas's pins", () => {
    expect(todayGames("2026-12-03", IDS, AT).some((g) => g.id === "second-opinion")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/second-opinion/daily",
    });
    // Atlas's pin 2,000 km off on each of the last two photos.
    const off = SECOND_GAME[4]!.atlasScore;
    expect(off).toBeLessThan(5000);
    rememberSecondDay(DAY_IN, SECOND_GAME.slice(0, 2));
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 5 photos, 10,000 points",
      atlas: "10,000 points",
      versus: null,
    });
    finishJoined["second-opinion"]!(DAY_IN);
    const atlas = 15000 + 2 * off;
    expect(game()).toMatchObject({
      status: "done",
      line: "25,000 of 25,000",
      atlas: `${atlas.toLocaleString("en-US")} points`,
      versus: { you: 25000, atlas, unit: "points", call: "you" },
    });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "second-opinion")).toBe(true);
  });
});

describe("today's Same country? on Today", () => {
  const DAY_IN = "2026-12-05";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "same-country")!;

  it("reads the calls as they're made, and calls the game against Atlas's", () => {
    expect(todayGames("2026-12-04", IDS, AT).some((g) => g.id === "same-country")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/same-country/daily",
    });
    // A wrong call on the second pair.
    rememberSameDay(DAY_IN, [SAME_GAME[0], { ...SAME_GAME[1], call: true }]);
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 8 pairs, 1 right",
      atlas: "2 of 2",
      versus: null,
    });
    finishJoined["same-country"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "8 of 8 right",
      atlas: "7 of 8",
      versus: { you: 8, atlas: 7, unit: "right", call: "you" },
    });
  });

  it("sets no score against Atlas's when it sat a pair out", () => {
    rememberSameDay(DAY_IN, [{ ...SAME_GAME[0], atlas: [null, "FR"] }, ...SAME_GAME.slice(1)]);
    expect(game()).toMatchObject({ status: "done", atlas: "6 of 7", versus: null });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "same-country")).toBe(true);
  });
});

describe("today's Find the country on Today", () => {
  const DAY_IN = "2026-12-06";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "find-country")!;

  it("reads the taps as they're made, and sets the game against Atlas's", () => {
    expect(todayGames("2026-12-05", IDS, AT).some((g) => g.id === "find-country")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/find-country/daily",
    });
    // A miss on the second round.
    rememberFindDay(DAY_IN, [FIND_GAME[0], { ...FIND_GAME[1], pick: 2 }]);
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 8 rounds, 1 found",
      atlas: "2 of 2",
      versus: null,
    });
    finishJoined["find-country"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "8 of 8 found",
      atlas: "7 of 8",
      versus: { you: 8, atlas: 7, unit: "found", call: "you" },
    });
  });

  it("sets no score against Atlas's when it sat a round out", () => {
    rememberFindDay(DAY_IN, [{ ...FIND_GAME[0], atlas: [0, 0, 0, 0] }, ...FIND_GAME.slice(1)]);
    expect(game()).toMatchObject({ status: "done", atlas: "6 of 7", versus: null });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "find-country")).toBe(true);
  });
});

describe("today's Next door on Today", () => {
  const DAY_IN = "2026-12-08";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "next-door")!;

  it("reads the taps as they're made, and sets the game against Atlas's", () => {
    expect(todayGames("2026-12-07", IDS, AT).some((g) => g.id === "next-door")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/next-door/daily",
    });
    // A miss on the second round.
    rememberNextDoorDay(DAY_IN, [NEXT_DOOR_GAME[0], { ...NEXT_DOOR_GAME[1], pick: 2 }]);
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 8 rounds, 1 right",
      atlas: "2 of 2",
      versus: null,
    });
    finishJoined["next-door"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "8 of 8 right",
      atlas: "7 of 8",
      versus: { you: 8, atlas: 7, unit: "right", call: "you" },
    });
  });

  it("sets no score against Atlas's when it sat a round out", () => {
    const [first, ...rest] = NEXT_DOOR_GAME;
    rememberNextDoorDay(DAY_IN, [{ ...first, atlas: [null, ...first.atlas.slice(1)] }, ...rest]);
    expect(game()).toMatchObject({ status: "done", atlas: "6 of 7", versus: null });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "next-door")).toBe(true);
  });
});

describe("today's How far to the sea? on Today", () => {
  const DAY_IN = "2026-12-10";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "to-the-sea")!;

  it("reads the calls as they're made, and sets the game against Atlas's", () => {
    expect(todayGames("2026-12-09", IDS, AT).some((g) => g.id === "to-the-sea")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/to-the-sea/daily",
    });
    // A miss on the second photo.
    rememberSeaDay(DAY_IN, [SEA_GAME[0], { ...SEA_GAME[1], picked: "inland" }]);
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 6 photos, 1 right",
      atlas: "2 of 2",
      versus: null,
    });
    finishJoined["to-the-sea"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "6 of 6 right",
      atlas: "5 of 6",
      versus: { you: 6, atlas: 5, unit: "right", call: "you" },
    });
  });

  it("judges the kept calls again, so a stored verdict can't lift the score", () => {
    rememberSeaDay(
      DAY_IN,
      SEA_GAME.map((c) => ({ ...c, km: 900, correct: true }) as SeaDayCall),
    );
    expect(game()).toMatchObject({ status: "done", line: "0 of 6 right" });
  });

  it("sets no score against Atlas's when it didn't pin a photo", () => {
    const [first, ...rest] = SEA_GAME;
    rememberSeaDay(DAY_IN, [{ ...first, atlasKm: null }, ...rest]);
    expect(game()).toMatchObject({ status: "done", atlas: "4 of 5", versus: null });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "to-the-sea")).toBe(true);
  });
});

describe("today's How far from the equator? on Today", () => {
  const DAY_IN = "2026-12-11";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "equator")!;

  it("reads the calls as they're made, and sets the game against Atlas's", () => {
    expect(todayGames("2026-12-10", IDS, AT).some((g) => g.id === "equator")).toBe(false);
    expect(game()).toMatchObject({ status: "new", line: "Not started", href: "/equator/daily" });
    // A miss on the second photo.
    rememberEquatorDay(DAY_IN, [EQUATOR_GAME[0], { ...EQUATOR_GAME[1], picked: "mid" }]);
    expect(game()).toMatchObject({
      status: "going",
      line: "2 of 6 photos, 1 right",
      atlas: "2 of 2",
      versus: null,
    });
    finishJoined.equator!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "6 of 6 right",
      atlas: "5 of 6",
      versus: { you: 6, atlas: 5, unit: "right", call: "you" },
    });
  });

  it("judges the kept calls again, so a stored verdict can't lift the score", () => {
    rememberEquatorDay(
      DAY_IN,
      EQUATOR_GAME.map((c) => ({ ...c, lat: 70, correct: true }) as EquatorDayCall),
    );
    expect(game()).toMatchObject({ status: "done", line: "0 of 6 right" });
  });

  it("sets no score against Atlas's when it didn't pin a photo", () => {
    const [first, ...rest] = EQUATOR_GAME;
    rememberEquatorDay(DAY_IN, [{ ...first, atlasLat: null }, ...rest]);
    expect(game()).toMatchObject({ status: "done", atlas: "4 of 5", versus: null });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "equator")).toBe(true);
  });
});

describe("today's North or south? on Today", () => {
  const DAY_IN = "2026-12-12";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "north-or-south")!;

  it("reads the run from its kept calls, and calls it against Atlas's pins", () => {
    expect(todayGames("2026-12-11", IDS, AT).some((g) => g.id === "north-or-south")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/north-or-south/daily",
    });
    rememberHemiDay(DAY_IN, HEMI_GAME.slice(0, 2), 40);
    expect(game()).toMatchObject({
      status: "going",
      line: "2 photos in a row so far",
      atlas: "1 of 2",
      versus: null,
    });
    // Three right and the miss: four photos, every one pinned by Atlas too.
    finishJoined["north-or-south"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "3 photos in a row",
      atlas: "3 of 4",
      versus: { you: 3, atlas: 3, unit: "right", call: "level" },
    });
  });

  it("finishes a run that called every photo dealt", () => {
    rememberHemiDay(DAY_IN, HEMI_GAME.slice(0, 3), 3);
    expect(game()).toMatchObject({ status: "done", line: "3 photos in a row, every photo" });
  });

  it("judges the kept calls again, so a stored side can't lift the streak", () => {
    rememberHemiDay(DAY_IN, [{ ...HEMI_GAME[0], lat: -48 }], 40);
    expect(game()).toMatchObject({ status: "done", line: "0 photos in a row" });
  });

  it("sets no score against Atlas's when it didn't pin a photo", () => {
    rememberHemiDay(DAY_IN, [{ ...HEMI_GAME[0], atlasLat: null }, ...HEMI_GAME.slice(1)], 40);
    expect(game()).toMatchObject({ status: "done", atlas: "2 of 3", versus: null });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "north-or-south")).toBe(true);
  });
});

describe("today's East or west? on Today", () => {
  const DAY_IN = "2026-12-13";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "east-or-west")!;

  it("reads the run from its kept calls, and calls it against Atlas's pins", () => {
    expect(todayGames("2026-12-12", IDS, AT).some((g) => g.id === "east-or-west")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/east-or-west/daily",
    });
    rememberEwDay(DAY_IN, EW_GAME.slice(0, 2), 40);
    expect(game()).toMatchObject({
      status: "going",
      line: "2 photos in a row so far",
      atlas: "1 of 2",
      versus: null,
    });
    // Three right and the miss: four photos, every one pinned by Atlas too.
    finishJoined["east-or-west"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "3 photos in a row",
      atlas: "3 of 4",
      versus: { you: 3, atlas: 3, unit: "right", call: "level" },
    });
  });

  it("finishes a run that called every photo dealt", () => {
    rememberEwDay(DAY_IN, EW_GAME.slice(0, 3), 3);
    expect(game()).toMatchObject({ status: "done", line: "3 photos in a row, every photo" });
  });

  it("judges the kept calls again, so a stored side can't lift the streak", () => {
    rememberEwDay(DAY_IN, [{ ...EW_GAME[0], lng: 74 }], 40);
    expect(game()).toMatchObject({ status: "done", line: "0 photos in a row" });
  });

  it("sets no score against Atlas's when it didn't pin a photo", () => {
    rememberEwDay(DAY_IN, [{ ...EW_GAME[0], atlasLng: null }, ...EW_GAME.slice(1)], 40);
    expect(game()).toMatchObject({ status: "done", atlas: "2 of 3", versus: null });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "east-or-west")).toBe(true);
  });
});

describe("today's Four corners on Today", () => {
  const DAY_IN = "2026-12-14";
  const AT = new Date(`${DAY_IN}T12:00:00Z`);
  const game = () => todayGames(DAY_IN, IDS, AT).find((g) => g.id === "four-corners")!;

  it("reads the run from its kept calls, and calls it against Atlas's pins", () => {
    expect(todayGames("2026-12-13", IDS, AT).some((g) => g.id === "four-corners")).toBe(false);
    expect(game()).toMatchObject({
      status: "new",
      line: "Not started",
      href: "/four-corners/daily",
    });
    rememberFcDay(DAY_IN, FC_GAME.slice(0, 2), 40);
    expect(game()).toMatchObject({
      status: "going",
      line: "2 photos in a row so far",
      atlas: "1 of 2",
      versus: null,
    });
    // Three right and the miss: four photos, every one pinned by Atlas too.
    finishJoined["four-corners"]!(DAY_IN);
    expect(game()).toMatchObject({
      status: "done",
      line: "3 photos in a row",
      atlas: "3 of 4",
      versus: { you: 3, atlas: 3, unit: "right", call: "level" },
    });
  });

  it("finishes a run that called every photo dealt", () => {
    rememberFcDay(DAY_IN, FC_GAME.slice(0, 3), 3);
    expect(game()).toMatchObject({ status: "done", line: "3 photos in a row, every photo" });
  });

  it("judges the kept calls again, so a stored place can't lift the streak", () => {
    rememberFcDay(DAY_IN, [{ ...FC_GAME[0], lat: -40.7 }], 40);
    expect(game()).toMatchObject({ status: "done", line: "0 photos in a row" });
  });

  it("sets no score against Atlas's when it didn't pin a photo", () => {
    rememberFcDay(DAY_IN, [{ ...FC_GAME[0], atlas: null }, ...FC_GAME.slice(1)], 40);
    expect(game()).toMatchObject({ status: "done", atlas: "2 of 3", versus: null });
  });

  it("has a Beat Atlas game of its own", () => {
    expect(VERSUS_GAMES.some((g) => g.id === "four-corners")).toBe(true);
  });
});

describe("fullDayStreak", () => {
  it("counts days in a row with every game finished, up to today", () => {
    expect(fullDayStreak(tallies(ALL, ALL, ALL, ALL - 1, ALL))).toEqual({
      days: 3,
      orMore: false,
      today: true,
    });
  });

  it("isn't broken by a today that can still be finished, and doesn't count it", () => {
    expect(fullDayStreak(tallies(2, ALL, ALL))).toEqual({ days: 2, orMore: false, today: false });
    expect(fullDayStreak(tallies(0, ALL))).toEqual({ days: 1, orMore: false, today: false });
  });

  it("is broken by a day missed, and six of seven is a miss", () => {
    expect(fullDayStreak(tallies(0, ALL - 1, ALL)).days).toBe(0);
    expect(fullDayStreak(tallies()).days).toBe(0);
  });

  it("says when the run reaches further back than the games keep", () => {
    const every = Array.from({ length: ARCHIVE_DAYS }, () => ALL);
    expect(fullDayStreak(tallies(...every))).toEqual({
      days: ARCHIVE_DAYS,
      orMore: true,
      today: true,
    });
    // The morning after: a day has left the window, but the run hasn't shrunk.
    const morning = fullDayStreak(tallies(0, ...every.slice(1)));
    expect(morning).toMatchObject({ days: ARCHIVE_DAYS - 1, orMore: true, today: false });
    expect(fullDaysWords(morning)).toBe("29+ full days");
  });

  it("words the count", () => {
    expect(fullDaysWords({ days: 1, orMore: false })).toBe("1 full day");
    expect(fullDaysWords({ days: 2, orMore: false })).toBe("2 full days");
  });
});

describe("bestFullDays", () => {
  it("is the longest run of full days kept, whether or not it is the run now", () => {
    expect(bestFullDays(tallies())).toEqual({ days: 0, orMore: false });
    expect(bestFullDays(tallies(ALL, 0, ALL, ALL, ALL, ALL - 1, ALL))).toEqual({
      days: 3,
      orMore: false,
    });
    expect(bestFullDays(tallies(0, ALL, ALL))).toEqual({ days: 2, orMore: false });
  });

  it("says when the run reaches the oldest day kept", () => {
    const older = Array.from({ length: ARCHIVE_DAYS - 3 }, () => ALL);
    expect(bestFullDays(tallies(ALL, 0, 0, ...older))).toEqual({
      days: ARCHIVE_DAYS - 3,
      orMore: true,
    });
  });
});

describe("bestFullDayDates", () => {
  it("lists the days of the best run, newest first", () => {
    expect(bestFullDayDates(tallies(ALL, 0, ALL, ALL, ALL, ALL - 1, ALL))).toEqual([
      daysBefore(DAY, 2),
      daysBefore(DAY, 3),
      daysBefore(DAY, 4),
    ]);
  });

  it("takes the most recent of two runs as long, as bestFullDays counts them", () => {
    const days = bestFullDayDates(tallies(0, ALL, ALL, 0, ALL, ALL));
    expect(days).toEqual([daysBefore(DAY, 1), daysBefore(DAY, 2)]);
    expect(days).toHaveLength(bestFullDays(tallies(0, ALL, ALL, 0, ALL, ALL)).days);
  });

  it("is empty when no day was full", () => {
    expect(bestFullDayDates(tallies(ALL - 1, 0, 3))).toEqual([]);
  });
});

describe("yesterdayWords", () => {
  it("says how much of yesterday was played, or that it was a full day", () => {
    expect(yesterdayWords(tallies(0, ALL))).toBe("Yesterday: a full day.");
    expect(yesterdayWords(tallies(ALL, 2))).toBe(`Yesterday: 2 of ${ALL} played.`);
    expect(yesterdayWords(tallies(ALL, 0))).toBe(`Yesterday: none of ${ALL} played.`);
  });

  it("says nothing when yesterday isn't kept", () => {
    expect(yesterdayWords([])).toBeNull();
  });
});

describe("monthWords", () => {
  const tally = (day: string, done: number, of = 5): DayTally => ({ day, done, of });

  it("counts full days and games finished from the first of the month up to today", () => {
    const tallies = [
      tally("2026-12-03", 2),
      tally("2026-12-02", 5),
      tally("2026-12-01", 5),
      // Last month's days don't count, full or not.
      tally("2026-11-30", 5),
      tally("2026-11-29", 3),
    ];
    expect(monthWords(tallies, "2026-12-03")).toBe(
      "December so far: 2 full days, 12 games finished.",
    );
  });

  it("says one full day and one game in the singular, and no full days yet", () => {
    expect(monthWords([tally("2026-12-02", 1, 1)], "2026-12-02")).toBe(
      "December so far: 1 full day, 1 game finished.",
    );
    expect(monthWords([tally("2026-12-02", 1), tally("2026-12-01", 2)], "2026-12-02")).toBe(
      "December so far: no full days yet, 3 games finished.",
    );
  });

  it("says nothing until a game is finished this month", () => {
    expect(monthWords([tally("2026-12-01", 0), tally("2026-11-30", 5)], "2026-12-01")).toBeNull();
    expect(monthWords([], "2026-12-01")).toBeNull();
  });
});

describe("lastYearWords", () => {
  const call = (c: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call: c });
  const tally = (day: string, done: number, versus?: DayTally["versus"]): DayTally => ({
    day,
    done,
    of: 5,
    versus,
  });

  it("says how last year went over its days kept, in the new year's first week", () => {
    const tallies = [
      // This year's days don't count, nor the year before last.
      tally("2027-01-02", 5, { "further-north": call("you") }),
      tally("2026-12-31", 5, { "further-north": call("you") }),
      tally("2026-07-14", 2, { "further-north": call("atlas") }),
      tally("2026-03-01", 5, { "further-north": call("level") }),
      tally("2026-02-01", 1),
      tally("2025-12-31", 5, { "further-north": call("you") }),
    ];
    const words =
      "2026: 2 full days, 13 games finished. You took 1 day from Atlas, Atlas took 1, 1 level.";
    expect(lastYearWords(tallies, "2027-01-01")).toBe(words);
    expect(lastYearWords(tallies, "2027-01-07")).toBe(words);
  });

  it("leaves Atlas out when no day last year can be called", () => {
    expect(lastYearWords([tally("2026-05-05", 1)], "2027-01-01")).toBe(
      "2026: no full days, 1 game finished.",
    );
  });

  it("says nothing after the year's first week, or when last year had no game finished", () => {
    expect(lastYearWords([tally("2026-12-31", 5)], "2027-01-08")).toBeNull();
    expect(lastYearWords([tally("2026-12-31", 5)], "2027-02-01")).toBeNull();
    expect(lastYearWords([tally("2026-12-31", 0)], "2027-01-01")).toBeNull();
    expect(lastYearWords([], "2027-01-01")).toBeNull();
  });
});

describe("atlasMonths", () => {
  const call = (c: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call: c });
  const tally = (day: string, versus?: DayTally["versus"]): DayTally => ({
    day,
    done: 1,
    of: 5,
    versus,
  });

  it("lists each month kept with a day that can be called, newest first", () => {
    const tallies = [
      tally("2027-01-02", { "further-north": call("atlas") }),
      tally("2026-12-31", { "further-north": call("you") }),
      tally("2026-12-01", { "further-north": call("you"), "which-way": call("atlas") }),
      // A month with no day that can be called is left out.
      tally("2026-11-15"),
      tally("2025-12-05", { "further-north": call("you") }),
    ];
    expect(atlasMonths(tallies)).toEqual([
      { month: "2027-01", you: 0, atlas: 1, level: 0 },
      { month: "2026-12", you: 1, atlas: 0, level: 1 },
      { month: "2025-12", you: 1, atlas: 0, level: 0 },
    ]);
  });

  it("is empty with nothing kept", () => {
    expect(atlasMonths([])).toEqual([]);
    expect(atlasMonths([tally("2026-12-01")])).toEqual([]);
  });

  it("says each month in words, with the year so two Decembers never read the same", () => {
    expect(atlasMonthWords({ month: "2026-12", you: 12, atlas: 9, level: 0 })).toBe(
      "December 2026: you took 12 days, Atlas took 9.",
    );
    expect(atlasMonthWords({ month: "2027-01", you: 1, atlas: 0, level: 2 })).toBe(
      "January 2027: you took 1 day, Atlas took 0, 2 level.",
    );
  });
});

describe("bestAtlasMonth", () => {
  const month = (m: string, you: number, atlas: number, level = 0) => ({
    month: m,
    you,
    atlas,
    level,
  });

  it("picks the widest margin of days taken, not the most days", () => {
    const months = [month("2027-01", 3, 0), month("2026-12", 12, 10), month("2026-11", 6, 7)];
    expect(bestAtlasMonth(months)).toEqual(month("2027-01", 3, 0));
  });

  it("takes the newer month on a tie, whatever order the months come in", () => {
    const older = month("2026-10", 5, 3);
    const newer = month("2026-12", 4, 2, 1);
    expect(bestAtlasMonth([older, newer])).toEqual(newer);
    expect(bestAtlasMonth([newer, older])).toEqual(newer);
  });

  it("is null until a month was won", () => {
    expect(bestAtlasMonth([])).toBeNull();
    expect(bestAtlasMonth([month("2026-12", 4, 4, 2), month("2026-11", 1, 3)])).toBeNull();
  });

  it("says the month in words", () => {
    expect(bestAtlasMonthWords(month("2026-12", 12, 9))).toBe(
      "Your best month against Atlas: December 2026, 12 days to 9.",
    );
    expect(bestAtlasMonthWords(month("2027-01", 1, 0))).toBe(
      "Your best month against Atlas: January 2027, 1 day to 0.",
    );
  });
});

describe("lastMonthWords", () => {
  const tally = (day: string, done: number, of = 5): DayTally => ({ day, done, of });

  it("says how last month ended over its days kept, in this month's first week", () => {
    const tallies = [
      // This month's days don't count.
      tally("2026-12-02", 5),
      tally("2026-11-30", 5),
      tally("2026-11-29", 3),
      tally("2026-11-28", 5),
      // Nor the month before last.
      tally("2026-10-31", 5),
    ];
    expect(lastMonthWords(tallies, "2026-12-02")).toBe("November: 2 full days, 13 games finished.");
    expect(lastMonthWords(tallies, "2026-12-07")).toBe("November: 2 full days, 13 games finished.");
  });

  it("looks back across a new year, and says one game and no full days", () => {
    expect(lastMonthWords([tally("2026-12-31", 1)], "2027-01-01")).toBe(
      "December: no full days, 1 game finished.",
    );
    expect(lastMonthWords([tally("2026-12-31", 1, 1)], "2027-01-03")).toBe(
      "December: 1 full day, 1 game finished.",
    );
  });

  it("says nothing after the first week, or when last month had no game finished", () => {
    expect(lastMonthWords([tally("2026-11-30", 5)], "2026-12-08")).toBeNull();
    expect(
      lastMonthWords([tally("2026-11-30", 0), tally("2026-12-01", 5)], "2026-12-01"),
    ).toBeNull();
    expect(lastMonthWords([], "2026-12-01")).toBeNull();
  });
});

describe("lastMonthAtlasWords", () => {
  const called = (day: string, ...calls: Versus["call"][]): DayTally => ({
    day,
    done: calls.length,
    of: 5,
    versus: Object.fromEntries(
      calls.map((call, i) => [TODAY_GAMES[i].id, { you: 0, atlas: 0, unit: "", call }]),
    ),
  });

  it("says how last month's days went against Atlas, in this month's first week", () => {
    const tallies = [
      // This month's days don't count.
      called("2026-12-01", "atlas"),
      called("2026-11-30", "you", "you", "atlas"),
      called("2026-11-29", "atlas"),
      called("2026-11-28", "you"),
      called("2026-11-27", "level"),
      // A day with nothing that can be called counts for neither side.
      { day: "2026-11-26", done: 2, of: 5 },
      // Nor does the month before.
      called("2026-10-31", "atlas"),
    ];
    expect(lastMonthAtlasWords(tallies, "2026-12-01")).toBe(
      "You took 2 days from Atlas, Atlas took 1, 1 level.",
    );
    expect(lastMonthAtlasWords(tallies, "2026-12-07")).toBe(
      "You took 2 days from Atlas, Atlas took 1, 1 level.",
    );
    expect(lastMonthAtlasWords([called("2026-12-31", "you")], "2027-01-02")).toBe(
      "You took 1 day from Atlas, Atlas took 0.",
    );
  });

  it("is null after the first week, and when no day last month can be called", () => {
    expect(lastMonthAtlasWords([called("2026-11-30", "you")], "2026-12-08")).toBeNull();
    expect(lastMonthAtlasWords([{ day: "2026-11-30", done: 5, of: 5 }], "2026-12-02")).toBeNull();
    expect(lastMonthAtlasWords([called("2026-12-01", "you")], "2026-12-01")).toBeNull();
    expect(lastMonthAtlasWords([], "2026-12-01")).toBeNull();
  });
});

describe("monthAtlasLead", () => {
  const called = (day: string, ...calls: Versus["call"][]): DayTally => ({
    day,
    done: calls.length,
    of: 5,
    versus: Object.fromEntries(
      calls.map((call, i) => [TODAY_GAMES[i].id, { you: 0, atlas: 0, unit: "", call }]),
    ),
  });

  it("says who leads this month by days taken, up to today", () => {
    const tallies = [
      called("2026-12-03", "you"),
      called("2026-12-02", "you", "you", "atlas"),
      called("2026-12-01", "level"),
      // Last month's days, and days after today, don't count.
      called("2026-11-30", "atlas"),
      called("2026-11-29", "atlas"),
    ];
    expect(monthAtlasLead(tallies, "2026-12-03")).toBe("You lead by 2.");
    expect(monthAtlasLead(tallies, "2026-12-02")).toBe("You lead by 1.");
    expect(monthAtlasLead(tallies, "2026-12-01")).toBe("Level so far.");
    expect(
      monthAtlasLead([called("2026-12-02", "atlas"), called("2026-12-01", "atlas")], "2026-12-02"),
    ).toBe("Atlas leads by 2.");
    // One day each is level, whatever the level days.
    expect(
      monthAtlasLead([called("2026-12-02", "atlas"), called("2026-12-01", "you")], "2026-12-02"),
    ).toBe("Level so far.");
  });

  it("is null until a day this month can be called", () => {
    expect(monthAtlasLead([{ day: "2026-12-01", done: 3, of: 5 }], "2026-12-01")).toBeNull();
    expect(monthAtlasLead([called("2026-11-30", "you")], "2026-12-01")).toBeNull();
    expect(monthAtlasLead([], "2026-12-01")).toBeNull();
  });
});

describe("monthLastDayWords", () => {
  const called = (day: string, ...calls: Versus["call"][]): DayTally => ({
    day,
    done: calls.length,
    of: 5,
    versus: Object.fromEntries(
      calls.map((call, i) => [TODAY_GAMES[i].id, { you: 0, atlas: 0, unit: "", call }]),
    ),
  });
  const last = "2026-12-31";

  it("says what the month's last day decides, from the days before it", () => {
    const level = [called("2026-12-02", "atlas"), called("2026-12-01", "you")];
    expect(monthLastDayWords(level, last)).toBe(
      "Last day of December: take it and the month is yours.",
    );
    expect(monthLastDayWords([called("2026-12-05", "you")], last)).toBe(
      "Last day of December: keep Atlas from taking it and the month is yours.",
    );
    expect(monthLastDayWords([called("2026-12-05", "atlas")], last)).toBe(
      "Last day of December: take it and the month ends level.",
    );
    expect(
      monthLastDayWords([called("2026-12-05", "you"), called("2026-12-04", "you")], last),
    ).toBe("Last day of December: the month is yours whatever today brings.");
    expect(
      monthLastDayWords([called("2026-12-05", "atlas"), called("2026-12-04", "atlas")], last),
    ).toBe(
      "Last day of December: Atlas has the month whatever happens, but today is still yours to take.",
    );
  });

  it("leaves today's own result out, since today is what it decides", () => {
    const tallies = [called(last, "atlas", "atlas"), called("2026-12-05", "you")];
    expect(monthLastDayWords(tallies, last)).toBe(
      "Last day of December: keep Atlas from taking it and the month is yours.",
    );
  });

  it("knows each month's last day, February in a leap year too", () => {
    expect(monthLastDayWords([called("2026-11-05", "you")], "2026-11-30")).toMatch(
      /^Last day of November: /,
    );
    expect(monthLastDayWords([called("2028-02-05", "you")], "2028-02-29")).toMatch(
      /^Last day of February: /,
    );
    expect(monthLastDayWords([called("2028-02-05", "you")], "2028-02-28")).toBeNull();
  });

  it("is null on other days, and until an earlier day this month can be called", () => {
    expect(monthLastDayWords([called("2026-12-05", "you")], "2026-12-30")).toBeNull();
    expect(monthLastDayWords([{ day: "2026-12-05", done: 3, of: 5 }], last)).toBeNull();
    expect(monthLastDayWords([called("2026-11-30", "you")], last)).toBeNull();
    expect(monthLastDayWords([called(last, "you")], last)).toBeNull();
    expect(monthLastDayWords([], last)).toBeNull();
  });
});

describe("monthAtlasWords", () => {
  const called = (day: string, ...calls: Versus["call"][]): DayTally => ({
    day,
    done: calls.length,
    of: 5,
    versus: Object.fromEntries(
      calls.map((call, i) => [TODAY_GAMES[i].id, { you: 0, atlas: 0, unit: "", call }]),
    ),
  });

  it("counts this month's days taken by you, by Atlas and level, up to today", () => {
    const tallies = [
      called("2026-12-04", "you", "you", "atlas"),
      called("2026-12-03", "atlas"),
      called("2026-12-02", "you", "atlas"),
      // A day with nothing that can be called counts for neither side.
      { day: "2026-12-01", done: 2, of: 5 },
      // Last month's days don't count.
      called("2026-11-30", "you"),
    ];
    expect(monthAtlasWords(tallies, "2026-12-04")).toBe(
      "Against Atlas: you took 1 day, Atlas took 1, 1 level.",
    );
    expect(monthAtlasWords([called("2026-12-05", "you"), ...tallies], "2026-12-05")).toBe(
      "Against Atlas: you took 2 days, Atlas took 1, 1 level.",
    );
    expect(monthAtlasWords([called("2026-12-02", "atlas")], "2026-12-02")).toBe(
      "Against Atlas: you took 0 days, Atlas took 1.",
    );
  });

  it("says nothing until a day this month can be called", () => {
    expect(monthAtlasWords([{ day: "2026-12-01", done: 3, of: 5 }], "2026-12-01")).toBeNull();
    expect(monthAtlasWords([called("2026-11-30", "you")], "2026-12-01")).toBeNull();
    expect(monthAtlasWords([], "2026-12-01")).toBeNull();
  });
});

describe("monthFullestDay", () => {
  const played = (day: string, done: number): DayTally => ({ day, done, of: 7, versus: {} });

  it("names this month's day with the most games finished, up to today", () => {
    const tallies = [
      played("2026-12-06", 7),
      played("2026-12-05", 2),
      played("2026-12-04", 5),
      played("2026-12-03", 0),
      // Last month's fuller day doesn't count.
      played("2026-11-30", 7),
    ];
    expect(monthFullestDay(tallies, "2026-12-06")).toEqual({ day: "2026-12-06", games: 7 });
    // A day still to come isn't counted.
    expect(monthFullestDay(tallies, "2026-12-05")).toEqual({ day: "2026-12-04", games: 5 });
  });

  it("gives an even count to the latest day", () => {
    const tallies = [played("2026-12-03", 4), played("2026-12-02", 4), played("2026-12-01", 3)];
    expect(monthFullestDay(tallies, "2026-12-03")).toEqual({ day: "2026-12-03", games: 4 });
  });

  it("says nothing on one day played, or while no day has two games", () => {
    expect(monthFullestDay([played("2026-12-02", 6), played("2026-11-30", 7)], "2026-12-02")).toBe(
      null,
    );
    expect(monthFullestDay([played("2026-12-02", 1), played("2026-12-01", 1)], "2026-12-02")).toBe(
      null,
    );
    expect(monthFullestDay([], "2026-12-02")).toBeNull();
  });
});

describe("monthBestAtlasDay", () => {
  const called = (day: string, ...calls: Versus["call"][]): DayTally => ({
    day,
    done: calls.length,
    of: 5,
    versus: Object.fromEntries(
      calls.map((call, i) => [TODAY_GAMES[i].id, { you: 0, atlas: 0, unit: "", call }]),
    ),
  });

  it("names this month's day taken by the widest margin, up to today", () => {
    const tallies = [
      called("2026-12-06", "you", "you", "you", "atlas"),
      called("2026-12-05", "atlas", "atlas"),
      called("2026-12-04", "you", "you", "you", "level"),
      called("2026-12-03", "you"),
      // Last month's wider win doesn't count.
      called("2026-11-30", "you", "you", "you", "you"),
    ];
    expect(monthBestAtlasDay(tallies, "2026-12-06")).toBe("2026-12-04");
    // A day still to come isn't counted.
    expect(monthBestAtlasDay(tallies, "2026-12-03")).toBe("2026-12-03");
  });

  it("breaks an even margin by games won, then by the latest day", () => {
    expect(
      monthBestAtlasDay(
        [called("2026-12-03", "you"), called("2026-12-02", "you", "you", "atlas")],
        "2026-12-03",
      ),
    ).toBe("2026-12-02");
    expect(
      monthBestAtlasDay([called("2026-12-03", "you"), called("2026-12-02", "you")], "2026-12-03"),
    ).toBe("2026-12-03");
  });

  it("is null until you take a day this month", () => {
    expect(
      monthBestAtlasDay(
        [called("2026-12-02", "atlas"), called("2026-12-01", "level")],
        "2026-12-02",
      ),
    ).toBeNull();
    expect(monthBestAtlasDay([{ day: "2026-12-01", done: 2, of: 5 }], "2026-12-01")).toBeNull();
    expect(monthBestAtlasDay([], "2026-12-01")).toBeNull();
  });
});

describe("dayNextGame", () => {
  const day = (done: readonly TodayGameId[], on = DAY): DayTally => ({
    day: on,
    done: done.length,
    of: todayGames(on, IDS, NOW).length,
    finished: done,
  });

  it("leads to the first game dealt and not yet finished, in Today's order", () => {
    expect(dayNextGame(day([]))?.id).toBe("daily-five");
    expect(dayNextGame(day(["daily-five", "odd-one-out"]))?.id).toBe("further-north");
  });

  it("skips a game not yet dealt that day", () => {
    const dealt = todayGames(DAY, IDS, NOW).map((g) => g.id);
    const next = dayNextGame(day(dealt.slice(0, -1)));
    expect(next?.id).toBe(dealt[dealt.length - 1]);
    expect(dealt).toContain(next?.id);
  });

  it("has nothing to lead to once every game is finished", () => {
    expect(dayNextGame(day(todayGames(DAY, IDS, NOW).map((g) => g.id)))).toBeNull();
  });
});

describe("dayPlayedWords", () => {
  const day = (done: readonly TodayGameId[], on = DAY): DayTally => ({
    day: on,
    done: done.length,
    of: todayGames(on, IDS, NOW).length,
    finished: done,
  });

  it("names the games played on a day where fewer were played than missed", () => {
    expect(dayPlayedWords(day(["further-north"]))).toBe("Played: Further North.");
    expect(dayPlayedWords(day(["further-north", "odd-one-out", "which-way"]))).toBe(
      "Played: Further North, Odd one out and Which way?.",
    );
  });

  it("names the games missed once most were played, among those dealt that day", () => {
    const dealt = todayGames(DAY, IDS, NOW).map((g) => g.id);
    expect(dayPlayedWords(day(dealt.filter((id) => id !== "which-way")))).toBe(
      "Missed: Which way?.",
    );
    // A game that joined Today later was never missed on a day before it.
    const later = TODAY_GAMES.find((g) => g.since && g.since > DAY);
    expect(later).toBeDefined();
    expect(dayPlayedWords(day(dealt.slice(1)))).not.toContain(later!.name);
  });

  it("calls today's unplayed games still to play, not missed, while the day lasts", () => {
    const dealt = todayGames(DAY, IDS, NOW).map((g) => g.id);
    const most = day(dealt.filter((id) => id !== "which-way"));
    expect(dayPlayedWords(most, true)).toBe("Still to play: Which way?.");
    // Fewer played than left: the played ones are named, the same on any day.
    expect(dayPlayedWords(day(["further-north"]), true)).toBe("Played: Further North.");
  });

  it("says nothing of a day with none or every game played", () => {
    const dealt = todayGames(DAY, IDS, NOW).map((g) => g.id);
    expect(dayPlayedWords(day([]))).toBeNull();
    expect(dayPlayedWords(day(dealt))).toBeNull();
  });
});

describe("dayVersusWords", () => {
  const v = (call: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call });
  const day = (versus: DayTally["versus"]): DayTally => ({ day: DAY, done: 5, of: 23, versus });

  it("counts the games beaten among those that can be called", () => {
    expect(
      dayVersusWords(
        day({
          "further-north": v("you"),
          "which-way": v("you"),
          "odd-one-out": v("atlas"),
          "same-country": v("you"),
          "find-country": v("atlas"),
        }),
      ),
    ).toBe("You beat Atlas at 3 of 5.");
    expect(dayVersusWords(day({ "which-way": v("atlas") }))).toBe("You beat Atlas at 0 of 1.");
  });

  it("names the games left level", () => {
    expect(dayVersusWords(day({ "which-way": v("level"), "odd-one-out": v("you") }))).toBe(
      "You beat Atlas at 1 of 2, level at 1.",
    );
  });

  it("says nothing of a day with no game that can be called", () => {
    expect(dayVersusWords(day({}))).toBeNull();
    expect(dayVersusWords(day(undefined))).toBeNull();
  });
});

describe("dayWinsWords", () => {
  const v = (call: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call });
  const day = (versus: DayTally["versus"]): DayTally => ({ day: DAY, done: 5, of: 23, versus });

  it("names the games won in Today's order, not the ones lost or level", () => {
    expect(
      dayWinsWords(
        day({ "which-way": v("you"), "odd-one-out": v("atlas"), "further-north": v("you") }),
      ),
    ).toBe("Beat Atlas at: Further North · Which way?");
    expect(dayWinsWords(day({ "odd-one-out": v("you"), "which-way": v("level") }))).toBe(
      "Beat Atlas at: Odd one out",
    );
  });

  it("names three games and counts the rest", () => {
    const won = TODAY_GAMES.slice(0, 5).map((g) => [g.id, v("you")]);
    const names = TODAY_GAMES.slice(0, 3).map((g) => g.name);
    expect(dayWinsWords(day(Object.fromEntries(won)))).toBe(
      `Beat Atlas at: ${names.join(" · ")} · 2 more`,
    );
  });

  it("says nothing of a day with no game won", () => {
    expect(dayWinsWords(day({ "which-way": v("atlas"), "odd-one-out": v("level") }))).toBeNull();
    expect(dayWinsWords(day(undefined))).toBeNull();
  });
});

describe("dayLossesWords", () => {
  const v = (call: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call });
  const day = (versus: DayTally["versus"]): DayTally => ({ day: DAY, done: 5, of: 23, versus });

  it("names the games Atlas won in Today's order, not the ones you won or left level", () => {
    expect(
      dayLossesWords(
        day({ "which-way": v("atlas"), "odd-one-out": v("you"), "further-north": v("atlas") }),
      ),
    ).toBe("Atlas beat you at: Further North · Which way?");
    expect(dayLossesWords(day({ "odd-one-out": v("atlas"), "which-way": v("level") }))).toBe(
      "Atlas beat you at: Odd one out",
    );
  });

  it("names three games and counts the rest", () => {
    const lost = TODAY_GAMES.slice(0, 4).map((g) => [g.id, v("atlas")]);
    const names = TODAY_GAMES.slice(0, 3).map((g) => g.name);
    expect(dayLossesWords(day(Object.fromEntries(lost)))).toBe(
      `Atlas beat you at: ${names.join(" · ")} · 1 more`,
    );
  });

  it("says nothing of a day Atlas won no game on", () => {
    expect(dayLossesWords(day({ "which-way": v("you"), "odd-one-out": v("level") }))).toBeNull();
    expect(dayLossesWords(day(undefined))).toBeNull();
  });
});

describe("monthBestGame", () => {
  const v = (call: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call });
  const on = (day: string, versus: DayTally["versus"]): DayTally => ({
    day,
    done: 5,
    of: 23,
    versus,
  });
  const name = (t: { game: { name: string }; wins: number } | null) =>
    t && `${t.game.name} ${t.wins}`;

  it("names the game won on the most days this month, up to today", () => {
    const tallies = [
      on("2026-11-01", { "which-way": v("you"), "further-north": v("you") }),
      on("2026-11-02", { "which-way": v("you"), "further-north": v("atlas") }),
      on("2026-11-03", { "further-north": v("level") }),
      on("2026-11-05", { "further-north": v("you") }),
    ];
    expect(name(monthBestGame(tallies, "2026-11-04"))).toBe("Which way? 2");
  });

  it("gives a tie to the earlier game in Today's order", () => {
    const tallies = [on("2026-11-01", { "which-way": v("you"), "further-north": v("you") })];
    expect(name(monthBestGame(tallies, "2026-11-02"))).toBe("Further North 1");
  });

  it("leaves out other months, and says nothing until a game is won", () => {
    expect(monthBestGame([on("2026-10-31", { "which-way": v("you") })], "2026-11-02")).toBeNull();
    expect(monthBestGame([on("2026-11-01", { "which-way": v("atlas") })], "2026-11-02")).toBeNull();
    expect(monthBestGame([on("2026-11-01", undefined)], "2026-11-02")).toBeNull();
  });
});

describe("lastMonthBestGame", () => {
  const v = (call: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call });
  const on = (day: string, versus: DayTally["versus"]): DayTally => ({
    day,
    done: 5,
    of: 23,
    versus,
  });
  const name = (t: { game: { name: string }; wins: number; month: string } | null) =>
    t && `${t.month}: ${t.game.name} ${t.wins}`;

  it("names last month's game won on the most days, in the new month's first week", () => {
    const tallies = [
      on("2026-12-02", { "which-way": v("you"), "further-north": v("you") }),
      on("2026-12-30", { "which-way": v("you"), "further-north": v("atlas") }),
      on("2027-01-01", { "further-north": v("you") }),
      on("2027-01-02", { "further-north": v("you") }),
    ];
    expect(name(lastMonthBestGame(tallies, "2027-01-03"))).toBe("December: Which way? 2");
    expect(name(lastMonthBestGame(tallies, "2027-01-07"))).toBe("December: Which way? 2");
  });

  it("gives a tie to the earlier game in Today's order", () => {
    const tallies = [on("2026-11-30", { "which-way": v("you"), "further-north": v("you") })];
    expect(name(lastMonthBestGame(tallies, "2026-12-01"))).toBe("November: Further North 1");
  });

  it("says nothing after the first week, or when last month won no game", () => {
    const won = [on("2026-11-30", { "which-way": v("you") })];
    expect(lastMonthBestGame(won, "2026-12-08")).toBeNull();
    expect(
      lastMonthBestGame([on("2026-11-30", { "which-way": v("atlas") })], "2026-12-02"),
    ).toBeNull();
    expect(
      lastMonthBestGame([on("2026-12-01", { "which-way": v("you") })], "2026-12-02"),
    ).toBeNull();
  });
});

describe("lastMonthWorstGame", () => {
  const v = (call: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call });
  const on = (day: string, versus: DayTally["versus"]): DayTally => ({
    day,
    done: 5,
    of: 23,
    versus,
  });
  const name = (t: { game: { name: string }; wins: number; month: string } | null) =>
    t && `${t.month}: ${t.game.name} ${t.wins}`;

  it("names last month's game Atlas won on the most days, in the new month's first week", () => {
    const tallies = [
      on("2026-12-02", { "which-way": v("atlas"), "further-north": v("you") }),
      on("2026-12-30", { "which-way": v("atlas"), "further-north": v("atlas") }),
      on("2027-01-01", { "further-north": v("atlas") }),
      on("2027-01-02", { "further-north": v("atlas") }),
    ];
    expect(name(lastMonthWorstGame(tallies, "2027-01-03"))).toBe("December: Which way? 2");
  });

  it("gives a tie to the earlier game in Today's order", () => {
    const tallies = [on("2026-11-30", { "which-way": v("atlas"), "further-north": v("atlas") })];
    expect(name(lastMonthWorstGame(tallies, "2026-12-01"))).toBe("November: Further North 1");
  });

  it("says nothing after the first week, or when Atlas won no game last month", () => {
    const lost = [on("2026-11-30", { "which-way": v("atlas") })];
    expect(lastMonthWorstGame(lost, "2026-12-08")).toBeNull();
    expect(
      lastMonthWorstGame([on("2026-11-30", { "which-way": v("you") })], "2026-12-02"),
    ).toBeNull();
    expect(
      lastMonthWorstGame([on("2026-12-01", { "which-way": v("atlas") })], "2026-12-02"),
    ).toBeNull();
  });
});

describe("monthGameScores", () => {
  const v = (call: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call });
  const on = (day: string, versus: DayTally["versus"]): DayTally => ({
    day,
    done: 5,
    of: 23,
    versus,
  });

  it("counts each game's days this month for you and for Atlas, up to today", () => {
    const tallies = [
      on("2026-10-31", { "which-way": v("you") }),
      on("2026-11-01", { "which-way": v("atlas"), "further-north": v("you") }),
      on("2026-11-02", { "which-way": v("you"), "further-north": v("you") }),
      on("2026-11-03", { "which-way": v("atlas") }),
      on("2026-11-04", { "which-way": v("you") }),
    ];
    expect(monthGameScores(tallies, "2026-11-03")).toEqual({
      "which-way": { you: 1, atlas: 2 },
      "further-north": { you: 2, atlas: 0 },
    });
  });

  it("counts a level day for neither, but still shows the game", () => {
    const tallies = [on("2026-11-01", { "which-way": v("level") })];
    expect(monthGameScores(tallies, "2026-11-01")).toEqual({ "which-way": { you: 0, atlas: 0 } });
  });

  it("shows no game until a day of it this month can be called", () => {
    expect(monthGameScores([on("2026-11-01", undefined)], "2026-11-01")).toEqual({});
    expect(monthGameScores([], "2026-11-01")).toEqual({});
  });

  it("says the score in words, you first", () => {
    expect(monthGameScoreWords({ you: 4, atlas: 2 })).toBe("This month: you 4, Atlas 2");
  });
});

describe("monthWorstGame", () => {
  const v = (call: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call });
  const on = (day: string, versus: DayTally["versus"]): DayTally => ({
    day,
    done: 5,
    of: 23,
    versus,
  });
  const name = (t: { game: { name: string }; wins: number } | null) =>
    t && `${t.game.name} ${t.wins}`;

  it("names the game Atlas won on the most days this month, up to today", () => {
    const tallies = [
      on("2026-11-01", { "which-way": v("atlas"), "further-north": v("you") }),
      on("2026-11-02", { "which-way": v("atlas"), "further-north": v("atlas") }),
      on("2026-11-03", { "further-north": v("level") }),
      on("2026-11-05", { "further-north": v("atlas") }),
    ];
    expect(name(monthWorstGame(tallies, "2026-11-04"))).toBe("Which way? 2");
  });

  it("gives a tie to the earlier game in Today's order", () => {
    const tallies = [on("2026-11-01", { "which-way": v("atlas"), "further-north": v("atlas") })];
    expect(name(monthWorstGame(tallies, "2026-11-02"))).toBe("Further North 1");
  });

  it("leaves out other months, and says nothing until Atlas wins a game", () => {
    expect(
      monthWorstGame([on("2026-10-31", { "which-way": v("atlas") })], "2026-11-02"),
    ).toBeNull();
    expect(monthWorstGame([on("2026-11-01", { "which-way": v("you") })], "2026-11-02")).toBeNull();
    expect(monthWorstGame([on("2026-11-01", undefined)], "2026-11-02")).toBeNull();
  });
});

describe("dayAtlasCall", () => {
  const v = (call: "you" | "atlas" | "level") => ({ you: 1, atlas: 1, unit: "right", call });
  const day = (versus: DayTally["versus"]): DayTally => ({ day: DAY, done: 5, of: 23, versus });

  it("gives you the day when you beat Atlas at more games than it beat you", () => {
    expect(
      dayAtlasCall(
        day({ "further-north": v("you"), "which-way": v("you"), "odd-one-out": v("atlas") }),
      ),
    ).toBe("you");
    // Games left level don't count for either side.
    expect(dayAtlasCall(day({ "which-way": v("level"), "odd-one-out": v("you") }))).toBe("you");
  });

  it("gives Atlas the day it won more of, and calls an even day level", () => {
    expect(dayAtlasCall(day({ "which-way": v("atlas"), "odd-one-out": v("level") }))).toBe("atlas");
    expect(dayAtlasCall(day({ "which-way": v("atlas"), "odd-one-out": v("you") }))).toBe("level");
    expect(dayAtlasCall(day({ "which-way": v("level") }))).toBe("level");
  });

  it("calls nothing on a day with no game that can be called", () => {
    expect(dayAtlasCall(day({}))).toBeNull();
    expect(dayAtlasCall(day(undefined))).toBeNull();
  });
});

describe("calendarWeeks", () => {
  // DAY, 2026-11-03, is a Tuesday.
  it("runs Monday to Sunday, oldest first, leaving the days to come empty", () => {
    const weeks = calendarWeeks(tallies(ALL));
    expect(weeks).toHaveLength(CALENDAR_WEEKS);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0][0]?.day).toBe("2026-10-12");
    expect(new Date("2026-10-12T12:00:00Z").getUTCDay()).toBe(1);
    expect(weeks[3].map((d) => d?.day ?? null)).toEqual([
      "2026-11-02",
      DAY,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it.each([
    ["2026-11-01", 0], // A Sunday, the week's last day.
    ["2026-11-02", 6], // A Monday, the week's first.
  ])("fills whole weeks ending on %s", (day, toCome) => {
    const cells = calendarWeeks([{ day, done: 0, of: ALL }, ...tallies().slice(0, 29)]).flat();
    expect(cells.filter((c) => c === null)).toHaveLength(toCome);
    expect(cells).toHaveLength(CALENDAR_WEEKS * 7);
  });
});

describe("todayShare", () => {
  it("adds the run of full days once today is one of two or more", () => {
    const games = todayGames(DAY, IDS, NOW);
    const line = (done: number[]) => todayShare(DAY, games, HREF, fullDayStreak(tallies(...done)));
    expect(line([ALL, ALL, ALL])).toContain("🔥 3 full days in a row\n");
    expect(line([ALL])).not.toContain("🔥");
    expect(line([1, ALL, ALL])).not.toContain("🔥");
  });

  it("carries who leads the month against Atlas, once a day of it can be called", () => {
    rememberFarDay(DAY, { results: [1, 2, 3, 4, 5].map(() => pair(700)) });
    const games = todayGames(DAY, IDS, NOW);
    const share = (lead: string | null) => todayShare(DAY, games, HREF, undefined, lead);
    expect(share("You lead by 2.")).toContain(
      "🤖 You took the day from Atlas, 1–0\n🗓️ November against Atlas: you lead by 2.\n",
    );
    expect(share("Atlas leads by 1.")).toContain("🗓️ November against Atlas: Atlas leads by 1.");
    expect(share("Level so far.")).toContain("🗓️ November against Atlas: level so far.");
    expect(share(null)).not.toContain("🗓️");
    // Still counts only: the whole message is scores and counts, with no place or photo in it.
    expect(share("You lead by 2.")).toBe(
      [
        "Whereabout · Today · 2026-11-03",
        "1 of 7 daily games",
        "📏 How far apart?: 3,500 of 5,000",
        "🤖 You took the day from Atlas, 1–0",
        "🗓️ November against Atlas: you lead by 2.",
        "https://example.test/whereabout/today/",
      ].join("\n"),
    );
  });

  it("carries a run of days taken from Atlas once today makes it two or more", () => {
    rememberFarDay(DAY, { results: [1, 2, 3, 4, 5].map(() => pair(700)) });
    const games = todayGames(DAY, IDS, NOW);
    const share = (run: { days: number; orMore: boolean; today: boolean }) =>
      todayShare(DAY, games, HREF, undefined, "You lead by 2.", run);
    expect(share({ days: 3, orMore: false, today: true })).toContain(
      "🗓️ November against Atlas: you lead by 2.\n⚔️ 3 days in a row taken from Atlas\n",
    );
    expect(share({ days: 30, orMore: true, today: true })).toContain(
      "⚔️ 30+ days in a row taken from Atlas\n",
    );
    // A run waiting on today, or a single day, is not shared.
    expect(share({ days: 3, orMore: false, today: false })).not.toContain("⚔️");
    expect(share({ days: 1, orMore: false, today: true })).not.toContain("⚔️");
    // Still counts only: the whole message is scores and counts, with no place or photo in it.
    expect(share({ days: 2, orMore: false, today: true })).toBe(
      [
        "Whereabout · Today · 2026-11-03",
        "1 of 7 daily games",
        "📏 How far apart?: 3,500 of 5,000",
        "🤖 You took the day from Atlas, 1–0",
        "🗓️ November against Atlas: you lead by 2.",
        "⚔️ 2 days in a row taken from Atlas",
        "https://example.test/whereabout/today/",
      ].join("\n"),
    );
  });

  it("names the month's best game against Atlas with its wins, and nothing more", () => {
    rememberFarDay(DAY, { results: [1, 2, 3, 4, 5].map(() => pair(700)) });
    const games = todayGames(DAY, IDS, NOW);
    const v = (call: "you" | "atlas") => ({ you: 1, atlas: 1, unit: "right", call });
    const month: DayTally[] = [
      { day: "2026-11-01", done: 5, of: 23, versus: { "which-way": v("you") } },
      { day: "2026-11-02", done: 5, of: 23, versus: { "which-way": v("you") } },
      { day: "2026-11-03", done: 5, of: 23, versus: { "further-north": v("you") } },
    ];
    const share = (best: ReturnType<typeof monthBestGame>) =>
      todayShare(DAY, games, HREF, undefined, "You lead by 3.", undefined, best);
    expect(share(monthBestGame(month, DAY))).toContain(
      "🗓️ November against Atlas: you lead by 3.\n🏅 Best game against Atlas in November: Which way?, 2 wins\n",
    );
    expect(share(monthBestGame(month.slice(2), DAY))).toContain(
      "🏅 Best game against Atlas in November: Further North, 1 win\n",
    );
    expect(share(null)).not.toContain("🏅");
    // Scores, counts and a game's name only: no place, photo or link but the page's own.
    expect(share(monthBestGame(month, DAY))).toBe(
      [
        "Whereabout · Today · 2026-11-03",
        "1 of 7 daily games",
        "📏 How far apart?: 3,500 of 5,000",
        "🤖 You took the day from Atlas, 1–0",
        "🗓️ November against Atlas: you lead by 3.",
        "🏅 Best game against Atlas in November: Which way?, 2 wins",
        "https://example.test/whereabout/today/",
      ].join("\n"),
    );
  });

  it("gathers finished games only, with the page's clean address", () => {
    rememberNorthDay(DAY, { streak: 6, atlasRight: 3, atlasPlayed: 4, ended: "miss" });
    rememberFarDay(DAY, { results: [1, 2, 3, 4, 5].map(() => pair(700)) });
    rememberOddDay(DAY, { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: null });
    expect(todayShare(DAY, todayGames(DAY, IDS, NOW), HREF)).toBe(
      [
        "Whereabout · Today · 2026-11-03",
        "2 of 7 daily games",
        "⬆️ Further North: 6 pairs in a row",
        "📏 How far apart?: 3,500 of 5,000",
        "🤖 You took the day from Atlas, 1–0",
        "https://example.test/whereabout/today/",
      ].join("\n"),
    );
  });
});

describe("Atlas's day", () => {
  const DAY_AFTER = "2026-11-08";
  const AT = new Date(`${DAY_AFTER}T12:00:00Z`);
  const games = () => todayGames(DAY_AFTER, IDS, AT);
  const game = (id: TodayGameId) => games().find((g) => g.id === id)!;

  it("calls a streak game only when Atlas played every photo you were shown", () => {
    // Shown three right and the miss: four photos.
    rememberNorthDay(DAY_AFTER, { streak: 3, atlasRight: 4, atlasPlayed: 4, ended: "miss" });
    expect(game("further-north").versus).toEqual({
      you: 3,
      atlas: 4,
      unit: "right",
      call: "atlas",
    });
    rememberNorthDay(DAY_AFTER, { streak: 3, atlasRight: 1, atlasPlayed: 3, ended: "miss" });
    expect(game("further-north").versus).toBeNull();
    // A cleared run has no miss to count.
    rememberWayDay(DAY_AFTER, { streak: 5, atlasRight: 5, atlasPlayed: 5, ended: "cleared" });
    expect(game("which-way").versus).toMatchObject({ you: 5, atlas: 5, call: "level" });
    // A run still going has no call yet.
    rememberOddDay(DAY_AFTER, { streak: 2, atlasRight: 2, atlasPlayed: 2, ended: null });
    expect(game("odd-one-out").versus).toBeNull();
  });

  it("calls the points games only over a whole game Atlas played", () => {
    rememberFarDay(DAY_AFTER, { results: [1, 2, 3, 4, 5].map(() => pair(700)) });
    expect(game("how-far").versus).toEqual({
      you: 3500,
      atlas: 2500,
      unit: "points",
      call: "you",
    });
    const sitOut = [1, 2, 3, 4, 5].map((i) => pair(700, i === 3 ? null : 900));
    rememberFarDay(DAY_AFTER, { results: sitOut });
    expect(game("how-far").versus).toBeNull();

    const truth = { lng: 0, lat: 1 };
    const hot = (atlas: boolean) =>
      hotRound("a", [hotPin({ lng: 0, lat: 0 }, truth, true)], atlas ? hotAtlas(0, true) : null);
    rememberHotDay(DAY_AFTER, { results: [1, 2, 3, 4, 5].map(() => hot(true)), pins: [] });
    expect(game("hot-cold").versus?.call).toBe("atlas");
    rememberHotDay(DAY_AFTER, { results: [1, 2, 3, 4, 5].map((i) => hot(i > 1)), pins: [] });
    expect(game("hot-cold").versus).toBeNull();

    finishJoined["line-up"]!(DAY_AFTER);
    expect(game("line-up").versus).toEqual({ you: 10, atlas: 5, unit: "in place", call: "you" });
    finishJoined["close-up"]!(DAY_AFTER);
    expect(game("close-up").versus).toEqual({ you: 10, atlas: 10, unit: "points", call: "level" });
  });

  it("never calls the Daily Five, whose score against Atlas isn't kept", () => {
    finishAll(DAY_AFTER);
    expect(game("daily-five")).toMatchObject({ status: "done", versus: null });
    expect(atlasDay(games()).uncalled.map((g) => g.id)).toContain("daily-five");
  });

  it("counts the games each side took, and who took the day", () => {
    expect(atlasDay(games())).toMatchObject({ called: [], call: null });
    expect(atlasDayWords(atlasDay(games()))).toBeNull();

    // Further North: Atlas 2 to your 1 on two pairs; Line them up: you 10 to Atlas's 5.
    rememberNorthDay(DAY_AFTER, { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" });
    finishJoined["line-up"]!(DAY_AFTER);
    let day = atlasDay(games());
    expect(day).toMatchObject({ you: 1, atlas: 1, level: 0, call: "level" });
    expect(atlasDayWords(day)).toBe("Level with Atlas, 1–1");

    finishJoined["close-up"]!(DAY_AFTER);
    rememberFarDay(DAY_AFTER, { results: [1, 2, 3, 4, 5].map(() => pair(100)) });
    day = atlasDay(games());
    expect(day.called.map((g) => g.id)).toEqual([
      "further-north",
      "how-far",
      "line-up",
      "close-up",
    ]);
    expect(day).toMatchObject({ you: 1, atlas: 2, level: 1, call: "atlas" });
    expect(atlasDayWords(day)).toBe("Atlas took the day, 2–1, 1 level");

    // A game Atlas sat part of out is finished but uncalled.
    rememberNameDay(DAY_AFTER, { streak: 6, atlasRight: 1, atlasPlayed: 2, ended: "miss" });
    expect(atlasDay(games()).uncalled.map((g) => g.id)).toEqual(["name-country"]);
  });

  it("says who took the day in the share, after the games", () => {
    rememberWayDay(DAY_AFTER, { streak: 4, atlasRight: 2, atlasPlayed: 5, ended: "miss" });
    expect(todayShare(DAY_AFTER, games(), HREF)).toContain(
      "🧭 Which way?: 4 stops in a row\n🤖 You took the day from Atlas, 1–0\nhttps://",
    );
    rememberWayDay(DAY_AFTER, { streak: 4, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    expect(todayShare(DAY_AFTER, games(), HREF)).not.toContain("🤖");
  });
});

describe("monthBestAtlasRun", () => {
  const called = (day: string, call: Versus["call"]): DayTally => ({
    day,
    done: 1,
    of: 5,
    versus: { [TODAY_GAMES[0].id]: { you: 0, atlas: 0, unit: "", call } },
  });
  const days = (...calls: Versus["call"][]) =>
    calls.map((call, i) => called(`2026-12-${String(calls.length - i).padStart(2, "0")}`, call));

  it("names the month's longest run with its first day, when longer than the run now", () => {
    // Newest first: December 6 back to December 1.
    const tallies = days("you", "atlas", "you", "you", "you", "atlas");
    expect(monthBestAtlasRun(tallies, "2026-12-06")).toEqual({ first: "2026-12-02", days: 3 });
  });

  it("says nothing while the run now is as long, or the best is a single day", () => {
    expect(monthBestAtlasRun(days("you", "you", "atlas", "you", "you"), "2026-12-05")).toBeNull();
    expect(monthBestAtlasRun(days("atlas", "you", "atlas", "you"), "2026-12-04")).toBeNull();
    expect(monthBestAtlasRun([], "2026-12-04")).toBeNull();
  });

  it("gives a tie to the latest run, and counts this month's days only", () => {
    const tallies = days("atlas", "atlas", "you", "you", "level", "you", "you");
    expect(monthBestAtlasRun(tallies, "2026-12-07")).toEqual({ first: "2026-12-04", days: 2 });
    // The run of December 1–2 began in November, but only its days this month count.
    const across = [
      called("2026-12-04", "atlas"),
      called("2026-12-03", "atlas"),
      called("2026-12-02", "you"),
      called("2026-12-01", "you"),
      called("2026-11-30", "you"),
    ];
    expect(monthBestAtlasRun(across, "2026-12-04")).toEqual({ first: "2026-12-01", days: 2 });
  });
});

describe("atlasDayRun and atlasRunWords", () => {
  const called = (day: string, ...calls: Versus["call"][]): DayTally => ({
    day,
    done: calls.length,
    of: 5,
    versus: Object.fromEntries(
      calls.map((call, i) => [TODAY_GAMES[i].id, { you: 0, atlas: 0, unit: "", call }]),
    ),
  });

  it("counts the days in a row taken from Atlas, today's once it is taken", () => {
    const tallies = [
      called("2026-12-04", "you", "you", "atlas"),
      called("2026-12-03", "you"),
      called("2026-12-02", "you"),
      called("2026-12-01", "atlas"),
      called("2026-11-30", "you"),
    ];
    expect(atlasDayRun(tallies)).toEqual({ days: 3, orMore: false, today: true });
    expect(atlasRunWords(atlasDayRun(tallies))).toBe("3 days in a row taken from Atlas.");
  });

  it("keeps the run open while today isn't taken yet, and asks for today", () => {
    for (const today of [called("2026-12-04"), called("2026-12-04", "level")]) {
      const tallies = [today, called("2026-12-03", "you"), called("2026-12-02", "you")];
      expect(atlasDayRun(tallies)).toEqual({ days: 2, orMore: false, today: false });
      expect(atlasRunWords(atlasDayRun(tallies))).toBe(
        "2 days in a row taken from Atlas. Take today to make it 3.",
      );
    }
  });

  it("says nothing under two days, or once a day between is lost or level", () => {
    expect(atlasRunWords(atlasDayRun([called("2026-12-04", "you")]))).toBeNull();
    expect(
      atlasRunWords(
        atlasDayRun([
          called("2026-12-04", "you"),
          called("2026-12-03", "level"),
          called("2026-12-02", "you"),
        ]),
      ),
    ).toBeNull();
    expect(atlasRunWords(atlasDayRun([]))).toBeNull();
  });

  it("says a run reaching the oldest day kept may be longer", () => {
    expect(atlasRunWords({ days: 30, orMore: true, today: false })).toBe(
      "30+ days in a row taken from Atlas.",
    );
  });
});

describe("atlasRunAgainstWords", () => {
  const called = (day: string, ...calls: Versus["call"][]): DayTally => ({
    day,
    done: calls.length,
    of: 5,
    versus: Object.fromEntries(
      calls.map((call, i) => [TODAY_GAMES[i].id, { you: 0, atlas: 0, unit: "", call }]),
    ),
  });

  it("says when Atlas took the last days in a row, today's included while it holds it", () => {
    const back = [called("2026-12-03", "atlas"), called("2026-12-02", "atlas", "you", "atlas")];
    const words = "Atlas has taken 2 days in a row. Take today back.";
    expect(atlasRunAgainstWords([called("2026-12-04"), ...back])).toBe(words);
    expect(atlasRunAgainstWords([called("2026-12-04", "level"), ...back])).toBe(words);
    expect(atlasRunAgainstWords([called("2026-12-04", "atlas"), ...back])).toBe(
      "Atlas has taken 3 days in a row. Take today back.",
    );
  });

  it("says nothing once today is yours, or under two days", () => {
    const back = [called("2026-12-03", "atlas"), called("2026-12-02", "atlas")];
    expect(atlasRunAgainstWords([called("2026-12-04", "you"), ...back])).toBeNull();
    expect(
      atlasRunAgainstWords([
        called("2026-12-04"),
        called("2026-12-03", "atlas"),
        called("2026-12-02", "level"),
      ]),
    ).toBeNull();
    expect(atlasRunAgainstWords([])).toBeNull();
  });
});
