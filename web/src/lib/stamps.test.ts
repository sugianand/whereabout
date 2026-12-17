import { beforeEach, describe, expect, it } from "vitest";

import {
  BEST_BULLSEYE_KEY,
  BEST_TIGHT_KEY,
  settleBet,
  type BullseyeRound,
} from "@/lib/game/bullseye";
import {
  addRound,
  emptyCalibration,
  recordBullseyeRound,
  type Calibration,
} from "@/lib/game/bullseyeCalibration";
import { rememberBullseyeDay } from "@/lib/game/bullseyeDaily";
import { rememberClimateDay } from "@/lib/game/climateDaily";
import { archiveDays } from "@/lib/game/dailyArchive";
import { rememberGroundDay } from "@/lib/game/groundDaily";
import { rememberLeftRight } from "@/lib/game/leftRight";
import { rememberGround, type GroundResult } from "@/lib/game/onTheGround";
import { EMPTY_TALLY, recordFreeRound, type Tally } from "@/lib/game/quickRecord";
import { rememberSideDay } from "@/lib/game/sideDaily";
import { BEST_HOTTEST_KEY, type SpotResult } from "@/lib/game/spotClue";
import { rememberSpotDay } from "@/lib/game/spotDaily";
import { recordSpotRead } from "@/lib/game/spotRead";
import { BEST_TRUST_KEY, rightCall, type TrustCall, type TrustResult } from "@/lib/game/trustAtlas";
import { rememberTrustDay } from "@/lib/game/trustDaily";
import { BEST_FOOLED_KEY, judgeFooled } from "@/lib/game/fooledAtlas";
import { rememberFooledDay } from "@/lib/game/fooledDaily";
import { BEST_HEDGE_KEY, hedgeScore, type HedgeResult } from "@/lib/game/hedge";
import { rememberHedgeDay } from "@/lib/game/hedgeDaily";
import { emptyHedgeOdds, recordHedgeOdds, type HedgeOdds } from "@/lib/game/hedgeOdds";
import { BEST_MATCH_KEY, type LockedBoard } from "@/lib/game/matchUp";
import { rememberMatchDay } from "@/lib/game/matchDaily";
import { keepMatchBoard, type MatchBoardLog } from "@/lib/game/matchMixUps";
import { BEST_THINK_KEY, thinkRound } from "@/lib/game/thinkAtlas";
import { rememberThinkDay } from "@/lib/game/thinkDaily";
import { recordThinkRead, type ThinkRead } from "@/lib/game/thinkRead";
import { BEST_PBP_KEY, pbpPoints, type PbpResult } from "@/lib/game/photoByPhoto";
import { rememberPbpDay } from "@/lib/game/pbpDaily";
import { recordPbpCall, type PbpCalls } from "@/lib/game/pbpCalls";
import {
  BEST_LUCK_PAID_KEY,
  luckPoints,
  type LuckPlay,
  type LuckResult,
} from "@/lib/game/pushLuck";
import { rememberLuckDay } from "@/lib/game/luckDaily";
import { BEST_SECOND_SHARP_KEY, secondRound } from "@/lib/game/secondOpinion";
import { rememberSecondDay } from "@/lib/game/secondDaily";
import { BEST_SAME_KEY, judgeSame } from "@/lib/game/sameCountry";
import { rememberSameDay, type SameDayCall } from "@/lib/game/sameDaily";
import { EMPTY_BORDERS, recordSameBorders, type BorderTally } from "@/lib/game/sameBorders";
import { BEST_FIND_KEY, judgeFindWeights } from "@/lib/game/findCountry";
import { rememberFindDay, type FindDayTap } from "@/lib/game/findDaily";
import { findLogTotals, keepFindRound, type FindTally } from "@/lib/game/findMixUps";
import { BEST_NEXT_DOOR_KEY, type NextDoorResult } from "@/lib/game/nextDoor";
import { rememberNextDoorDay, type NextDoorDayTap } from "@/lib/game/nextDoorDaily";
import { keepNextDoorRound, nextDoorTotals, type NextDoorTally } from "@/lib/game/nextDoorSense";
import { BEST_SEA_KEY, judgeSea } from "@/lib/game/toTheSea";
import { rememberSeaDay, type SeaDayCall } from "@/lib/game/seaDaily";
import { keepSeaCall, seaSenseTotals, type SeaTally } from "@/lib/game/seaSense";
import { BEST_EQUATOR_KEY, judgeEquator } from "@/lib/game/equator";
import { rememberEquatorDay, type EquatorDayCall } from "@/lib/game/equatorDaily";
import { BEST_EAST_WEST_KEY, judgeEastWest } from "@/lib/game/eastWest";
import { BEST_FOUR_CORNERS_KEY, FC_SPREAD_KEY, judgeFourCorners } from "@/lib/game/fourCorners";
import { keepQuarterCall } from "@/lib/game/quarterSense";
import { rememberFcDay, type FcDayCall } from "@/lib/game/fcDaily";
import { BEST_HEMISPHERE_KEY, judgeHemisphere } from "@/lib/game/hemisphere";
import { keepHemiCall } from "@/lib/game/hemiSense";
import { keepMeridianCall } from "@/lib/game/meridianSense";
import { rememberHemiDay, type HemiDayCall } from "@/lib/game/hemiDaily";
import { keepLatCall, latSenseTotals, type LatTally } from "@/lib/game/latSense";
import {
  EMPTY_TALLY as EMPTY_OVERRULE,
  recordSecondOverrule,
  type OverruleTally,
} from "@/lib/game/secondOverrule";
import { EMPTY_SIDE, EMPTY_STOPS, recordLuckStop, type LuckSide } from "@/lib/game/luckStops";
import { addPair, emptyFooledRead, recordFooledRead, type FooledRead } from "@/lib/game/fooledRead";
import { addCall, emptyTrustRead, recordTrustRead, type TrustRead } from "@/lib/game/trustRead";
import type { AtlasLooked } from "@/lib/game/types";
import { rememberClimate, type ClimateResult } from "@/lib/game/whichClimate";
import { VERSUS_GAMES, type DayTally, type TodayGameId, type Versus } from "@/lib/game/today";

import { BADGE_IDS } from "./badges";
import { EMPTY_RECORD, type PlayerRecord } from "./playerRecord";
import type { PlayedPhoto } from "./playedMap";
import { addLeg, type TourRecord } from "./tour";
import {
  BULLSEYE_CALIBRATION_PHOTOS,
  CLUE_PHOTOS,
  FULL_WEEK,
  ROAD_READER_RUN,
  STAMPS_KEY,
  SPOT_FOUND_STAMP,
  TRUST_READ_PHOTOS,
  FOOLED_READ_PAIRS,
  FOOLED_RUN_STAMP,
  HEDGE_GAME_STAMP,
  HEDGE_READ_PHOTOS,
  STAMP_IDS,
  albumPageStampId,
  albumShareNeed,
  atlasStampId,
  closestWords,
  tourLegStampId,
  collectStamps,
  countriesByContinent,
  keepStamps,
  loadBullseyeSources,
  loadClueSources,
  loadSpotSources,
  loadTrustSources,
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
  HEMI_RUN_STAMP,
  loadEastWestSources,
  EAST_WEST_RUN_STAMP,
  loadFourCornersSources,
  FOUR_CORNERS_RUN_STAMP,
  FOUR_CORNERS_SPREAD_STAMP,
  COMPASS_STAMP_DAYS,
  COMPASS_STAMP_GAMES,
  FOUR_CORNERS_STAMP_CALLS,
  EAST_WEST_STAMP_CALLS,
  HEMI_STAMP_CALLS,
  loadKeptStamps,
  longestFullRun,
  nextStamps,
  parseKeptStamps,
  readStamps,
  toGo,
  type Stamp,
  type StampSources,
  type StampStore,
} from "./stamps";

const TODAY = "2026-11-10";
const NOW = new Date(`${TODAY}T15:00:00Z`);

const COUNTRIES = {
  Oceania: ["AU", "NZ", "PF"],
  Europe: ["DE", "FR", "GB", "IT", "PT"],
  Africa: ["MA"],
};

function played(country: string | null, km: number | null = 500, id = `p-${country}`): PlayedPhoto {
  return { id, lng: 0, lat: 0, place: "Somewhere", country, km, score: 1000, day: TODAY };
}

/** The days kept, newest first (i = 0 is today), with every game finished where `full(i)`. */
function tallies(full: (i: number) => boolean, of = 9): DayTally[] {
  return archiveDays(TODAY).map((day, i) => ({ day, done: full(i) ? of : 2, of }));
}

function sources(over: Partial<StampSources> = {}): StampSources {
  return {
    record: EMPTY_RECORD,
    played: [],
    tallies: tallies(() => false),
    countries: COUNTRIES,
    now: NOW,
    ...over,
  };
}

const byId = (stamps: Stamp[], id: string) => {
  const s = stamps.find((x) => x.id === id);
  if (!s) throw new Error(`no stamp ${id}`);
  return s;
};

describe("readStamps", () => {
  it("lists every badge, a stamp per continent the game deals, and the full days", () => {
    const stamps = readStamps(sources());
    expect(stamps.map((s) => s.id)).toEqual([
      ...BADGE_IDS,
      "cleared-africa",
      "cleared-europe",
      "cleared-oceania",
      "full-day",
      "full-week",
      "beat-atlas-further-north",
      "beat-atlas-odd-one-out",
      "beat-atlas-which-way",
      "beat-atlas-how-far",
      "beat-atlas-name-country",
      "beat-atlas-hot-cold",
      "beat-atlas-line-up",
      "beat-atlas-close-up",
      "beat-atlas-left-right",
      "beat-atlas-which-climate",
      "beat-atlas-clue-mix",
      "beat-atlas-on-the-ground",
      "beat-atlas-bullseye",
      "beat-atlas-trust-atlas",
      "beat-atlas-fooled-atlas",
      "beat-atlas-hedge",
      "beat-atlas-match-up",
      "beat-atlas-think-like-atlas",
      "beat-atlas-photo-by-photo",
      "beat-atlas-push-your-luck",
      "beat-atlas-second-opinion",
      "beat-atlas-same-country",
      "beat-atlas-find-country",
      "beat-atlas-next-door",
      "beat-atlas-to-the-sea",
      "beat-atlas-equator",
      "beat-atlas-north-or-south",
      "beat-atlas-east-or-west",
      "beat-atlas-four-corners",
      "road-reader",
      "climate-reader",
      "ground-reader",
      "road-ahead",
      "climate-ahead",
      "ground-ahead",
      "bullseye-five-tight",
      "bullseye-calibrated",
      "spot-mind-reader",
      "spot-found",
      "trust-lie-detector",
      "trust-second-opinion",
      "fooled-blind-spot",
      "fooled-mind-over-model",
      "hedge-high-roller",
      "hedge-bookmaker",
      "match-perfect",
      "match-fine-print",
      "think-model-student",
      "think-inside-job",
      "pbp-first-look",
      "pbp-quick-draw",
      "luck-all-in",
      "luck-house-edge",
      "second-good-call",
      "second-overruled",
      "same-border-sense",
      "same-border-guard",
      "find-pathfinder",
      "find-scout",
      "next-door-good-neighbour",
      "next-door-surveyor",
      "sea-shoreline",
      "sea-tide-reader",
      "equator-sun-reader",
      "equator-navigator",
      "hemi-line-crosser",
      "hemi-pole-star",
      "ew-meridian-walker",
      "ew-chronometer",
      "fc-compass-rose",
      "fc-four-winds",
      "fc-astrolabe",
      "compass-boxing",
      "compass-week",
    ]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    // Every id read is one the store accepts.
    for (const s of stamps) expect(STAMP_IDS).toContain(s.id);
  });

  it("shows the badges the record holds, with progress toward the rest", () => {
    const record: PlayerRecord = {
      ...EMPTY_RECORD,
      games: 4,
      roundsVsAtlas: 10,
      roundsWon: 3,
      lastDaily: "2026-11-09",
      streak: 2,
      bestStreak: 4,
      continents: {
        Europe: { rounds: 4, vsAtlas: 4, won: 2 },
        Asia: { rounds: 2, vsAtlas: 2, won: 1 },
      },
      badges: ["first-win"],
    };
    const stamps = readStamps(sources({ record, played: [played("FR", 812.4), played("DE", 96)] }));
    expect(byId(stamps, "first-win").earned).toBe(true);
    const five = byId(stamps, "daily-five");
    expect(five.progress).toMatchObject({ have: 2, need: 5 });
    expect(five.note).toBe("Best run so far: 4 days");
    expect(byId(stamps, "globetrotter").progress).toMatchObject({ have: 2, need: 6 });
    expect(byId(stamps, "bullseye").note).toBe("Closest pin so far: 96 km");
    expect(byId(stamps, "hard-won").progress).toBeNull();
  });

  it("counts a broken Daily Five run as none, and gives the closest pin in the player's units", () => {
    const record = { ...EMPTY_RECORD, lastDaily: "2026-11-01", streak: 3, bestStreak: 3 };
    const stamps = readStamps(sources({ record, played: [played("FR", 160.9344)], units: "mi" }));
    expect(byId(stamps, "daily-five").progress).toMatchObject({ have: 0 });
    expect(byId(stamps, "bullseye").note).toBe("Closest pin so far: 100 mi");
  });

  it("clears a continent once a photo from each of its countries is pinned", () => {
    const stamps = readStamps(
      sources({
        played: [
          played("AU"),
          played("NZ"),
          played("PF"),
          played("FR"),
          played(null),
          played("US"),
        ],
      }),
    );
    const oceania = byId(stamps, "cleared-oceania");
    expect(oceania.earned).toBe(true);
    expect(oceania.name).toBe("Oceania cleared");
    expect(oceania.how).toBe("Pin a photo from each of the 3 countries the game has in Oceania");
    const europe = byId(stamps, "cleared-europe");
    expect(europe.earned).toBe(false);
    expect(europe.progress).toMatchObject({ have: 1, need: 5 });
    // Four left is too many to name.
    expect(europe.note).toBeNull();
  });

  it("names the last few countries left, in alphabetical order", () => {
    const stamps = readStamps(sources({ played: [played("DE"), played("PT")] }));
    expect(byId(stamps, "cleared-europe").note).toBe(
      "Still to play: France, Italy, United Kingdom",
    );
  });

  it("skips a continent the game deals no photo from", () => {
    const ids = readStamps(sources({ countries: { Europe: ["FR"] } })).map((s) => s.id);
    expect(ids).toContain("cleared-europe");
    expect(ids).not.toContain("cleared-asia");
  });

  it("earns a full day on any day kept, and a full week on seven in a row", () => {
    const one = readStamps(sources({ tallies: tallies((i) => i === 12) }));
    expect(byId(one, "full-day").earned).toBe(true);
    expect(byId(one, "full-week").earned).toBe(false);

    const week = readStamps(sources({ tallies: tallies((i) => i >= 3 && i < 3 + FULL_WEEK) }));
    expect(byId(week, "full-week").earned).toBe(true);
    const six = readStamps(sources({ tallies: tallies((i) => i >= 3 && i < 2 + FULL_WEEK) }));
    expect(byId(six, "full-week").earned).toBe(false);
  });

  it("counts today's games and the run of full days toward the next", () => {
    // Today not finished yet: the run up to yesterday still counts.
    const stamps = readStamps(sources({ tallies: tallies((i) => i >= 1 && i <= 3) }));
    expect(byId(stamps, "full-day").progress).toMatchObject({ have: 2, need: 9 });
    expect(byId(stamps, "full-week").progress).toMatchObject({ have: 3, need: FULL_WEEK });
    const withToday = readStamps(sources({ tallies: tallies((i) => i <= 3) }));
    expect(byId(withToday, "full-week").progress).toMatchObject({ have: 4 });
  });
});

const vs = (you: number, atlas: number, unit = "right"): Versus => ({
  you,
  atlas,
  unit,
  call: you > atlas ? "you" : you < atlas ? "atlas" : "level",
});

/** The days kept with these calls against Atlas, by days ago. */
function withCalls(calls: Record<number, DayTally["versus"]>): DayTally[] {
  return tallies(() => false).map((t, i) => ({ ...t, versus: calls[i] }));
}

describe("beat Atlas stamps", () => {
  it("has one per daily game Atlas can be called on, the Daily Five left out", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "atlas");
    expect(stamps.map((s) => s.id)).toEqual(VERSUS_GAMES.map((g) => atlasStampId(g.id)));
    expect(stamps.map((s) => s.id)).not.toContain("beat-atlas-daily-five");
    const close = byId(stamps, "beat-atlas-close-up");
    expect(close).toMatchObject({ name: "Beat Atlas: Close-up", icon: "🔍", progress: null });
    expect(close.note).toBeNull();
  });

  it("is earned on any day kept where you outscored Atlas at that game", () => {
    const stamps = readStamps(
      sources({
        tallies: withCalls({
          0: { "line-up": vs(14, 16, "in place") },
          // Weeks ago, but still kept.
          20: { "name-country": vs(4, 3), "line-up": vs(12, 12, "in place") },
        }),
      }),
    );
    expect(byId(stamps, "beat-atlas-name-country").earned).toBe(true);
    expect(byId(stamps, "beat-atlas-name-country").note).toBeNull();
    expect(byId(stamps, "beat-atlas-line-up").earned).toBe(false);
    expect(byId(stamps, "beat-atlas-further-north").earned).toBe(false);
  });

  it("says how close you came: the smallest gap, a level day above any loss", () => {
    const loss = readStamps(
      sources({
        tallies: withCalls({
          1: { "how-far": vs(3100, 4200, "points") },
          4: { "how-far": vs(3900, 4150, "points") },
          6: { "how-far": vs(1000, 4800, "points") },
        }),
      }),
    );
    expect(byId(loss, "beat-atlas-how-far").note).toBe(
      "Closest so far: 3,900 points to Atlas's 4,150",
    );
    const level = readStamps(
      sources({
        tallies: withCalls({ 0: { "which-way": vs(2, 3) }, 3: { "which-way": vs(4, 4) } }),
      }),
    );
    expect(byId(level, "beat-atlas-which-way").note).toBe("Level with Atlas so far: 4 right each");
  });

  it("words each unit", () => {
    expect(closestWords(vs(1, 2))).toBe("Closest so far: 1 right to Atlas's 2");
    expect(closestWords(vs(14, 17, "in place"))).toBe("Closest so far: 14 in place to Atlas's 17");
    expect(closestWords(vs(12, 12, "points"))).toBe("Level with Atlas so far: 12 points each");
  });

  it("stays once kept, after the day that earned it has aged out", () => {
    const won = readStamps(sources({ tallies: withCalls({ 29: { "hot-cold": vs(9, 8) } }) }));
    const first = collectStamps(won, {}, TODAY);
    expect(first.fresh).toEqual(["beat-atlas-hot-cold"]);
    const later = collectStamps(readStamps(sources()), first.kept, "2026-11-11");
    expect(byId(later.stamps, "beat-atlas-hot-cold").earned).toBe(true);
    expect(parseKeptStamps(JSON.stringify(first.kept))).toEqual(first.kept);
  });
});

const tally = (rounds: number, right: number, atlasPlayed: number, atlasRight: number): Tally => ({
  runs: 1,
  rounds,
  right,
  atlasPlayed,
  atlasRight,
});

const clues = (over: Partial<NonNullable<StampSources["clues"]>> = {}) =>
  sources({
    clues: {
      bestRun: 0,
      bestClimate: 0,
      bestGround: 0,
      road: EMPTY_TALLY,
      climate: EMPTY_TALLY,
      ground: EMPTY_TALLY,
      ...over,
    },
  });

describe("clue stamps", () => {
  it("are all unearned with nothing played, counting toward a run and a whole game", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "clues");
    expect(stamps.map((s) => s.earned)).toEqual([false, false, false, false, false, false]);
    expect(byId(stamps, "road-reader").progress).toEqual({
      have: 0,
      need: ROAD_READER_RUN,
      unit: ["call in a row", "calls in a row"],
    });
    expect(byId(stamps, "climate-reader").progress?.need).toBe(5);
    expect(byId(stamps, "ground-reader").progress).toEqual({
      have: 0,
      need: 5,
      unit: ["photo right", "photos right"],
    });
    expect(byId(stamps, "ground-ahead").progress?.need).toBe(CLUE_PHOTOS);
    expect(byId(stamps, "road-ahead").progress?.need).toBe(CLUE_PHOTOS);
    expect(stamps.every((s) => s.note === null)).toBe(true);
  });

  it("earns the road reader at a run of ten, not nine", () => {
    const nine = byId(readStamps(clues({ bestRun: 9 })), "road-reader");
    expect(nine.earned).toBe(false);
    expect(toGo(nine.progress!)).toBe("1 call in a row to go");
    expect(byId(readStamps(clues({ bestRun: 10 })), "road-reader").earned).toBe(true);
  });

  it("earns the climate reader for five of five, with the rate named until then", () => {
    const four = byId(
      readStamps(clues({ bestClimate: 4, climate: tally(20, 13, 18, 9) })),
      "climate-reader",
    );
    expect(four.earned).toBe(false);
    expect(four.progress?.have).toBe(4);
    expect(four.note).toBe("Right on 65% of the climates you've named");
    expect(byId(readStamps(clues({ bestClimate: 5 })), "climate-reader").earned).toBe(true);
  });

  it("earns the ground reader for five of five, with the rate named until then", () => {
    const four = byId(
      readStamps(clues({ bestGround: 4, ground: tally(16, 12, 6, 3) })),
      "ground-reader",
    );
    expect(four.earned).toBe(false);
    expect(four.progress?.have).toBe(4);
    expect(toGo(four.progress!)).toBe("1 photo right to go");
    expect(four.note).toBe("Right on 75% of the covers you've named");
    // The climate's five of five earns nothing here, nor the ground's the climate reader.
    const climate = readStamps(clues({ bestClimate: 5 }));
    expect(byId(climate, "ground-reader").earned).toBe(false);
    const ground = readStamps(clues({ bestGround: 5, ground: tally(5, 5, 2, 1) }));
    expect(byId(ground, "ground-reader").earned).toBe(true);
    expect(byId(ground, "ground-reader").note).toBeNull();
    expect(byId(ground, "climate-reader").earned).toBe(false);
  });

  it("earns the ground ahead of Atlas by the same rule as the other clues", () => {
    // Atlas reads only some covers: ahead over 40 photos, but it has read only 29 of them.
    const short = byId(readStamps(clues({ ground: tally(40, 30, 29, 15) })), "ground-ahead");
    expect(short.earned).toBe(false);
    expect(short.progress).toMatchObject({ have: 29, need: CLUE_PHOTOS });
    expect(short.note).toBe("So far: you 75%, Atlas 52%");
    const ahead = byId(readStamps(clues({ ground: tally(45, 33, 30, 18) })), "ground-ahead");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    const behind = byId(readStamps(clues({ ground: tally(30, 15, 30, 21) })), "ground-ahead");
    expect(behind.earned).toBe(false);
    expect(behind.note).toBe("Atlas is ahead of you by 20 points. Read on to pull ahead.");
  });

  it("earns a lead over Atlas only over thirty photos you both read", () => {
    // Ahead, but Atlas has read only 29 of your 40: not yet.
    const short = byId(readStamps(clues({ road: tally(40, 36, 29, 20) })), "road-ahead");
    expect(short.earned).toBe(false);
    expect(short.progress).toMatchObject({ have: 29, need: CLUE_PHOTOS });
    expect(short.note).toBe("So far: you 90%, Atlas 69%");
    expect(toGo(short.progress!)).toBe("1 photo read with Atlas to go");

    const ahead = byId(readStamps(clues({ road: tally(30, 25, 30, 22) })), "road-ahead");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
  });

  it("has no progress left past thirty photos, only the gap to close, level or behind", () => {
    const behind = byId(readStamps(clues({ climate: tally(32, 20, 30, 24) })), "climate-ahead");
    expect(behind.earned).toBe(false);
    expect(behind.progress).toBeNull();
    expect(behind.note).toBe("Atlas is ahead of you by 17 points. Read on to pull ahead.");
    const level = byId(readStamps(clues({ climate: tally(30, 24, 30, 24) })), "climate-ahead");
    expect(level.earned).toBe(false);
    expect(level.note).toBe("You and Atlas are level. Read on to pull ahead.");
    // With no progress, it is never the stamp named next.
    expect(nextStamps([behind], 1)).toEqual([]);
  });

  it("are known ids that the store keeps", () => {
    const kept = collectStamps(readStamps(clues({ bestRun: 12 })), {}, TODAY).kept;
    expect(parseKeptStamps(JSON.stringify(kept))).toEqual({ "road-reader": TODAY });
  });
});

describe("album stamps", () => {
  // Nine photos: four in Europe, three in Asia, two in Oceania.
  const ALBUM = {
    e1: "Europe",
    e2: "Europe",
    e3: "Europe",
    e4: "Europe",
    a1: "Asia",
    a2: "Asia",
    a3: "Asia",
    o1: "Oceania",
    o2: "Oceania",
  } as const;
  const found = (...ids: string[]) => ids.map((id) => played("FR", 500, id));
  const albumOf = (stamps: Stamp[]) => stamps.filter((s) => s.group === "album");

  it("needs at least one photo for every share, rounding a share up", () => {
    expect(albumShareNeed(9, 1 / 4)).toBe(3);
    expect(albumShareNeed(9, 1 / 2)).toBe(5);
    expect(albumShareNeed(9, 1)).toBe(9);
    expect(albumShareNeed(8, 1 / 4)).toBe(2);
    expect(albumShareNeed(1, 1 / 4)).toBe(1);
  });

  it("lists the shares, then a page per continent the album has, none earned at first", () => {
    const stamps = albumOf(readStamps(sources({ album: ALBUM })));
    expect(stamps.map((s) => s.id)).toEqual([
      "album-quarter",
      "album-half",
      "album-whole",
      "album-asia-page",
      "album-europe-page",
      "album-oceania-page",
    ]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "album-quarter").how).toBe("Find 3 of the 9 photos the game deals");
    expect(byId(stamps, "album-whole").how).toBe(
      "Find all 9 photos the game deals, on every continent",
    );
    expect(byId(stamps, "album-europe-page").how).toBe(
      "Find all 4 photos the game deals in Europe",
    );
    expect(byId(stamps, "album-europe-page").progress).toEqual({
      have: 0,
      need: 4,
      unit: ["photo found", "photos found"],
    });
    for (const s of stamps) expect(STAMP_IDS).toContain(s.id);
  });

  it("counts finds as the album does: once per photo, and only photos it still deals", () => {
    // o1 twice, a photo the album no longer holds and a pin with no id in the album.
    const stamps = albumOf(
      readStamps(sources({ album: ALBUM, played: found("o1", "o1", "gone", "e1", "o2") })),
    );
    expect(byId(stamps, "album-quarter").earned).toBe(true);
    expect(byId(stamps, "album-half").progress).toMatchObject({ have: 3, need: 5 });
    expect(byId(stamps, "album-whole").progress).toMatchObject({ have: 3, need: 9 });
    expect(byId(stamps, "album-oceania-page").earned).toBe(true);
    expect(byId(stamps, "album-europe-page").progress).toMatchObject({ have: 1, need: 4 });
    expect(byId(stamps, "album-asia-page").earned).toBe(false);
  });

  it("earns every album stamp once every photo is found", () => {
    const stamps = albumOf(
      readStamps(sources({ album: ALBUM, played: found(...Object.keys(ALBUM)) })),
    );
    expect(stamps).toHaveLength(6);
    expect(stamps.every((s) => s.earned)).toBe(true);
    // The quarter's progress never runs past what it asks.
    expect(byId(stamps, "album-quarter").progress).toMatchObject({ have: 3, need: 3 });
  });

  it("has no album stamps without an album, and a page id for every continent", () => {
    expect(albumOf(readStamps(sources()))).toEqual([]);
    expect(albumOf(readStamps(sources({ album: {} })))).toEqual([]);
    expect(albumPageStampId("North America")).toBe("album-north-america-page");
    expect(STAMP_IDS).toContain("album-antarctica-page");
  });

  it("keeps an album stamp once earned, after its photos leave the history", () => {
    const earned = readStamps(sources({ album: ALBUM, played: found("o1", "o2") }));
    const first = collectStamps(earned, {}, TODAY);
    expect(first.fresh).toContain("album-oceania-page");
    const later = collectStamps(readStamps(sources({ album: ALBUM })), first.kept, "2026-12-01");
    expect(byId(later.stamps, "album-oceania-page").earned).toBe(true);
    expect(later.fresh).toEqual([]);
    expect(parseKeptStamps(JSON.stringify(first.kept))["album-oceania-page"]).toBe(TODAY);
  });
});

describe("tour stamps", () => {
  const ROUTE = ["Europe", "Africa", "Asia"] as const;
  const tourOf = (record: TourRecord) =>
    readStamps(sources({ tour: { route: ROUTE, record } })).filter((s) => s.group === "tour");

  it("lists a leg per stop in route order, then the whole tour, none earned at first", () => {
    const stamps = tourOf({});
    expect(stamps.map((s) => s.id)).toEqual([
      "tour-europe",
      "tour-africa",
      "tour-asia",
      "tour-complete",
    ]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "tour-asia")).toMatchObject({
      name: "Asia leg",
      how: "Outscore Atlas over a five-photo game in Asia",
      progress: null,
      note: null,
    });
    expect(byId(stamps, "tour-complete").how).toBe("Clear all 3 legs of the World Tour");
    expect(byId(stamps, "tour-complete").progress).toEqual({
      have: 0,
      need: 3,
      unit: ["leg", "legs"],
    });
    for (const s of stamps) expect(STAMP_IDS).toContain(s.id);
  });

  it("earns a cleared leg, counts it on the whole tour, and notes a near miss elsewhere", () => {
    let record = addLeg({}, "Africa", { you: 9000, atlas: 12000 }, TODAY);
    record = addLeg(record, "Africa", { you: 11900, atlas: 12000 }, TODAY);
    record = addLeg(record, "Europe", { you: 15000, atlas: 14000 }, TODAY);
    record = addLeg(record, "Asia", { you: 10000, atlas: 10000 }, TODAY);
    const stamps = tourOf(record);
    expect(byId(stamps, "tour-europe")).toMatchObject({ earned: true, note: null });
    // The best of the two Africa games, the smaller deficit.
    expect(byId(stamps, "tour-africa")).toMatchObject({
      earned: false,
      note: "Closest so far: 11,900 points to Atlas's 12,000",
    });
    // A tie never clears a leg.
    expect(byId(stamps, "tour-asia")).toMatchObject({
      earned: false,
      note: "Level with Atlas so far: 10,000 points each",
    });
    const whole = byId(stamps, "tour-complete");
    expect(whole.earned).toBe(false);
    expect(toGo(whole.progress!)).toBe("2 legs to go");
  });

  it("earns the whole tour once every leg on the route is cleared", () => {
    const record = ROUTE.reduce<TourRecord>(
      (r, c) => addLeg(r, c, { you: 2, atlas: 1 }, TODAY),
      // A leg off this route doesn't count, cleared or not.
      addLeg({}, "Oceania", { you: 0, atlas: 5 }, TODAY),
    );
    const stamps = tourOf(record);
    expect(stamps.every((s) => s.earned)).toBe(true);
    expect(byId(stamps, "tour-complete").progress).toMatchObject({ have: 3, need: 3 });
  });

  it("has no tour stamps without a route, and an id for every stop the tour can have", () => {
    expect(readStamps(sources()).filter((s) => s.group === "tour")).toEqual([]);
    expect(
      readStamps(sources({ tour: { route: [], record: {} } })).filter((s) => s.group === "tour"),
    ).toEqual([]);
    expect(tourLegStampId("South America")).toBe("tour-south-america");
    expect(STAMP_IDS).toContain("tour-antarctica");
    expect(STAMP_IDS).toContain("tour-complete");
  });

  it("keeps a leg's stamp once earned, even if the tour's record is cleared", () => {
    const won = addLeg({}, "Europe", { you: 2, atlas: 1 }, TODAY);
    const first = collectStamps(tourOf(won), {}, TODAY);
    expect(first.fresh).toEqual(["tour-europe"]);
    const later = collectStamps(tourOf({}), first.kept, "2026-12-01");
    expect(byId(later.stamps, "tour-europe").earned).toBe(true);
    expect(parseKeptStamps(JSON.stringify(first.kept))["tour-europe"]).toBe(TODAY);
  });
});

/** A photo bet on `ring` (0 the tightest), held or not, and Atlas's bet on its own ring. */
function round(
  id: string,
  ring: number,
  held: boolean,
  atlas: { ring: number; held: boolean } | null = null,
): BullseyeRound {
  const at = { lng: 0, lat: 0 };
  return {
    id,
    you: settleBet(at, ring, held ? 10 : 9000),
    atlas: atlas ? settleBet(at, atlas.ring, atlas.held ? 10 : 9000) : null,
  };
}

/** `n` photos bet beside Atlas: you hold `you` of them, Atlas `atlas`. */
function calibration(n: number, you: number, atlas: number): Calibration {
  let cal = emptyCalibration();
  for (let i = 0; i < n; i++) {
    cal = addRound(cal, round(`p${i}`, 2, i < you, { ring: 1, held: i < atlas }));
  }
  return cal;
}

describe("Bullseye stamps", () => {
  const bullseye = (bestTight: number, cal: Calibration = emptyCalibration()) =>
    sources({ bullseye: { bestTight, calibration: cal } });

  it("lists both under Bullseye, none earned in a fresh browser, with ids kept", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "bullseye");
    expect(stamps.map((s) => s.id)).toEqual(["bullseye-five-tight", "bullseye-calibrated"]);
    for (const s of stamps) {
      expect(s.earned).toBe(false);
      expect(s.note).toBeNull();
      expect(STAMP_IDS).toContain(s.id);
    }
    expect(byId(stamps, "bullseye-five-tight").progress).toEqual({
      have: 0,
      need: 5,
      unit: ["tight ring in a game", "tight rings in a game"],
    });
    expect(byId(stamps, "bullseye-calibrated").progress?.need).toBe(BULLSEYE_CALIBRATION_PHOTOS);
  });

  it("counts the most tight rings held in a game, and earns five", () => {
    const four = byId(readStamps(bullseye(4)), "bullseye-five-tight");
    expect(four.earned).toBe(false);
    expect(toGo(four.progress!)).toBe("1 tight ring in a game to go");
    expect(byId(readStamps(bullseye(5)), "bullseye-five-tight").earned).toBe(true);
  });

  it("counts photos bet beside Atlas, with the rates so far, short of the photos", () => {
    const s = byId(readStamps(bullseye(0, calibration(12, 9, 3))), "bullseye-calibrated");
    expect(s.earned).toBe(false);
    expect(s.progress).toMatchObject({ have: 12, need: BULLSEYE_CALIBRATION_PHOTOS });
    expect(s.note).toBe("Rings held so far: yours 75%, Atlas's 25%");
  });

  it("only counts the photos Atlas bet on toward the photos needed", () => {
    let cal = calibration(BULLSEYE_CALIBRATION_PHOTOS - 1, 20, 10);
    cal = addRound(cal, round("solo", 0, true));
    const s = byId(readStamps(bullseye(0, cal)), "bullseye-calibrated");
    expect(s.earned).toBe(false);
    expect(s.progress?.have).toBe(BULLSEYE_CALIBRATION_PHOTOS - 1);
  });

  it("earns it once your rings hold more often over enough photos, and not level or behind", () => {
    const n = BULLSEYE_CALIBRATION_PHOTOS;
    const ahead = byId(readStamps(bullseye(0, calibration(n, 16, 15))), "bullseye-calibrated");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();

    const level = byId(readStamps(bullseye(0, calibration(n, 15, 15))), "bullseye-calibrated");
    expect(level.earned).toBe(false);
    expect(level.progress).toBeNull();
    expect(level.note).toBe("Rings held: yours 50%, Atlas's 50%. Bet on to pull ahead.");

    const behind = byId(readStamps(bullseye(0, calibration(n, 12, 18))), "bullseye-calibrated");
    expect(behind.earned).toBe(false);
    expect(behind.note).toBe("Rings held: yours 40%, Atlas's 60%. Bet on to pull ahead.");
  });

  it("keeps a Bullseye stamp once earned, after its proof is gone", () => {
    const first = collectStamps(readStamps(bullseye(5)), {}, TODAY);
    expect(first.fresh).toContain("bullseye-five-tight");
    const later = collectStamps(readStamps(bullseye(0)), first.kept, "2026-12-01");
    expect(byId(later.stamps, "bullseye-five-tight").earned).toBe(true);
  });
});

describe("loadBullseyeSources", () => {
  beforeEach(() => localStorage.clear());

  const tightDay = (held: number, of = 5) =>
    Array.from({ length: of }, (_, i) => round(`d${i}`, 0, i < held));

  it("is empty in a fresh browser", () => {
    expect(loadBullseyeSources()).toEqual({ bestTight: 0, calibration: emptyCalibration() });
  });

  it("takes the most of the free games' kept tight rings and a whole day's", () => {
    localStorage.setItem(BEST_TIGHT_KEY, "2");
    rememberBullseyeDay("2026-11-09", tightDay(4));
    // Today's game is three photos in, all held tight: not a whole game yet.
    rememberBullseyeDay(TODAY, tightDay(3, 3));
    expect(loadBullseyeSources().bestTight).toBe(4);
  });

  it("reads a perfect free best kept before tight rings were, as five", () => {
    localStorage.setItem(BEST_BULLSEYE_KEY, "5000");
    expect(loadBullseyeSources().bestTight).toBe(5);
    localStorage.setItem(BEST_BULLSEYE_KEY, "4500");
    expect(loadBullseyeSources().bestTight).toBe(0);
  });

  it("adds up free bets and today's, as Your calibration does", () => {
    recordBullseyeRound(round("f1", 1, true, { ring: 0, held: false }));
    rememberBullseyeDay("2026-11-09", [round("d1", 1, false, { ring: 1, held: true })]);
    const { calibration: cal } = loadBullseyeSources();
    expect(cal.you[1]).toEqual({ bet: 2, held: 1 });
    expect(cal.atlas[0]).toEqual({ bet: 1, held: 0 });
    expect(cal.atlas[1]).toEqual({ bet: 1, held: 1 });
  });
});

describe("Spot the clue stamps", () => {
  const spot = (bestHottest: number, found = 0) => sources({ spot: { bestHottest, found } });

  it("lists both under Spot the clue, none earned in a fresh browser, with ids kept", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "spot");
    expect(stamps.map((s) => s.id)).toEqual(["spot-mind-reader", "spot-found"]);
    for (const s of stamps) {
      expect(s.earned).toBe(false);
      expect(s.note).toBeNull();
      expect(STAMP_IDS).toContain(s.id);
    }
    expect(byId(stamps, "spot-mind-reader").progress).toEqual({
      have: 0,
      need: 5,
      unit: ["hottest square in a game", "hottest squares in a game"],
    });
    expect(byId(stamps, "spot-found").progress).toEqual({
      have: 0,
      need: SPOT_FOUND_STAMP,
      unit: ["square found", "squares found"],
    });
  });

  it("earns Mind reader on all five of Atlas's hottest found in one game, not four", () => {
    const four = byId(readStamps(spot(4, 20)), "spot-mind-reader");
    expect(four.earned).toBe(false);
    expect(four.progress?.have).toBe(4);
    expect(byId(readStamps(spot(5)), "spot-mind-reader").earned).toBe(true);
  });

  it("counts the hottest squares found toward Sharp eye, then keeps counting", () => {
    const short = byId(readStamps(spot(0, SPOT_FOUND_STAMP - 1)), "spot-found");
    expect(short.earned).toBe(false);
    expect(short.progress?.have).toBe(SPOT_FOUND_STAMP - 1);
    const done = byId(readStamps(spot(0, SPOT_FOUND_STAMP)), "spot-found");
    expect(done.earned).toBe(true);
    expect(done.progress).toBeNull();
    expect(byId(readStamps(spot(0, 31)), "spot-found").note).toBe("31 found so far");
  });
});

describe("loadSpotSources", () => {
  beforeEach(() => localStorage.clear());

  const found = (id: string, hottest: boolean): SpotResult => ({
    id,
    cell: 0,
    points: hottest ? 1000 : 400,
    hottest,
  });
  const day = (hot: number, of = 5) =>
    Array.from({ length: of }, (_, i) => found(`d${i}`, i < hot));

  it("is empty in a fresh browser", () => {
    expect(loadSpotSources()).toEqual({ bestHottest: 0, found: 0 });
  });

  it("takes the most of the free games' kept hottest and a whole day's", () => {
    localStorage.setItem(BEST_HOTTEST_KEY, "2");
    rememberSpotDay("2026-11-09", day(4));
    // Today's game is three photos in, all spot on: not a whole game yet.
    rememberSpotDay(TODAY, day(3, 3));
    expect(loadSpotSources().bestHottest).toBe(4);
  });

  it("counts every hottest square found as your read of Atlas does", () => {
    const cells = Array<number>(49).fill(0);
    cells[6] = 1;
    cells[5] = 0.6;
    const looked: AtlasLooked = { grid: 7, crop: [0, 0, 1, 1], cells };
    recordSpotRead(looked, 6);
    recordSpotRead(looked, 5);
    recordSpotRead(looked, 6);
    expect(loadSpotSources().found).toBe(2);
  });
});

/** A call on a photo Atlas got right or wrong, judged by the game's own rule. */
function trustCall(id: string, atlasRight: boolean, call: TrustCall, p = 0.4): TrustResult {
  const right = rightCall(atlasRight);
  const own: TrustCall = p >= 0.5 ? "trust" : "doubt";
  return {
    id,
    call,
    atlasRight,
    correct: call === right,
    atlasCall: own,
    atlasCorrect: own === right,
  };
}

/** A read of `n` calls at sureness `p`, Atlas right on `right` of them, you correct on `mine`. */
function trustRead(n: number, p: number, right: number, mine: number): TrustRead {
  let read = emptyTrustRead();
  for (let i = 0; i < n; i++) {
    const atlasRight = i < right;
    const correct = i < mine;
    const call: TrustCall = correct === atlasRight ? "trust" : "doubt";
    read = addCall(read, trustCall(`t${i}`, atlasRight, call, p), p);
  }
  return read;
}

describe("Trust Atlas? stamps", () => {
  const trust = (bestCorrect: number, read: TrustRead = emptyTrustRead()) =>
    sources({ trust: { bestCorrect, read } });

  it("lists both under Trust Atlas?, none earned in a fresh browser, with ids kept", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "trust");
    expect(stamps.map((s) => s.id)).toEqual(["trust-lie-detector", "trust-second-opinion"]);
    for (const s of stamps) {
      expect(s.earned).toBe(false);
      expect(s.note).toBeNull();
      expect(STAMP_IDS).toContain(s.id);
    }
    expect(byId(stamps, "trust-lie-detector").progress).toEqual({
      have: 0,
      need: 10,
      unit: ["call right in a game", "calls right in a game"],
    });
    expect(byId(stamps, "trust-second-opinion").progress).toEqual({
      have: 0,
      need: TRUST_READ_PHOTOS,
      unit: ["photo called", "photos called"],
    });
  });

  it("earns Lie detector on all ten calls right in one game, not nine", () => {
    const nine = byId(readStamps(trust(9)), "trust-lie-detector");
    expect(nine.earned).toBe(false);
    expect(nine.progress?.have).toBe(9);
    expect(byId(readStamps(trust(10)), "trust-lie-detector").earned).toBe(true);
    // A forged best past ten reads as ten, never more.
    expect(byId(readStamps(trust(14)), "trust-lie-detector").progress?.have).toBe(10);
  });

  it("counts photos toward Second opinion, noting both sides' calls so far", () => {
    // 40% sure, so Atlas's rule doubts all of them: right on the 30 it got wrong.
    const short = byId(readStamps(trust(0, trustRead(49, 0.4, 19, 45))), "trust-second-opinion");
    expect(short.earned).toBe(false);
    expect(short.progress?.have).toBe(49);
    expect(short.note).toBe("Calls right so far: yours 45, Atlas's own rule 30");
  });

  it("earns Second opinion past 50 photos only when you call more right than the rule", () => {
    const ahead = byId(readStamps(trust(0, trustRead(50, 0.4, 20, 31))), "trust-second-opinion");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Calls right over 50 photos: yours 31, Atlas's own rule 30");

    // Level with the rule is not ahead of it.
    const level = byId(readStamps(trust(0, trustRead(50, 0.4, 20, 30))), "trust-second-opinion");
    expect(level.earned).toBe(false);
    expect(level.progress).toBeNull();
    expect(level.note).toBe(
      "Calls right over 50 photos: yours 30, Atlas's own rule 30. Call on to pull ahead.",
    );

    // 80% sure: the rule trusts every answer, right on the 45 Atlas got right.
    const behind = byId(readStamps(trust(0, trustRead(60, 0.8, 45, 40))), "trust-second-opinion");
    expect(behind.earned).toBe(false);
    expect(behind.note).toBe(
      "Calls right over 60 photos: yours 40, Atlas's own rule 45. Call on to pull ahead.",
    );
  });
});

describe("loadTrustSources", () => {
  beforeEach(() => localStorage.clear());

  const day = (right: number, of = 10) =>
    Array.from({ length: of }, (_, i) => trustCall(`d${i}`, true, i < right ? "trust" : "doubt"));

  it("is empty in a fresh browser", () => {
    expect(loadTrustSources()).toEqual({ bestCorrect: 0, read: emptyTrustRead() });
  });

  it("takes the most of the free games' best and a whole day's calls right", () => {
    localStorage.setItem(BEST_TRUST_KEY, "6");
    rememberTrustDay("2026-11-09", day(8));
    // Today's game is five photos in, all right: not a whole game yet.
    rememberTrustDay(TODAY, day(5, 5));
    expect(loadTrustSources().bestCorrect).toBe(8);
  });

  it("reads every call as your trust on Your map keeps them", () => {
    recordTrustRead(trustCall("a", true, "trust", 0.7), 0.7);
    recordTrustRead(trustCall("b", false, "doubt", 0.1), 0.1);
    const { read } = loadTrustSources();
    expect(read.map((t) => t.photos)).toEqual([1, 0, 1]);
  });
});

/**
 * A read of `n` pairs 5 km and 200 km off (far apart), `mine` of them picked right and `atlas`
 * of them right by Atlas's own sureness, plus `ties` dead heats.
 */
function fooledRead(n: number, mine: number, atlas: number, ties = 0): FooledRead {
  let read = emptyFooledRead();
  for (let i = 0; i < n; i++) {
    const you = judgeFooled(i < mine ? "b" : "a", 5, 200);
    const own = judgeFooled(i < atlas ? "b" : "a", 5, 200);
    read = addPair(read, you, own, 5, 200);
  }
  for (let i = 0; i < ties; i++) {
    read = addPair(read, judgeFooled("a", 100, 110), judgeFooled("a", 100, 110), 100, 110);
  }
  return read;
}

describe("Which fooled Atlas? stamps", () => {
  const fooled = (bestRun: number, read: FooledRead = emptyFooledRead()) =>
    sources({ fooled: { bestRun, read } });

  it("lists both under Which fooled Atlas?, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "fooled");
    expect(stamps.map((s) => s.id)).toEqual(["fooled-blind-spot", "fooled-mind-over-model"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "fooled-blind-spot").progress).toEqual({
      have: 0,
      need: FOOLED_RUN_STAMP,
      unit: ["pick in a row", "picks in a row"],
    });
    expect(byId(stamps, "fooled-mind-over-model").progress).toEqual({
      have: 0,
      need: FOOLED_READ_PAIRS,
      unit: ["pair read", "pairs read"],
    });
    expect(byId(stamps, "fooled-mind-over-model").note).toBeNull();
  });

  it("earns Blind spot at a run of ten, never counting past it", () => {
    const nine = byId(readStamps(fooled(9)), "fooled-blind-spot");
    expect(nine.earned).toBe(false);
    expect(toGo(nine.progress!)).toBe("1 pick in a row to go");
    expect(byId(readStamps(fooled(10)), "fooled-blind-spot").earned).toBe(true);
    expect(byId(readStamps(fooled(31)), "fooled-blind-spot").progress?.have).toBe(10);
  });

  it("earns Mind over model only ahead of Atlas's sureness over fifty pairs", () => {
    const short = byId(readStamps(fooled(0, fooledRead(49, 40, 20))), "fooled-mind-over-model");
    expect(short.earned).toBe(false);
    expect(short.progress?.have).toBe(49);
    expect(short.note).toBe("Pairs right so far: yours 40, Atlas's own sureness 20");

    const ahead = byId(readStamps(fooled(0, fooledRead(50, 31, 30))), "fooled-mind-over-model");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Pairs right over 50 pairs: yours 31, Atlas's own sureness 30");

    const level = byId(readStamps(fooled(0, fooledRead(50, 30, 30))), "fooled-mind-over-model");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Pairs right over 50 pairs: yours 30, Atlas's own sureness 30. Pick on to pull ahead.",
    );

    const behind = byId(readStamps(fooled(0, fooledRead(60, 20, 45))), "fooled-mind-over-model");
    expect(behind.earned).toBe(false);
  });

  it("never counts dead heats toward the fifty pairs", () => {
    const stamp = byId(readStamps(fooled(0, fooledRead(45, 45, 0, 10))), "fooled-mind-over-model");
    expect(stamp.earned).toBe(false);
    expect(stamp.progress?.have).toBe(45);
  });
});

describe("loadFooledSources", () => {
  beforeEach(() => localStorage.clear());

  const run = (streak: number, ended: "miss" | null = "miss") => ({
    streak,
    atlasRight: 0,
    atlasPlayed: streak,
    ended,
  });

  it("is empty in a fresh browser", () => {
    expect(loadFooledSources()).toEqual({ bestRun: 0, read: emptyFooledRead() });
  });

  it("takes the longest of the free runs' best and today's runs, one still going too", () => {
    localStorage.setItem(BEST_FOOLED_KEY, "4");
    rememberFooledDay("2026-11-09", run(7));
    expect(loadFooledSources().bestRun).toBe(7);
    // Today's run is still going, eleven pairs in: those picks were all right.
    rememberFooledDay(TODAY, run(11, null));
    expect(loadFooledSources().bestRun).toBe(11);
  });

  it("reads every pair as what fools Atlas keeps them", () => {
    recordFooledRead(judgeFooled("b", 5, 200), judgeFooled("a", 5, 200), 5, 200);
    recordFooledRead(judgeFooled("a", 100, 110), null, 100, 110);
    const { read } = loadFooledSources();
    expect(read.bands.map((t) => t.pairs)).toEqual([0, 0, 1]);
    expect(read.ties).toBe(1);
  });
});

/** Odds over `photos` photos with both sides' points; the bands play no part in the stamps. */
const hedgeOdds = (photos: number, you: number, atlas: number, scored = photos): HedgeOdds => ({
  ...emptyHedgeOdds(),
  photos,
  scored: { photos: scored, you, atlas },
});

describe("Hedge your bets stamps", () => {
  const hedge = (bestGame: number, odds: HedgeOdds = emptyHedgeOdds()) =>
    sources({ hedge: { bestGame, odds } });

  it("lists both under Hedge your bets, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "hedge");
    expect(stamps.map((s) => s.id)).toEqual(["hedge-high-roller", "hedge-bookmaker"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "hedge-high-roller").progress).toEqual({
      have: 0,
      need: HEDGE_GAME_STAMP,
      unit: ["point", "points"],
    });
    expect(byId(stamps, "hedge-high-roller").how).toBe(
      "Score 4,000 points or more in one whole Hedge your bets game",
    );
    expect(byId(stamps, "hedge-bookmaker").progress).toEqual({
      have: 0,
      need: HEDGE_READ_PHOTOS,
      unit: ["photo bet on", "photos bet on"],
    });
    expect(byId(stamps, "hedge-bookmaker").note).toBeNull();
  });

  it("earns High roller at 4,000 points in a game, never counting past it", () => {
    const short = byId(readStamps(hedge(3999)), "hedge-high-roller");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 point to go");
    expect(toGo(byId(readStamps(hedge(2750)), "hedge-high-roller").progress!)).toBe(
      "1,250 points to go",
    );
    expect(byId(readStamps(hedge(4000)), "hedge-high-roller").earned).toBe(true);
    expect(byId(readStamps(hedge(4870)), "hedge-high-roller").progress?.have).toBe(4000);
  });

  it("earns Bookmaker only ahead of Atlas's points over twenty-five photos", () => {
    const short = byId(readStamps(hedge(0, hedgeOdds(24, 20000, 15000))), "hedge-bookmaker");
    expect(short.earned).toBe(false);
    expect(short.progress?.have).toBe(24);
    expect(short.note).toBe("Points so far: yours 20,000, Atlas's probabilities 15,000");

    const ahead = byId(readStamps(hedge(0, hedgeOdds(25, 20001, 20000))), "hedge-bookmaker");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Points over 25 photos: yours 20,001, Atlas's probabilities 20,000");

    const level = byId(readStamps(hedge(0, hedgeOdds(25, 20000, 20000))), "hedge-bookmaker");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Points over 25 photos: yours 20,000, Atlas's probabilities 20,000. Bet on to pull ahead.",
    );

    const behind = byId(readStamps(hedge(0, hedgeOdds(40, 20000, 30000))), "hedge-bookmaker");
    expect(behind.earned).toBe(false);
  });

  it("counts only photos scored, not bets kept before points were", () => {
    const stamp = byId(readStamps(hedge(0, hedgeOdds(30, 9000, 8000, 10))), "hedge-bookmaker");
    expect(stamp.earned).toBe(false);
    expect(stamp.progress?.have).toBe(10);
  });
});

describe("loadHedgeSources", () => {
  beforeEach(() => localStorage.clear());

  /** A bet on photo `id`, scored by the game's own rule. */
  const bet = (id: string, chips: number[], atlasChips = [4, 3, 2, 1], right = 0): HedgeResult => ({
    id,
    options: ["FR", "BE", "CH", "LU"],
    chips,
    atlasChips,
    right,
    score: hedgeScore(chips, right)!,
    atlasScore: hedgeScore(atlasChips, right)!,
  });
  const game = (chips: number[], n = 5) => Array.from({ length: n }, (_, i) => bet(`p${i}`, chips));

  it("is empty in a fresh browser", () => {
    expect(loadHedgeSources()).toEqual({ bestGame: 0, odds: emptyHedgeOdds() });
  });

  it("takes the most of the free best and today's games bet through, never one half-bet", () => {
    localStorage.setItem(BEST_HEDGE_KEY, "3100");
    // Nine chips on the right country, one on another: 990 a photo, 4,950 a game.
    rememberHedgeDay("2026-11-09", game([9, 1, 0, 0]));
    expect(loadHedgeSources().bestGame).toBe(4950);
    // A day still being bet scores more per photo, but isn't a whole game yet.
    rememberHedgeDay(TODAY, game([10, 0, 0, 0], 4));
    expect(loadHedgeSources().bestGame).toBe(4950);
  });

  it("reads both sides' points as your odds keeps them", () => {
    recordHedgeOdds(bet("a", [10, 0, 0, 0]));
    recordHedgeOdds(bet("b", [0, 10, 0, 0]));
    const { odds } = loadHedgeSources();
    expect(odds.scored).toEqual({
      photos: 2,
      you: 1000,
      atlas: 2 * hedgeScore([4, 3, 2, 1], 0)!,
    });
  });
});

/** `n` logged boards with `you` and `atlas` right pairs on each (0 to 5, the first ones right). */
const matchLog = (n: number, you: number, atlas: number): MatchBoardLog[] => {
  // The first `right` photos keep their own place; the rest pass theirs along in a ring.
  const pairing = (right: number) =>
    [0, 1, 2, 3, 4].map((i) => (i < right ? i : right + ((i - right + 1) % (5 - right))));
  return Array.from({ length: n }, () => ({
    countries: ["SE", "NO", "FI", "DK", "IS"],
    you: pairing(you),
    atlas: pairing(atlas),
  }));
};

describe("Match up stamps", () => {
  const match = (bestGame: number, boards: MatchBoardLog[] = []) =>
    sources({ match: { bestGame, boards } });

  it("lists both under Match up, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "match");
    expect(stamps.map((s) => s.id)).toEqual(["match-perfect", "match-fine-print"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "match-perfect").progress).toEqual({
      have: 0,
      need: 15,
      unit: ["pair", "pairs"],
    });
    expect(byId(stamps, "match-perfect").how).toBe(
      "Pair all 15 photos right in one whole Match up game",
    );
    expect(byId(stamps, "match-fine-print").progress).toEqual({
      have: 0,
      need: 10,
      unit: ["board locked", "boards locked"],
    });
    expect(byId(stamps, "match-fine-print").note).toBeNull();
  });

  it("earns Perfect match only for all fifteen pairs", () => {
    const short = byId(readStamps(match(14)), "match-perfect");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 pair to go");
    expect(byId(readStamps(match(15)), "match-perfect").earned).toBe(true);
  });

  it("builds the ring pairings the tests rely on", () => {
    const [b] = matchLog(1, 2, 0);
    expect(b.you).toEqual([0, 1, 3, 4, 2]);
    expect(b.atlas).toEqual([1, 2, 3, 4, 0]);
    expect(new Set(b.you).size).toBe(5);
  });

  it("waits for ten boards before Fine print, counting the right pairs so far", () => {
    const stamp = byId(readStamps(match(0, matchLog(9, 5, 2))), "match-fine-print");
    expect(stamp.earned).toBe(false);
    expect(stamp.progress?.have).toBe(9);
    expect(stamp.note).toBe("Right pairs so far: yours 45 of 45, Atlas's pins 18");
  });

  it("earns Fine print once your right pairs beat Atlas's pins over ten boards", () => {
    const boards = [...matchLog(9, 3, 3), ...matchLog(1, 5, 3)];
    const stamp = byId(readStamps(match(0, boards)), "match-fine-print");
    expect(stamp.earned).toBe(true);
    expect(stamp.progress).toBeNull();
    expect(stamp.note).toBe("Right pairs over 10 boards: yours 32 of 50, Atlas's pins 30");
  });

  it("doesn't count a level score, or one behind, as out-pairing", () => {
    const level = byId(readStamps(match(0, matchLog(10, 3, 3))), "match-fine-print");
    expect(level.earned).toBe(false);
    expect(level.progress).toBeNull();
    expect(level.note).toBe(
      "Right pairs over 10 boards: yours 30 of 50, Atlas's pins 30. Pair on to pull ahead.",
    );
    expect(byId(readStamps(match(0, matchLog(12, 2, 4))), "match-fine-print").earned).toBe(false);
  });
});

describe("loadMatchSources", () => {
  beforeEach(() => localStorage.clear());

  const ids = (b: number) => [0, 1, 2, 3, 4].map((i) => `p${b}${i}`);
  /** A locked board with `right` of your pairs right (the first ones) and Atlas's all right. */
  const board = (b: number, right: number): LockedBoard => {
    const own = ids(b);
    const pairs = Object.fromEntries(
      own.map((id, i) => [id, own[i < right ? i : right + ((i - right + 1) % (5 - right))]]),
    );
    return { ids: own, pairs, atlas: Object.fromEntries(own.map((id) => [id, id])) };
  };

  it("is empty in a fresh browser", () => {
    expect(loadMatchSources()).toEqual({ bestGame: 0, boards: [] });
  });

  it("takes the most of the free best and today's games locked through, never one half-done", () => {
    localStorage.setItem(BEST_MATCH_KEY, "11");
    rememberMatchDay("2026-11-09", [board(0, 5), board(1, 5), board(2, 3)]);
    expect(loadMatchSources().bestGame).toBe(13);
    // Two perfect boards today, but the third isn't locked yet.
    rememberMatchDay(TODAY, [board(3, 5), board(4, 5)]);
    expect(loadMatchSources().bestGame).toBe(13);
    rememberMatchDay(TODAY, [board(3, 5), board(4, 5), board(5, 5)]);
    expect(loadMatchSources().bestGame).toBe(15);
  });

  it("reads every board as your mix-ups keeps them", () => {
    const pool = Object.fromEntries(ids(0).map((id, i) => [id, ["se", "no", "fi", "dk", "is"][i]]));
    keepMatchBoard(board(0, 2), pool);
    expect(loadMatchSources().boards).toEqual([
      {
        countries: ["SE", "NO", "FI", "DK", "IS"],
        you: [0, 1, 3, 4, 2],
        atlas: [0, 1, 2, 3, 4],
      },
    ]);
  });
});

describe("Think like Atlas stamps", () => {
  const think = (bestGame: number, read: ThinkRead = {}) => sources({ think: { bestGame, read } });
  const read = (photos: number, youKm: number, missKm: number): ThinkRead => ({
    Europe: { photos, youKm, missKm, nearer: 0 },
  });

  it("lists both under Think like Atlas, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "think");
    expect(stamps.map((s) => s.id)).toEqual(["think-model-student", "think-inside-job"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "think-model-student").progress).toEqual({
      have: 0,
      need: 20000,
      unit: ["point", "points"],
    });
    expect(byId(stamps, "think-model-student").how).toBe(
      "Score 20,000 points or more in one whole Think like Atlas game",
    );
    expect(byId(stamps, "think-inside-job").progress).toEqual({
      have: 0,
      need: 25,
      unit: ["photo guessed", "photos guessed"],
    });
    expect(byId(stamps, "think-inside-job").note).toBeNull();
  });

  it("earns Model student at 20,000 points", () => {
    const short = byId(readStamps(think(19999)), "think-model-student");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 point to go");
    expect(byId(readStamps(think(20000)), "think-model-student").earned).toBe(true);
    expect(byId(readStamps(think(24100)), "think-model-student").progress?.have).toBe(20000);
  });

  it("waits for 25 photos before Inside job, noting both averages so far", () => {
    const stamp = byId(readStamps(think(0, read(24, 2400, 24000))), "think-inside-job");
    expect(stamp.earned).toBe(false);
    expect(stamp.progress?.have).toBe(24);
    expect(stamp.note).toBe(
      "So far: your pins 100 km from Atlas's on average, Atlas's 1,000 km from the truth",
    );
  });

  it("earns Inside job once your pins sit nearer Atlas's than the truth over 25 photos", () => {
    const stamp = byId(readStamps(think(0, read(25, 2500, 25000))), "think-inside-job");
    expect(stamp.earned).toBe(true);
    expect(stamp.progress).toBeNull();
    expect(stamp.note).toBe(
      "Over 25 photos: your pins 100 km from Atlas's on average, Atlas's 1,000 km from the truth",
    );
  });

  it("doesn't count level or further as nearer", () => {
    const level = byId(readStamps(think(0, read(25, 25000, 25000))), "think-inside-job");
    expect(level.earned).toBe(false);
    expect(level.progress).toBeNull();
    expect(level.note).toMatch(/\. Read on to get nearer\.$/);
    expect(byId(readStamps(think(0, read(30, 60000, 30000))), "think-inside-job").earned).toBe(
      false,
    );
  });
});

describe("loadThinkSources", () => {
  beforeEach(() => localStorage.clear());

  const ATLAS = { lng: 0, lat: 0 };
  const TRUTH = { lng: 0, lat: 9 };
  /** A guess right on Atlas's pin, or on the real place. */
  const guess = (id: string, onAtlas: boolean) =>
    thinkRound(id, onAtlas ? ATLAS : TRUTH, ATLAS, TRUTH);

  it("is empty in a fresh browser", () => {
    expect(loadThinkSources()).toEqual({ bestGame: 0, read: {} });
  });

  it("takes the most of the free best and today's games guessed through, never one half-done", () => {
    localStorage.setItem(BEST_THINK_KEY, "12000");
    rememberThinkDay(
      "2026-11-09",
      ["a", "b", "c", "d"].map((id) => guess(id, true)).concat(guess("e", false)),
    );
    const day = 20000 + guess("e", false).score;
    expect(loadThinkSources().bestGame).toBe(day);
    // Four right on Atlas today, but the fifth isn't guessed yet.
    rememberThinkDay(
      TODAY,
      ["f", "g", "h", "i"].map((id) => guess(id, true)),
    );
    expect(loadThinkSources().bestGame).toBe(day);
  });

  it("reads every photo as how you read Atlas keeps them", () => {
    recordThinkRead(guess("a", true), "FR");
    expect(loadThinkSources().read).toEqual({
      Europe: { photos: 1, youKm: 0, missKm: guess("a", true).missKm, nearer: 1 },
    });
  });
});

describe("Photo by photo stamps", () => {
  const pbp = (bestGame: number, calls: PbpCalls = {}) => sources({ pbp: { bestGame, calls } });
  /** `n` countries in Europe, you right on the `you`th photo, Atlas on the `atlas`th. */
  const calls = (n: number, you: number, atlas: number): PbpCalls => {
    const at = (k: number) => Array.from({ length: 4 }, (_, i) => (i === k - 1 ? n : 0));
    return {
      Europe: {
        you: { calls: at(you), right: at(you) },
        atlas: { calls: at(atlas), right: at(atlas) },
      },
    };
  };

  it("lists both under Photo by photo, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "pbp");
    expect(stamps.map((s) => s.id)).toEqual(["pbp-first-look", "pbp-quick-draw"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "pbp-first-look").progress).toEqual({
      have: 0,
      need: 20,
      unit: ["point", "points"],
    });
    expect(byId(stamps, "pbp-first-look").how).toBe(
      "Name every country right on its first photo in one whole Photo by photo game, 20 points",
    );
    expect(byId(stamps, "pbp-quick-draw").progress).toEqual({
      have: 0,
      need: 25,
      unit: ["country named", "countries named"],
    });
    expect(byId(stamps, "pbp-quick-draw").note).toBeNull();
  });

  it("earns First look only for a perfect game", () => {
    const short = byId(readStamps(pbp(19)), "pbp-first-look");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 point to go");
    expect(byId(readStamps(pbp(20)), "pbp-first-look").earned).toBe(true);
  });

  it("waits for 25 countries before Quick draw, noting both scores so far", () => {
    const stamp = byId(readStamps(pbp(0, calls(24, 1, 2))), "pbp-quick-draw");
    expect(stamp.earned).toBe(false);
    expect(stamp.progress?.have).toBe(24);
    expect(stamp.note).toBe("So far: you 96 points, Atlas 72");
  });

  it("earns Quick draw once you out-score Atlas over 25 countries, and not when level or behind", () => {
    const ahead = byId(readStamps(pbp(0, calls(25, 1, 2))), "pbp-quick-draw");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 25 countries: you 100 points, Atlas 75");
    const level = byId(readStamps(pbp(0, calls(25, 2, 2))), "pbp-quick-draw");
    expect(level.earned).toBe(false);
    expect(level.note).toMatch(/\. Call on to pull ahead\.$/);
    expect(byId(readStamps(pbp(0, calls(30, 3, 1))), "pbp-quick-draw").earned).toBe(false);
  });
});

describe("loadPbpSources", () => {
  beforeEach(() => localStorage.clear());

  const named = (country: string, shown: number, right = true): PbpResult => ({
    country,
    picked: right ? country : "XX",
    shown,
    points: pbpPoints(shown, right),
    atlas: null,
  });

  it("is empty in a fresh browser", () => {
    expect(loadPbpSources()).toEqual({ bestGame: 0, calls: {} });
  });

  it("takes the most of the free best and today's games named through, never one half-done", () => {
    localStorage.setItem(BEST_PBP_KEY, "12");
    rememberPbpDay("2026-11-09", [
      named("FR", 1),
      named("DE", 1),
      named("IT", 1),
      named("ES", 2),
      named("PT", 1, false),
    ]);
    expect(loadPbpSources().bestGame).toBe(15);
    rememberPbpDay(
      TODAY,
      ["FR", "DE", "IT", "ES"].map((c) => named(c, 1)),
    );
    expect(loadPbpSources().bestGame).toBe(15);
  });

  it("reads every country as how early you call it keeps them", () => {
    recordPbpCall(named("FR", 2));
    expect(loadPbpSources().calls).toEqual({
      Europe: {
        you: { calls: [0, 1, 0, 0], right: [0, 1, 0, 0] },
        atlas: { calls: [0, 0, 0, 0], right: [0, 0, 0, 0] },
      },
    });
  });
});

describe("Push your luck stamps", () => {
  /** `photos` photos each side, every one a banked continent for Atlas and `you` kept apiece. */
  const side = (photos: number, banked: number): LuckSide => ({
    ...EMPTY_SIDE,
    photos,
    continentRight: photos,
    toCountry: photos,
    countryRight: photos,
    countryPoints: photos * banked,
  });
  const luck = (mostPaid: number, you?: LuckSide, atlas?: LuckSide) =>
    sources({ luck: { mostPaid, stops: { you: you ?? EMPTY_SIDE, atlas: atlas ?? EMPTY_SIDE } } });

  it("lists both under Push your luck, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "luck");
    expect(stamps.map((s) => s.id)).toEqual(["luck-all-in", "luck-house-edge"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "luck-all-in").progress).toEqual({
      have: 0,
      need: 5,
      unit: ["paying pin", "paying pins"],
    });
    expect(byId(stamps, "luck-all-in").how).toBe(
      "Take all 5 photos of one whole Push your luck game to a pin that pays",
    );
    expect(byId(stamps, "luck-house-edge").progress).toEqual({
      have: 0,
      need: 25,
      unit: ["photo played", "photos played"],
    });
    expect(byId(stamps, "luck-house-edge").note).toBeNull();
  });

  it("earns All in only when every photo of a game paid all the way", () => {
    const short = byId(readStamps(luck(4)), "luck-all-in");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 paying pin to go");
    expect(byId(readStamps(luck(5)), "luck-all-in").earned).toBe(true);
  });

  it("waits for 25 photos before House edge, noting what each side kept so far", () => {
    const stamp = byId(readStamps(luck(0, side(24, 3000), side(24, 1000))), "luck-house-edge");
    expect(stamp.earned).toBe(false);
    expect(stamp.progress?.have).toBe(24);
    expect(toGo(stamp.progress!)).toBe("1 photo played to go");
    expect(stamp.note).toBe("So far: you kept 72,000 points, Atlas 24,000");
  });

  it("earns House edge once you keep more than Atlas over 25 photos, not when level or behind", () => {
    const ahead = byId(readStamps(luck(0, side(25, 3000), side(25, 1000))), "luck-house-edge");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 25 photos: you kept 75,000 points, Atlas 25,000");
    const level = byId(readStamps(luck(0, side(25, 3000), side(25, 3000))), "luck-house-edge");
    expect(level.earned).toBe(false);
    expect(level.note).toMatch(/\. Play on to pull ahead\.$/);
    const behind = luck(0, side(30, 1000), side(30, 3000));
    expect(byId(readStamps(behind), "luck-house-edge").earned).toBe(false);
  });

  it("counts a photo Atlas sat out as nothing kept for it", () => {
    const stamp = byId(readStamps(luck(0, side(25, 1000), EMPTY_SIDE)), "luck-house-edge");
    expect(stamp.earned).toBe(true);
    expect(stamp.note).toBe("Over 25 photos: you kept 25,000 points, Atlas 0");
  });
});

describe("loadLuckSources", () => {
  beforeEach(() => localStorage.clear());

  const pin = (km: number): LuckPlay => ({ went: 3, right: km <= 1000, km });
  const photo = (id: string, play: LuckPlay): LuckResult => ({
    id,
    play,
    points: luckPoints(play),
    at: play.went === 3 ? { lng: 2, lat: 48 } : null,
    atlas: null,
  });
  const banked: LuckPlay = { went: 2, right: true, km: null };

  it("is empty in a fresh browser", () => {
    expect(loadLuckSources()).toEqual({ mostPaid: 0, stops: EMPTY_STOPS });
  });

  it("takes the most of the free games and today's games played through, never one half-done", () => {
    localStorage.setItem(BEST_LUCK_PAID_KEY, "2");
    rememberLuckDay("2026-11-09", [
      photo("a", pin(10)),
      photo("b", pin(200)),
      photo("c", pin(900)),
      photo("d", pin(1500)),
      photo("e", banked),
    ]);
    expect(loadLuckSources().mostPaid).toBe(3);
    rememberLuckDay(
      TODAY,
      ["a", "b", "c", "d"].map((id) => photo(id, pin(10))),
    );
    expect(loadLuckSources().mostPaid).toBe(3);
  });

  it("reads every photo as when to stop counts them", () => {
    recordLuckStop(photo("a", banked));
    const { stops } = loadLuckSources();
    expect(stops.you.photos).toBe(1);
    expect(stops.you.countryPoints).toBe(3000);
    expect(stops.atlas).toEqual(EMPTY_SIDE);
  });
});

describe("Second opinion stamps", () => {
  /** `photos` photos with Atlas scoring `atlas` apiece; you moved `moved` and scored `you` on those. */
  const tally = (photos: number, atlas: number, moved = 0, you = atlas): OverruleTally => ({
    ...EMPTY_OVERRULE,
    photos,
    moved,
    keepPoints: photos * atlas,
    movedPoints: moved * you,
    movedAtlasPoints: moved * atlas,
  });
  const second = (mostSharp: number, overrule: OverruleTally = EMPTY_OVERRULE) =>
    sources({ second: { mostSharp, overrule } });

  it("lists both under Second opinion, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "second");
    expect(stamps.map((s) => s.id)).toEqual(["second-good-call", "second-overruled"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "second-good-call").progress).toEqual({
      have: 0,
      need: 3,
      unit: ["pin moved nearer", "pins moved nearer"],
    });
    expect(byId(stamps, "second-good-call").how).toBe(
      "Move at least 3 of Atlas's pins in one whole Second opinion game and land every pin you move nearer than Atlas's",
    );
    expect(byId(stamps, "second-overruled").progress).toEqual({
      have: 0,
      need: 25,
      unit: ["photo played", "photos played"],
    });
    expect(byId(stamps, "second-overruled").note).toBeNull();
  });

  it("earns Good call once a game moves three pins, every one nearer", () => {
    const short = byId(readStamps(second(2)), "second-good-call");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 pin moved nearer to go");
    const earned = byId(readStamps(second(5)), "second-good-call");
    expect(earned.earned).toBe(true);
    expect(earned.progress?.have).toBe(3);
  });

  it("waits for 25 photos before Overruled, noting both sides so far", () => {
    const stamp = byId(readStamps(second(0, tally(24, 1000, 4, 4000))), "second-overruled");
    expect(stamp.earned).toBe(false);
    expect(toGo(stamp.progress!)).toBe("1 photo played to go");
    expect(stamp.note).toBe("So far: you 36,000 points, Atlas 24,000");
  });

  it("earns Overruled once you out-score Atlas over 25 photos, not when level or behind", () => {
    const ahead = byId(readStamps(second(0, tally(25, 1000, 1, 1001))), "second-overruled");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 25 photos: you 25,001 points, Atlas 25,000");
    // Keeping every pin scores exactly what Atlas does.
    const kept = byId(readStamps(second(0, tally(30, 1000))), "second-overruled");
    expect(kept.earned).toBe(false);
    expect(kept.note).toBe(
      "Over 30 photos: you 30,000 points, Atlas 30,000. Move a pin when you know better.",
    );
    const behind = byId(readStamps(second(0, tally(25, 1000, 5, 0))), "second-overruled");
    expect(behind.earned).toBe(false);
  });
});

describe("loadSecondSources", () => {
  beforeEach(() => localStorage.clear());

  const LONDON = { lng: -0.1276, lat: 51.5072 };
  const PARIS = { lng: 2.3522, lat: 48.8566 };
  const MADRID = { lng: -3.7038, lat: 40.4168 };
  // Taken in London, pinned by Atlas in Paris.
  const nearer = (id: string) => secondRound(id, LONDON, PARIS, LONDON, false);
  const further = (id: string) => secondRound(id, MADRID, PARIS, LONDON, false);
  const kept = (id: string) => secondRound(id, PARIS, PARIS, LONDON, true);

  it("is empty in a fresh browser", () => {
    expect(loadSecondSources()).toEqual({ mostSharp: 0, overrule: EMPTY_OVERRULE });
  });

  it("takes the most of the free games and today's games played through, never one half-done", () => {
    localStorage.setItem(BEST_SECOND_SHARP_KEY, "2");
    rememberSecondDay("2026-11-09", [nearer("a"), kept("b"), nearer("c"), nearer("d"), kept("e")]);
    expect(loadSecondSources().mostSharp).toBe(3);
    // A whole day with one pin moved further counts none; a half-done day counts nothing yet.
    rememberSecondDay("2026-11-08", ["a", "b", "c", "d"].map(nearer).concat(further("e")));
    rememberSecondDay(TODAY, ["a", "b", "c", "d"].map(nearer));
    expect(loadSecondSources().mostSharp).toBe(3);
  });

  it("reads every photo as when to overrule counts them", () => {
    recordSecondOverrule(nearer("a"), "GB", 0.9);
    recordSecondOverrule(kept("b"), "GB", 0.9);
    const { overrule } = loadSecondSources();
    expect(overrule.photos).toBe(2);
    expect(overrule.moved).toBe(1);
    expect(overrule.helped).toBe(1);
  });
});

describe("Same country? stamps", () => {
  /** `pairs` pairs, Atlas playing `played` of them; right calls on those pairs, yours and its. */
  const tally = (pairs: number, played: number, you: number, atlas: number): BorderTally => ({
    pairs,
    right: you,
    atlasPlayed: played,
    atlasRight: atlas,
    rightWhereAtlas: you,
  });
  const same = (mostRight: number, borders: BorderTally = EMPTY_BORDERS) =>
    sources({ same: { mostRight, borders } });

  it("lists both under Same country?, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "same");
    expect(stamps.map((s) => s.id)).toEqual(["same-border-sense", "same-border-guard"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "same-border-sense").progress).toEqual({
      have: 0,
      need: 8,
      unit: ["right call", "right calls"],
    });
    expect(byId(stamps, "same-border-sense").how).toBe(
      "Call all 8 pairs right in one whole Same country? game",
    );
    expect(byId(stamps, "same-border-guard").progress).toEqual({
      have: 0,
      need: 40,
      unit: ["pair called", "pairs called"],
    });
    expect(byId(stamps, "same-border-guard").note).toBeNull();
  });

  it("earns Border sense only for all eight right", () => {
    const short = byId(readStamps(same(7)), "same-border-sense");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 right call to go");
    const earned = byId(readStamps(same(8)), "same-border-sense");
    expect(earned.earned).toBe(true);
    expect(earned.progress?.have).toBe(8);
    // A forged count past a game's pairs reads as a whole game, never more.
    expect(byId(readStamps(same(12)), "same-border-sense").progress?.have).toBe(8);
  });

  it("waits for 40 pairs before Border guard, noting both sides so far", () => {
    const stamp = byId(readStamps(same(0, tally(39, 30, 25, 20))), "same-border-guard");
    expect(stamp.earned).toBe(false);
    expect(toGo(stamp.progress!)).toBe("1 pair called to go");
    expect(stamp.note).toBe("So far, on the 30 Atlas played, you called 25 right, Atlas 20");
    // No note while Atlas has sat every pair out: there is nothing to set you against.
    expect(byId(readStamps(same(0, tally(3, 0, 2, 0))), "same-border-guard").note).toBeNull();
  });

  it("earns Border guard once you out-call Atlas over 40 pairs, not when level or behind", () => {
    const ahead = byId(readStamps(same(0, tally(40, 36, 30, 29))), "same-border-guard");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 40 pairs, on the 36 Atlas played, you called 30 right, Atlas 29");
    const level = byId(readStamps(same(0, tally(44, 36, 29, 29))), "same-border-guard");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Over 44 pairs, on the 36 Atlas played, you called 29 right, Atlas 29. Look for what changes at a border.",
    );
    expect(byId(readStamps(same(0, tally(40, 36, 20, 29))), "same-border-guard").earned).toBe(
      false,
    );
  });

  it("sets you against Atlas only on the pairs it played, not every pair you called", () => {
    // 40 right of 50, but only 10 of the 20 Atlas played, where it called 15.
    const borders = { ...tally(50, 20, 10, 15), right: 40 };
    expect(byId(readStamps(same(0, borders)), "same-border-guard").earned).toBe(false);
  });
});

describe("loadSameSources", () => {
  beforeEach(() => localStorage.clear());

  /** A one-country pair in France, or a France–Germany pair; Atlas picks France for both. */
  const pair = (i: number, sameCountry: boolean, call: boolean): SameDayCall => ({
    ids: [`a${i}`, `b${i}`],
    countries: sameCountry ? ["FR", "FR"] : ["FR", "DE"],
    call,
    atlas: ["FR", "FR"],
  });
  const allRight = Array.from({ length: 8 }, (_, i) => pair(i, i % 2 === 0, i % 2 === 0));

  it("is empty in a fresh browser", () => {
    expect(loadSameSources()).toEqual({ mostRight: 0, borders: EMPTY_BORDERS });
  });

  it("takes the most of the free best and whole days, judged again, never a half-done day", () => {
    localStorage.setItem(BEST_SAME_KEY, "6");
    expect(loadSameSources().mostRight).toBe(6);
    // A half-done day of right calls counts nothing yet.
    rememberSameDay(TODAY, allRight.slice(0, 7));
    expect(loadSameSources().mostRight).toBe(6);
    rememberSameDay("2026-11-09", allRight);
    expect(loadSameSources().mostRight).toBe(8);
  });

  it("adds both kinds of pair from where borders blur", () => {
    const one = pair(0, true, true);
    const two = pair(1, false, true);
    recordSameBorders(judgeSame(one.call, one.countries, one.atlas), one.countries);
    recordSameBorders(judgeSame(two.call, two.countries, two.atlas), two.countries);
    expect(loadSameSources().borders).toEqual({
      pairs: 2,
      right: 1,
      atlasPlayed: 2,
      atlasRight: 1,
      rightWhereAtlas: 1,
    });
  });
});

describe("Find the country stamps", () => {
  /** `rounds` rounds, Atlas playing `played` of them; finds on those rounds, yours and its. */
  const tally = (rounds: number, played: number, you: number, atlas: number): FindTally => ({
    rounds,
    found: you,
    atlasPlayed: played,
    atlasFound: atlas,
    foundWhereAtlas: you,
  });
  const find = (mostFound: number, rounds: FindTally = findLogTotals([])) =>
    sources({ find: { mostFound, rounds } });

  it("lists both under Find the country, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "find");
    expect(stamps.map((s) => s.id)).toEqual(["find-pathfinder", "find-scout"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "find-pathfinder").progress).toEqual({
      have: 0,
      need: 8,
      unit: ["country found", "countries found"],
    });
    expect(byId(stamps, "find-pathfinder").how).toBe(
      "Find all 8 countries in one whole Find the country game",
    );
    expect(byId(stamps, "find-scout").progress).toEqual({
      have: 0,
      need: 40,
      unit: ["round played", "rounds played"],
    });
    expect(byId(stamps, "find-scout").note).toBeNull();
  });

  it("earns Pathfinder only for all eight found", () => {
    const short = byId(readStamps(find(7)), "find-pathfinder");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 country found to go");
    const earned = byId(readStamps(find(8)), "find-pathfinder");
    expect(earned.earned).toBe(true);
    expect(earned.progress?.have).toBe(8);
    // A forged count past a game's rounds reads as a whole game, never more.
    expect(byId(readStamps(find(30)), "find-pathfinder").progress?.have).toBe(8);
  });

  it("waits for 40 rounds before Scout, noting both sides so far", () => {
    const stamp = byId(readStamps(find(0, tally(39, 30, 25, 20))), "find-scout");
    expect(stamp.earned).toBe(false);
    expect(toGo(stamp.progress!)).toBe("1 round played to go");
    expect(stamp.note).toBe("So far, on the 30 Atlas played, you found 25, Atlas 20");
    // No note while Atlas has sat every round out: there is nothing to set you against.
    expect(byId(readStamps(find(0, tally(3, 0, 2, 0))), "find-scout").note).toBeNull();
  });

  it("earns Scout once you out-find Atlas over 40 rounds, not when level or behind", () => {
    const ahead = byId(readStamps(find(0, tally(40, 36, 30, 29))), "find-scout");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 40 rounds, on the 36 Atlas played, you found 30, Atlas 29");
    const level = byId(readStamps(find(0, tally(44, 36, 29, 29))), "find-scout");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Over 44 rounds, on the 36 Atlas played, you found 29, Atlas 29. Your map lists who you mistake for whom.",
    );
    expect(byId(readStamps(find(0, tally(40, 36, 20, 29))), "find-scout").earned).toBe(false);
  });

  it("sets you against Atlas only on the rounds it played, not every round you found", () => {
    // 40 found of 50, but only 10 of the 20 Atlas played, where it found 15.
    const rounds = { ...tally(50, 20, 10, 15), found: 40 };
    expect(byId(readStamps(find(0, rounds)), "find-scout").earned).toBe(false);
  });
});

describe("loadFindSources", () => {
  beforeEach(() => localStorage.clear());

  const COUNTRIES = ["FR", "ES", "PT", "IT"];
  /** A round asking for France, its photo first; Atlas gave France weight on that photo only. */
  const tap = (i: number, pick: number): FindDayTap => ({
    country: "FR",
    ids: [0, 1, 2, 3].map((j) => `r${i}-${j}`),
    countries: COUNTRIES,
    pick,
    atlas: [0.6, 0, 0, 0],
  });
  const allFound = Array.from({ length: 8 }, (_, i) => tap(i, 0));

  it("is empty in a fresh browser", () => {
    expect(loadFindSources()).toEqual({ mostFound: 0, rounds: findLogTotals([]) });
  });

  it("takes the most of the free best and whole days, judged again, never a half-done day", () => {
    localStorage.setItem(BEST_FIND_KEY, "6");
    expect(loadFindSources().mostFound).toBe(6);
    // A half-done day of finds counts nothing yet.
    rememberFindDay(TODAY, allFound.slice(0, 7));
    expect(loadFindSources().mostFound).toBe(6);
    // A whole day with one round missed is seven, not eight.
    rememberFindDay("2026-11-08", [...allFound.slice(0, 7), tap(7, 2)]);
    expect(loadFindSources().mostFound).toBe(7);
    rememberFindDay("2026-11-09", allFound);
    expect(loadFindSources().mostFound).toBe(8);
  });

  it("adds every round from who you mistake for whom", () => {
    for (const pick of [0, 1]) {
      const result = judgeFindWeights(
        { country: "FR", ids: ["a", "b", "c", "d"] },
        pick,
        COUNTRIES,
        [0.6, 0, 0, 0],
      )!;
      keepFindRound("FR", COUNTRIES, result);
    }
    expect(loadFindSources().rounds).toEqual({
      rounds: 2,
      found: 1,
      atlasPlayed: 2,
      atlasFound: 2,
      foundWhereAtlas: 1,
    });
  });
});

describe("Next door stamps", () => {
  /** `rounds` rounds, Atlas playing `played` of them; finds on those rounds, yours and its. */
  const tally = (rounds: number, played: number, you: number, atlas: number): NextDoorTally => ({
    rounds,
    found: you,
    atlasPlayed: played,
    atlasFound: atlas,
    foundWhereAtlas: you,
  });
  const door = (mostFound: number, rounds: NextDoorTally = nextDoorTotals([])) =>
    sources({ nextDoor: { mostFound, rounds } });

  it("lists both under Next door, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "next-door");
    expect(stamps.map((s) => s.id)).toEqual(["next-door-good-neighbour", "next-door-surveyor"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "next-door-good-neighbour").progress).toEqual({
      have: 0,
      need: 8,
      unit: ["neighbour found", "neighbours found"],
    });
    expect(byId(stamps, "next-door-good-neighbour").how).toBe(
      "Find all 8 neighbours in one whole Next door game",
    );
    expect(byId(stamps, "next-door-surveyor").progress).toEqual({
      have: 0,
      need: 40,
      unit: ["round played", "rounds played"],
    });
    expect(byId(stamps, "next-door-surveyor").note).toBeNull();
  });

  it("earns Good neighbour only for all eight found", () => {
    const short = byId(readStamps(door(7)), "next-door-good-neighbour");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 neighbour found to go");
    const earned = byId(readStamps(door(8)), "next-door-good-neighbour");
    expect(earned.earned).toBe(true);
    expect(earned.progress?.have).toBe(8);
    // A forged count past a game's rounds reads as a whole game, never more.
    expect(byId(readStamps(door(30)), "next-door-good-neighbour").progress?.have).toBe(8);
  });

  it("waits for 40 rounds before Surveyor, noting both sides so far", () => {
    const stamp = byId(readStamps(door(0, tally(39, 30, 25, 20))), "next-door-surveyor");
    expect(stamp.earned).toBe(false);
    expect(toGo(stamp.progress!)).toBe("1 round played to go");
    expect(stamp.note).toBe("So far, on the 30 Atlas played, you found 25, Atlas 20");
    // No note while Atlas has sat every round out: there is nothing to set you against.
    expect(byId(readStamps(door(0, tally(3, 0, 2, 0))), "next-door-surveyor").note).toBeNull();
  });

  it("earns Surveyor once you out-find Atlas over 40 rounds, not when level or behind", () => {
    const ahead = byId(readStamps(door(0, tally(40, 36, 30, 29))), "next-door-surveyor");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 40 rounds, on the 36 Atlas played, you found 30, Atlas 29");
    const level = byId(readStamps(door(0, tally(44, 36, 29, 29))), "next-door-surveyor");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Over 44 rounds, on the 36 Atlas played, you found 29, Atlas 29. Your map shows your sense of distance.",
    );
    expect(byId(readStamps(door(0, tally(40, 36, 20, 29))), "next-door-surveyor").earned).toBe(
      false,
    );
  });

  it("sets you against Atlas only on the rounds it played, not every round you found", () => {
    // 40 found of 50, but only 10 of the 20 Atlas played, where it found 15.
    const rounds = { ...tally(50, 20, 10, 15), found: 40 };
    expect(byId(readStamps(door(0, rounds)), "next-door-surveyor").earned).toBe(false);
  });
});

describe("loadNextDoorSources", () => {
  beforeEach(() => localStorage.clear());

  const AT = { lng: 2.35, lat: 48.85 };
  // The first of the three is about 110 km away, the others about 560 and 1,110 km.
  const PLACES = [1, 5, 10].map((d) => ({ lng: 2.35, lat: 48.85 - d }));
  /** A round with the first of the three nearest; Atlas pinned all four where they were taken. */
  const tap = (i: number, pick: number): NextDoorDayTap => ({
    anchor: `a${i}`,
    ids: [0, 1, 2].map((j) => `r${i}-${j}`),
    at: AT,
    places: PLACES,
    pick,
    atlas: [AT, ...PLACES],
  });
  const allFound = Array.from({ length: 8 }, (_, i) => tap(i, 0));

  it("is empty in a fresh browser", () => {
    expect(loadNextDoorSources()).toEqual({ mostFound: 0, rounds: nextDoorTotals([]) });
  });

  it("takes the most of the free best and whole days, judged again, never a half-done day", () => {
    localStorage.setItem(BEST_NEXT_DOOR_KEY, "6");
    expect(loadNextDoorSources().mostFound).toBe(6);
    // A half-done day of finds counts nothing yet.
    rememberNextDoorDay(TODAY, allFound.slice(0, 7));
    expect(loadNextDoorSources().mostFound).toBe(6);
    // A whole day with one round missed is seven, not eight.
    rememberNextDoorDay("2026-11-08", [...allFound.slice(0, 7), tap(7, 2)]);
    expect(loadNextDoorSources().mostFound).toBe(7);
    rememberNextDoorDay("2026-11-09", allFound);
    expect(loadNextDoorSources().mostFound).toBe(8);
  });

  it("adds every round from your sense of distance", () => {
    for (const pick of [0, 1]) {
      const result: NextDoorResult = {
        answer: 0,
        pick,
        correct: pick === 0,
        km: [111, 556, 1112],
        atlas: { index: 0, km: 3 },
        atlasCorrect: true,
      };
      keepNextDoorRound("FR", ["FR", "ES", "IT"], result);
    }
    expect(loadNextDoorSources().rounds).toEqual({
      rounds: 2,
      found: 1,
      atlasPlayed: 2,
      atlasFound: 2,
      foundWhereAtlas: 1,
    });
  });
});

describe("How far to the sea? stamps", () => {
  /** `calls` calls, Atlas pinning `played` of them; right on those, yours and its. */
  const tally = (calls: number, played: number, you: number, atlas: number): SeaTally => ({
    calls,
    right: you,
    atlasPlayed: played,
    atlasRight: atlas,
    rightWhereAtlas: you,
  });
  const sea = (mostRight: number, calls: SeaTally = seaSenseTotals([])) =>
    sources({ sea: { mostRight, calls } });

  it("lists both under How far to the sea?, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "sea");
    expect(stamps.map((s) => s.id)).toEqual(["sea-shoreline", "sea-tide-reader"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "sea-shoreline").progress).toEqual({
      have: 0,
      need: 6,
      unit: ["photo right", "photos right"],
    });
    expect(byId(stamps, "sea-shoreline").how).toBe(
      "Call all 6 photos right in one whole How far to the sea? game",
    );
    expect(byId(stamps, "sea-tide-reader").progress).toEqual({
      have: 0,
      need: 40,
      unit: ["photo called", "photos called"],
    });
    expect(byId(stamps, "sea-tide-reader").note).toBeNull();
  });

  it("earns Shoreline only for all six right", () => {
    const short = byId(readStamps(sea(5)), "sea-shoreline");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 photo right to go");
    const earned = byId(readStamps(sea(6)), "sea-shoreline");
    expect(earned.earned).toBe(true);
    expect(earned.progress?.have).toBe(6);
    // A forged count past a game's photos reads as a whole game, never more.
    expect(byId(readStamps(sea(30)), "sea-shoreline").progress?.have).toBe(6);
  });

  it("waits for 40 calls before Tide reader, noting both sides so far", () => {
    const stamp = byId(readStamps(sea(0, tally(39, 30, 18, 15))), "sea-tide-reader");
    expect(stamp.earned).toBe(false);
    expect(toGo(stamp.progress!)).toBe("1 photo called to go");
    expect(stamp.note).toBe("So far, on the 30 Atlas pinned, you put 18 right, Atlas 15");
    // No note while Atlas has pinned none of them: there is nothing to set you against.
    expect(byId(readStamps(sea(0, tally(3, 0, 2, 0))), "sea-tide-reader").note).toBeNull();
  });

  it("earns Tide reader once you out-call Atlas over 40 photos, not when level or behind", () => {
    const ahead = byId(readStamps(sea(0, tally(40, 36, 22, 21))), "sea-tide-reader");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 40 photos, on the 36 Atlas pinned, you put 22 right, Atlas 21");
    const level = byId(readStamps(sea(0, tally(44, 36, 21, 21))), "sea-tide-reader");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Over 44 photos, on the 36 Atlas pinned, you put 21 right, Atlas 21. Your map shows your sense of the sea.",
    );
    expect(byId(readStamps(sea(0, tally(40, 36, 10, 21))), "sea-tide-reader").earned).toBe(false);
  });

  it("sets you against Atlas only on the photos it pinned, not every call you got right", () => {
    // 30 right of 50, but only 10 of the 20 Atlas pinned, where it put 15 right.
    const calls = { ...tally(50, 20, 10, 15), right: 30 };
    expect(byId(readStamps(sea(0, calls)), "sea-tide-reader").earned).toBe(false);
  });
});

describe("loadSeaSources", () => {
  beforeEach(() => localStorage.clear());

  /** A photo 5 km from the sea (the coast), called `picked`; Atlas's pin 3 km out. */
  const call = (i: number, picked: SeaDayCall["picked"]): SeaDayCall => ({
    id: `s${i}`,
    picked,
    km: 5,
    atlasKm: 3,
  });
  const allRight = Array.from({ length: 6 }, (_, i) => call(i, "coast"));

  it("is empty in a fresh browser", () => {
    expect(loadSeaSources()).toEqual({ mostRight: 0, calls: seaSenseTotals([]) });
  });

  it("takes the most of the free best and whole days, judged again, never a half-done day", () => {
    localStorage.setItem(BEST_SEA_KEY, "4");
    expect(loadSeaSources().mostRight).toBe(4);
    // A half-done day of right calls counts nothing yet.
    rememberSeaDay(TODAY, allRight.slice(0, 5));
    expect(loadSeaSources().mostRight).toBe(4);
    // A whole day with one call wrong is five, not six.
    rememberSeaDay("2026-11-08", [...allRight.slice(0, 5), call(5, "far")]);
    expect(loadSeaSources().mostRight).toBe(5);
    rememberSeaDay("2026-11-09", allRight);
    expect(loadSeaSources().mostRight).toBe(6);
  });

  it("adds every call from your sense of the sea", () => {
    keepSeaCall(judgeSea("s0", "coast", { km: 5, atlasKm: 3 }));
    keepSeaCall(judgeSea("s1", "far", { km: 5, atlasKm: 3 }));
    keepSeaCall(judgeSea("s2", "inland", { km: 200, atlasKm: null }));
    expect(loadSeaSources().calls).toEqual({
      calls: 3,
      right: 2,
      atlasPlayed: 2,
      atlasRight: 2,
      rightWhereAtlas: 1,
    });
  });
});

describe("How far from the equator? stamps", () => {
  /** `calls` calls, Atlas pinning `played` of them; right on those, yours and its. */
  const tally = (calls: number, played: number, you: number, atlas: number): LatTally => ({
    calls,
    right: you,
    atlasPlayed: played,
    atlasRight: atlas,
    rightWhereAtlas: you,
  });
  const equator = (mostRight: number, calls: LatTally = latSenseTotals([])) =>
    sources({ equator: { mostRight, calls } });

  it("lists both under How far from the equator?, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "equator");
    expect(stamps.map((s) => s.id)).toEqual(["equator-sun-reader", "equator-navigator"]);
    expect(stamps.every((s) => !s.earned)).toBe(true);
    expect(byId(stamps, "equator-sun-reader").progress).toEqual({
      have: 0,
      need: 6,
      unit: ["photo right", "photos right"],
    });
    expect(byId(stamps, "equator-sun-reader").how).toBe(
      "Call all 6 photos right in one whole How far from the equator? game",
    );
    expect(byId(stamps, "equator-navigator").progress).toEqual({
      have: 0,
      need: 40,
      unit: ["photo called", "photos called"],
    });
    expect(byId(stamps, "equator-navigator").note).toBeNull();
  });

  it("earns Sun reader only for all six right", () => {
    const short = byId(readStamps(equator(5)), "equator-sun-reader");
    expect(short.earned).toBe(false);
    expect(toGo(short.progress!)).toBe("1 photo right to go");
    const earned = byId(readStamps(equator(6)), "equator-sun-reader");
    expect(earned.earned).toBe(true);
    expect(earned.progress?.have).toBe(6);
    // A forged count past a game's photos reads as a whole game, never more.
    expect(byId(readStamps(equator(30)), "equator-sun-reader").progress?.have).toBe(6);
  });

  it("waits for 40 calls before Navigator, noting both sides so far", () => {
    const stamp = byId(readStamps(equator(0, tally(39, 30, 18, 15))), "equator-navigator");
    expect(stamp.earned).toBe(false);
    expect(toGo(stamp.progress!)).toBe("1 photo called to go");
    expect(stamp.note).toBe("So far, on the 30 Atlas pinned, you put 18 right, Atlas 15");
    // No note while Atlas has pinned none of them: there is nothing to set you against.
    expect(byId(readStamps(equator(0, tally(3, 0, 2, 0))), "equator-navigator").note).toBeNull();
  });

  it("earns Navigator once you out-call Atlas over 40 photos, not when level or behind", () => {
    const ahead = byId(readStamps(equator(0, tally(40, 36, 22, 21))), "equator-navigator");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 40 photos, on the 36 Atlas pinned, you put 22 right, Atlas 21");
    const level = byId(readStamps(equator(0, tally(44, 36, 21, 21))), "equator-navigator");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Over 44 photos, on the 36 Atlas pinned, you put 21 right, Atlas 21. Your map shows your sense of latitude.",
    );
    expect(byId(readStamps(equator(0, tally(40, 36, 10, 21))), "equator-navigator").earned).toBe(
      false,
    );
  });

  it("sets you against Atlas only on the photos it pinned, not every call you got right", () => {
    // 30 right of 50, but only 10 of the 20 Atlas pinned, where it put 15 right.
    const calls = { ...tally(50, 20, 10, 15), right: 30 };
    expect(byId(readStamps(equator(0, calls)), "equator-navigator").earned).toBe(false);
  });
});

describe("loadEquatorSources", () => {
  beforeEach(() => localStorage.clear());

  /** A photo at 10°N (the tropics), called `picked`; Atlas's pin at 12°N. */
  const call = (i: number, picked: EquatorDayCall["picked"]): EquatorDayCall => ({
    id: `e${i}`,
    picked,
    lat: 10,
    atlasLat: 12,
  });
  const allRight = Array.from({ length: 6 }, (_, i) => call(i, "tropics"));

  it("is empty in a fresh browser", () => {
    expect(loadEquatorSources()).toEqual({ mostRight: 0, calls: latSenseTotals([]) });
  });

  it("takes the most of the free best and whole days, judged again, never a half-done day", () => {
    localStorage.setItem(BEST_EQUATOR_KEY, "4");
    expect(loadEquatorSources().mostRight).toBe(4);
    // A half-done day of right calls counts nothing yet.
    rememberEquatorDay(TODAY, allRight.slice(0, 5));
    expect(loadEquatorSources().mostRight).toBe(4);
    // A whole day with one call wrong is five, not six.
    rememberEquatorDay("2026-11-08", [...allRight.slice(0, 5), call(5, "high")]);
    expect(loadEquatorSources().mostRight).toBe(5);
    rememberEquatorDay("2026-11-09", allRight);
    expect(loadEquatorSources().mostRight).toBe(6);
  });

  it("judges a kept day again from its latitudes, not the band it says was right", () => {
    // Six calls of the tropics on photos kept at 45°: the mid-latitudes, so none right.
    rememberEquatorDay(
      "2026-11-09",
      allRight.map((c) => ({ ...c, lat: 45 })),
    );
    expect(loadEquatorSources().mostRight).toBe(0);
  });

  it("adds every call from your sense of latitude", () => {
    keepLatCall(judgeEquator("e0", "tropics", { lat: 10, atlasLat: 12 }));
    keepLatCall(judgeEquator("e1", "high", { lat: 10, atlasLat: 12 }));
    keepLatCall(judgeEquator("e2", "mid", { lat: 45, atlasLat: null }));
    expect(loadEquatorSources().calls).toEqual({
      calls: 3,
      right: 2,
      atlasPlayed: 2,
      atlasRight: 2,
      rightWhereAtlas: 1,
    });
  });
});

describe("North or south? stamps", () => {
  /** `calls` calls, Atlas pinning `played` of them; right on those, yours and its. */
  const tally = (calls: number, played: number, you: number, atlas: number): LatTally => ({
    calls,
    right: you,
    atlasPlayed: played,
    atlasRight: atlas,
    rightWhereAtlas: you,
  });
  const hemisphere = (bestRun: number, calls: LatTally = latSenseTotals([])) =>
    sources({ hemisphere: { bestRun, calls } });

  it("lists both under North or south?, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "hemisphere");
    expect(stamps.map((s) => s.id)).toEqual(["hemi-line-crosser", "hemi-pole-star"]);
    expect(stamps[0]).toMatchObject({
      earned: false,
      progress: { have: 0, need: HEMI_RUN_STAMP, unit: ["call in a row", "calls in a row"] },
    });
    expect(stamps[1]).toMatchObject({
      earned: false,
      progress: { have: 0, need: HEMI_STAMP_CALLS, unit: ["photo called", "photos called"] },
      note: null,
    });
  });

  it("waits for 40 calls before Pole star, noting both sides so far", () => {
    const stamp = byId(readStamps(hemisphere(0, tally(39, 30, 29, 25))), "hemi-pole-star");
    expect(stamp.earned).toBe(false);
    expect(toGo(stamp.progress!)).toBe("1 photo called to go");
    expect(stamp.note).toBe("So far, on the 30 Atlas pinned, you put 29 right, Atlas 25");
    expect(byId(readStamps(hemisphere(0, tally(3, 0, 0, 0))), "hemi-pole-star").note).toBeNull();
  });

  it("earns Pole star once you out-call Atlas over 40 photos, not when level or behind", () => {
    const ahead = byId(readStamps(hemisphere(0, tally(40, 36, 34, 33))), "hemi-pole-star");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 40 photos, on the 36 Atlas pinned, you put 34 right, Atlas 33");
    const level = byId(readStamps(hemisphere(0, tally(44, 36, 33, 33))), "hemi-pole-star");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Over 44 photos, on the 36 Atlas pinned, you put 33 right, Atlas 33. Your map shows your sense of the hemispheres.",
    );
    expect(byId(readStamps(hemisphere(0, tally(50, 40, 30, 39))), "hemi-pole-star").earned).toBe(
      false,
    );
  });

  it("is earned by a run of the full length, and counts no further than it", () => {
    const short = byId(readStamps(hemisphere(HEMI_RUN_STAMP - 1)), "hemi-line-crosser");
    expect(short.earned).toBe(false);
    expect(short.progress?.have).toBe(HEMI_RUN_STAMP - 1);
    expect(byId(readStamps(hemisphere(HEMI_RUN_STAMP)), "hemi-line-crosser").earned).toBe(true);
    expect(byId(readStamps(hemisphere(40)), "hemi-line-crosser").progress?.have).toBe(
      HEMI_RUN_STAMP,
    );
  });
});

describe("loadHemiSources", () => {
  beforeEach(() => localStorage.clear());

  /** A northern photo at 40°N called `picked`; Atlas's pin north too. */
  const call = (i: number, picked: HemiDayCall["picked"]): HemiDayCall => ({
    id: `h${i}`,
    picked,
    lat: 40,
    atlasLat: 42,
  });

  it("is empty in a fresh browser", () => {
    expect(loadHemiSources()).toEqual({ bestRun: 0, calls: latSenseTotals([]) });
  });

  it("counts every call your sense of the hemispheres keeps", () => {
    keepHemiCall(judgeHemisphere("a", "north", { lat: 40, atlasLat: 41 }));
    keepHemiCall(judgeHemisphere("b", "north", { lat: -30, atlasLat: -28 }));
    keepHemiCall(judgeHemisphere("c", "south", { lat: -12, atlasLat: null }));
    expect(loadHemiSources().calls).toEqual({
      calls: 3,
      right: 2,
      atlasPlayed: 2,
      atlasRight: 2,
      rightWhereAtlas: 1,
    });
  });

  it("takes the longest of the free best and today's runs, a run still going too", () => {
    localStorage.setItem(BEST_HEMISPHERE_KEY, "4");
    expect(loadHemiSources().bestRun).toBe(4);
    rememberHemiDay(
      TODAY,
      Array.from({ length: 6 }, (_, i) => call(i, "north")),
      40,
    );
    expect(loadHemiSources().bestRun).toBe(6);
    // A day ended at a miss counts the calls before it.
    rememberHemiDay("2026-11-08", [
      ...Array.from({ length: 7 }, (_, i) => call(i, "north")),
      call(7, "south"),
    ]);
    expect(loadHemiSources().bestRun).toBe(7);
  });

  it("judges a kept day again from its latitudes, not the side it says was right", () => {
    rememberHemiDay(
      TODAY,
      Array.from({ length: 6 }, (_, i) => ({ ...call(i, "north"), lat: -40 })),
    );
    expect(loadHemiSources().bestRun).toBe(0);
  });
});

describe("loadClueSources", () => {
  beforeEach(() => localStorage.clear());

  const call = (id: string, picked: ClimateResult["picked"], truth: ClimateResult["truth"]) => ({
    id,
    picked,
    truth,
    correct: picked === truth,
    atlas: null,
  });

  it("is empty in a fresh browser", () => {
    const c = loadClueSources();
    expect(c).toEqual({
      bestRun: 0,
      bestClimate: 0,
      bestGround: 0,
      road: EMPTY_TALLY,
      climate: EMPTY_TALLY,
      ground: EMPTY_TALLY,
    });
  });

  it("takes the longer of the free best and a day's run, and only whole climate days", () => {
    rememberLeftRight(4);
    rememberSideDay("2026-11-09", { streak: 11, atlasRight: 8, atlasPlayed: 12, ended: "miss" });
    rememberClimate(3);
    // Today's game is four calls in, all right: not a whole game yet.
    rememberClimateDay(
      TODAY,
      ["a", "b", "c", "d"].map((id) => call(id, "Arid", "Arid")),
    );
    rememberClimateDay("2026-11-09", [
      call("a", "Arid", "Arid"),
      call("b", "Polar", "Polar"),
      call("c", "Tropical", "Tropical"),
      call("d", "Temperate", "Continental"),
      call("e", "Arid", "Arid"),
    ]);
    const c = loadClueSources();
    expect(c.bestRun).toBe(11);
    expect(c.bestClimate).toBe(4);
    // The day's run is in the road's record too: 11 right and the miss, Atlas on 12.
    expect(c.road).toMatchObject({ rounds: 12, right: 11, atlasPlayed: 12, atlasRight: 8 });
    expect(c.climate).toMatchObject({ rounds: 9, right: 8 });
  });

  it("counts free calls in the record", () => {
    recordFreeRound("left-right", { first: true, correct: true, atlas: false });
    recordFreeRound("left-right", { first: false, correct: false, atlas: true });
    expect(loadClueSources().road).toEqual(tally(2, 1, 2, 1));
  });

  it("takes the better of the free ground best and a whole day, never a practice best", () => {
    const cover = (id: string, picked: GroundResult["picked"], truth: GroundResult["truth"]) => ({
      id,
      picked,
      truth,
      correct: picked === truth,
      atlas: truth === "Built-up" ? ("Built-up" as const) : null,
    });
    rememberGround(2);
    // A practice game of your mix-ups keeps its own best, which is no ground reader.
    rememberGround(5, "whereabout:on-the-ground-mix-ups-best");
    // Today's game is four of four so far: not a whole game.
    rememberGroundDay(
      TODAY,
      ["a", "b", "c", "d"].map((id) => cover(id, "Tree cover", "Tree cover")),
    );
    rememberGroundDay("2026-11-09", [
      cover("a", "Built-up", "Built-up"),
      cover("b", "Permanent water bodies", "Permanent water bodies"),
      cover("c", "Tree cover", "Grassland"),
      cover("d", "Bare / sparse vegetation", "Bare / sparse vegetation"),
      cover("e", "Built-up", "Built-up"),
    ]);
    let c = loadClueSources();
    expect(c.bestGround).toBe(4);
    // Both days are in the ground's reading: 9 calls, 8 right; Atlas read the two built-up.
    expect(c.ground).toMatchObject({ rounds: 9, right: 8, atlasPlayed: 2, atlasRight: 2 });
    rememberGround(5);
    c = loadClueSources();
    expect(c.bestGround).toBe(5);
  });

  it("counts Clue mix's ground steps with What's on the ground?'s calls", () => {
    recordFreeRound("on-the-ground", { first: true, correct: true, atlas: null });
    recordFreeRound("clue-mix-ground", { first: true, correct: false, atlas: true });
    expect(loadClueSources().ground).toMatchObject({
      rounds: 2,
      right: 1,
      atlasPlayed: 1,
      atlasRight: 1,
    });
  });

  it("counts Clue mix's road and climate calls with Left or right?'s and Which climate?'s", () => {
    recordFreeRound("left-right", { first: true, correct: true, atlas: false });
    recordFreeRound("clue-mix-road", { first: true, correct: false, atlas: true });
    recordFreeRound("clue-mix-climate", { first: true, correct: true, atlas: null });
    // The continent has no stamp, so its calls count toward neither.
    recordFreeRound("clue-mix-continent", { first: true, correct: true, atlas: true });
    const c = loadClueSources();
    expect(c.road).toMatchObject({ rounds: 2, right: 1, atlasPlayed: 2, atlasRight: 1 });
    expect(c.climate).toMatchObject({ rounds: 1, right: 1, atlasPlayed: 0, atlasRight: 0 });
  });
});

describe("longestFullRun", () => {
  it("finds the longest run of finished days anywhere in the window", () => {
    const t = tallies((i) => [1, 2, 5, 6, 7, 8].includes(i));
    expect(longestFullRun(t)).toBe(4);
    expect(longestFullRun([])).toBe(0);
    // A day with no games dealt is never full.
    expect(longestFullRun([{ day: TODAY, done: 0, of: 0 }])).toBe(0);
  });
});

describe("kept stamps", () => {
  it("keeps a stamp from the day it is first earned, and marks it new only then", () => {
    const stamps = readStamps(sources({ played: [played("MA")] }));
    const first = collectStamps(stamps, {}, TODAY);
    expect(first.fresh).toEqual(["cleared-africa"]);
    expect(first.kept).toEqual({ "cleared-africa": TODAY });
    const again = collectStamps(stamps, first.kept, "2026-11-11");
    expect(again.fresh).toEqual([]);
    expect(again.kept).toEqual({ "cleared-africa": TODAY });
  });

  it("keeps a stamp earned once even after its proof has aged out", () => {
    const stamps = readStamps(sources());
    const { stamps: out, fresh } = collectStamps(stamps, { "full-week": "2026-10-01" }, TODAY);
    expect(byId(out, "full-week").earned).toBe(true);
    expect(fresh).toEqual([]);
  });

  it("reads back only known stamps with real days", () => {
    expect(parseKeptStamps(null)).toEqual({});
    expect(parseKeptStamps("not json")).toEqual({});
    expect(parseKeptStamps("[1,2]")).toEqual({});
    expect(
      parseKeptStamps(
        JSON.stringify({
          "full-day": "2026-11-02",
          "cleared-atlantis": "2026-11-02",
          bullseye: "yesterday",
          "first-win": 3,
        }),
      ),
    ).toEqual({ "full-day": "2026-11-02" });
  });

  it("writes new stamps, and plays on when storage throws", () => {
    const data = new Map<string, string>();
    const store: StampStore = {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
    };
    const stamps = readStamps(sources({ played: [played("MA")] }));
    expect(keepStamps(stamps, TODAY, store).fresh).toEqual(["cleared-africa"]);
    expect(JSON.parse(data.get(STAMPS_KEY)!)).toEqual({ "cleared-africa": TODAY });
    expect(loadKeptStamps(store)).toEqual({ "cleared-africa": TODAY });

    const broken: StampStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    const out = keepStamps(stamps, TODAY, broken);
    expect(byId(out.stamps, "cleared-africa").earned).toBe(true);
    expect(loadKeptStamps(null)).toEqual({});
  });
});

describe("nextStamps", () => {
  it("lists the unearned stamps closest to done first, skipping all-or-nothing stamps", () => {
    const stamps = readStamps(sources({ played: [played("AU"), played("NZ"), played("DE")] }));
    const next = nextStamps(stamps, 2);
    // Two of three countries, then two of today's nine games (`tallies`).
    expect(next.map((s) => s.id)).toEqual(["cleared-oceania", "full-day"]);
    expect(toGo(next[0]!.progress!)).toBe("1 country to go");
    expect(nextStamps(stamps, 1).map((s) => s.id)).toEqual(["cleared-oceania"]);
  });

  it("leaves out stamps not started, however many are asked for", () => {
    const stamps = readStamps(sources({ played: [played("AU")] }));
    const next = nextStamps(stamps, stamps.length);
    expect(next[0]?.id).toBe("cleared-oceania");
    expect(next.every((s) => s.progress!.have > 0)).toBe(true);
  });

  it("keeps the stamps' own order on a tie", () => {
    const at = (id: string, have: number, need: number) =>
      ({
        ...readStamps(sources())[0]!,
        id,
        earned: false,
        progress: { have, need, unit: ["day", "days"] },
      }) as Stamp;
    const next = nextStamps([at("a", 1, 4), at("b", 1, 2), at("c", 2, 4), at("d", 3, 4)], 3);
    expect(next.map((s) => s.id)).toEqual(["d", "b", "c"]);
  });

  it("with nothing started, is the first stamp with progress alone", () => {
    const none = archiveDays(TODAY).map((day) => ({ day, done: 0, of: 9 }));
    const stamps = readStamps(sources({ tallies: none }));
    expect(nextStamps(stamps, 3).map((s) => s.id)).toEqual(["first-win"]);
  });

  it("is empty once every stamp with progress is earned", () => {
    const stamps = readStamps(sources()).map((s) => ({ ...s, earned: true }));
    expect(nextStamps(stamps, 3)).toEqual([]);
  });
});

describe("countriesByContinent", () => {
  it("groups each country once under its continent, sorted, ignoring unknowns", () => {
    expect(countriesByContinent(["NZ", "AU", "NZ", null, undefined, "ZZ", "FR"])).toEqual({
      Oceania: ["AU", "NZ"],
      Europe: ["FR"],
    });
  });
});

describe("East or west? stamps", () => {
  /** `calls` calls, Atlas pinning `played` of them; right on those, yours and its. */
  const tally = (calls: number, played: number, you: number, atlas: number): LatTally => ({
    calls,
    right: you,
    atlasPlayed: played,
    atlasRight: atlas,
    rightWhereAtlas: you,
  });
  const eastWest = (bestRun: number, calls: LatTally = latSenseTotals([])) =>
    sources({ eastWest: { bestRun, calls } });

  it("lists both under East or west?, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "eastWest");
    expect(stamps.map((s) => s.id)).toEqual(["ew-meridian-walker", "ew-chronometer"]);
    expect(stamps[0]).toMatchObject({
      earned: false,
      progress: { have: 0, need: EAST_WEST_RUN_STAMP, unit: ["call in a row", "calls in a row"] },
    });
    expect(stamps[1]).toMatchObject({
      earned: false,
      progress: { have: 0, need: EAST_WEST_STAMP_CALLS, unit: ["photo called", "photos called"] },
      note: null,
    });
  });

  it("waits for 40 calls before Chronometer, noting both sides so far", () => {
    const stamp = byId(readStamps(eastWest(0, tally(39, 30, 29, 25))), "ew-chronometer");
    expect(stamp.earned).toBe(false);
    expect(toGo(stamp.progress!)).toBe("1 photo called to go");
    expect(stamp.note).toBe("So far, on the 30 Atlas pinned, you put 29 right, Atlas 25");
    expect(byId(readStamps(eastWest(0, tally(3, 0, 0, 0))), "ew-chronometer").note).toBeNull();
  });

  it("earns Chronometer once you out-call Atlas over 40 photos, not when level or behind", () => {
    const ahead = byId(readStamps(eastWest(0, tally(40, 36, 34, 33))), "ew-chronometer");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 40 photos, on the 36 Atlas pinned, you put 34 right, Atlas 33");
    const level = byId(readStamps(eastWest(0, tally(44, 36, 33, 33))), "ew-chronometer");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Over 44 photos, on the 36 Atlas pinned, you put 33 right, Atlas 33. Your map shows your sense of the meridian.",
    );
    expect(byId(readStamps(eastWest(0, tally(50, 40, 30, 39))), "ew-chronometer").earned).toBe(
      false,
    );
  });

  it("is earned by a run of the full length, and counts no further than it", () => {
    const short = byId(readStamps(eastWest(EAST_WEST_RUN_STAMP - 1)), "ew-meridian-walker");
    expect(short.earned).toBe(false);
    expect(short.progress?.have).toBe(EAST_WEST_RUN_STAMP - 1);
    expect(byId(readStamps(eastWest(EAST_WEST_RUN_STAMP)), "ew-meridian-walker").earned).toBe(true);
    expect(byId(readStamps(eastWest(40)), "ew-meridian-walker").progress?.have).toBe(
      EAST_WEST_RUN_STAMP,
    );
  });
});

describe("loadEastWestSources", () => {
  beforeEach(() => localStorage.clear());

  it("is empty in a fresh browser, and reads the free runs' best", () => {
    expect(loadEastWestSources()).toEqual({ bestRun: 0, calls: latSenseTotals([]) });
    localStorage.setItem(BEST_EAST_WEST_KEY, "7");
    expect(loadEastWestSources().bestRun).toBe(7);
  });

  it("counts every call your sense of the meridian keeps", () => {
    keepMeridianCall(judgeEastWest("a", "west", { lng: -70, atlasLng: -72 }));
    keepMeridianCall(judgeEastWest("b", "west", { lng: 30, atlasLng: 28 }));
    keepMeridianCall(judgeEastWest("c", "east", { lng: 100, atlasLng: null }));
    expect(loadEastWestSources().calls).toEqual({
      calls: 3,
      right: 2,
      atlasPlayed: 2,
      atlasRight: 2,
      rightWhereAtlas: 1,
    });
  });

  it("counts nothing from a malformed best", () => {
    localStorage.setItem(BEST_EAST_WEST_KEY, '"lots"');
    expect(loadEastWestSources().bestRun).toBe(0);
  });
});

describe("Four corners stamps", () => {
  /** `calls` calls, Atlas pinning `played` of them; right on those, yours and its. */
  const tally = (calls: number, played: number, you: number, atlas: number): LatTally => ({
    calls,
    right: you,
    atlasPlayed: played,
    atlasRight: atlas,
    rightWhereAtlas: you,
  });
  const fourCorners = (bestRun: number, calls: LatTally = latSenseTotals([]), bestSpread = 0) =>
    sources({ fourCorners: { bestRun, bestSpread, calls } });

  it("lists both under Four corners, none earned in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "fourCorners");
    expect(stamps.map((s) => s.id)).toEqual(["fc-compass-rose", "fc-four-winds", "fc-astrolabe"]);
    expect(stamps[1]).toMatchObject({
      earned: false,
      progress: {
        have: 0,
        need: FOUR_CORNERS_SPREAD_STAMP,
        unit: ["right call in every quarter", "right calls in every quarter"],
      },
    });
    expect(stamps[2]).toMatchObject({
      earned: false,
      progress: {
        have: 0,
        need: FOUR_CORNERS_STAMP_CALLS,
        unit: ["photo called", "photos called"],
      },
      note: null,
    });
    expect(stamps[0]).toMatchObject({
      earned: false,
      progress: {
        have: 0,
        need: FOUR_CORNERS_RUN_STAMP,
        unit: ["call in a row", "calls in a row"],
      },
    });
  });

  it("is earned by a run of the full length, and counts no further than it", () => {
    const short = byId(readStamps(fourCorners(FOUR_CORNERS_RUN_STAMP - 1)), "fc-compass-rose");
    expect(short.earned).toBe(false);
    expect(short.progress?.have).toBe(FOUR_CORNERS_RUN_STAMP - 1);
    expect(byId(readStamps(fourCorners(FOUR_CORNERS_RUN_STAMP)), "fc-compass-rose").earned).toBe(
      true,
    );
    expect(byId(readStamps(fourCorners(30)), "fc-compass-rose").progress?.have).toBe(
      FOUR_CORNERS_RUN_STAMP,
    );
  });

  it("earns Four winds once one run calls every quarter right twice, and counts no further", () => {
    const once = byId(readStamps(fourCorners(12, undefined, 1)), "fc-four-winds");
    expect(once.earned).toBe(false);
    expect(toGo(once.progress!)).toBe("1 right call in every quarter to go");
    // A long run in one quarter is not a spread.
    expect(byId(readStamps(fourCorners(30)), "fc-four-winds").earned).toBe(false);
    expect(
      byId(readStamps(fourCorners(8, undefined, FOUR_CORNERS_SPREAD_STAMP)), "fc-four-winds")
        .earned,
    ).toBe(true);
    expect(byId(readStamps(fourCorners(20, undefined, 5)), "fc-four-winds").progress?.have).toBe(
      FOUR_CORNERS_SPREAD_STAMP,
    );
  });

  it("waits for 40 calls before Astrolabe, noting both sides so far", () => {
    const stamp = byId(readStamps(fourCorners(0, tally(39, 30, 29, 25))), "fc-astrolabe");
    expect(stamp.earned).toBe(false);
    expect(toGo(stamp.progress!)).toBe("1 photo called to go");
    expect(stamp.note).toBe("So far, on the 30 Atlas pinned, you put 29 right, Atlas 25");
    expect(byId(readStamps(fourCorners(0, tally(3, 0, 0, 0))), "fc-astrolabe").note).toBeNull();
  });

  it("earns Astrolabe once you out-call Atlas over 40 photos, not when level or behind", () => {
    const ahead = byId(readStamps(fourCorners(0, tally(40, 36, 34, 33))), "fc-astrolabe");
    expect(ahead.earned).toBe(true);
    expect(ahead.progress).toBeNull();
    expect(ahead.note).toBe("Over 40 photos, on the 36 Atlas pinned, you put 34 right, Atlas 33");
    const level = byId(readStamps(fourCorners(0, tally(44, 36, 33, 33))), "fc-astrolabe");
    expect(level.earned).toBe(false);
    expect(level.note).toBe(
      "Over 44 photos, on the 36 Atlas pinned, you put 33 right, Atlas 33. Your map shows your sense of the quarters.",
    );
    expect(byId(readStamps(fourCorners(0, tally(50, 40, 30, 39))), "fc-astrolabe").earned).toBe(
      false,
    );
  });
});

describe("Boxing the compass", () => {
  const tally = (calls: number, played: number, you: number, atlas: number): LatTally => ({
    calls,
    right: you,
    atlasPlayed: played,
    atlasRight: atlas,
    rightWhereAtlas: you,
  });
  const AHEAD = tally(40, 36, 34, 33);
  const LEVEL = tally(44, 36, 33, 33);
  const compass = (hemi: LatTally, ew: LatTally, fc: LatTally) =>
    byId(
      readStamps(
        sources({
          hemisphere: { bestRun: 0, calls: hemi },
          eastWest: { bestRun: 0, calls: ew },
          fourCorners: { bestRun: 0, bestSpread: 0, calls: fc },
        }),
      ),
      "compass-boxing",
    );

  it("comes first under the compass games, unearned and unnoted in a fresh browser", () => {
    const stamps = readStamps(sources()).filter((s) => s.group === "compass");
    expect(stamps.map((s) => s.id)).toEqual(["compass-boxing", "compass-week"]);
    expect(stamps[0]).toMatchObject({
      earned: false,
      progress: {
        have: 0,
        need: COMPASS_STAMP_GAMES,
        unit: ["game ahead of Atlas", "games ahead of Atlas"],
      },
      note: null,
    });
  });

  it("is earned only when ahead of Atlas in all three at once", () => {
    const all = compass(AHEAD, AHEAD, AHEAD);
    expect(all.earned).toBe(true);
    expect(all.progress?.have).toBe(3);
    expect(all.note).toBe("Ahead of Atlas in all three compass games");
    // Level in one game is not an edge.
    const two = compass(AHEAD, LEVEL, AHEAD);
    expect(two.earned).toBe(false);
    expect(toGo(two.progress!)).toBe("1 game ahead of Atlas to go");
    expect(two.note).toBe("Ahead of Atlas in 2 of the 3; still to edge it in East or west?");
  });

  it("counts a game only once it has the calls its own Atlas stamp asks for", () => {
    // 39 calls well ahead of Atlas is still short of Pole star's bar.
    const short = compass(tally(39, 39, 39, 0), AHEAD, LEVEL);
    expect(short.progress?.have).toBe(1);
    expect(short.note).toBe(
      "Ahead of Atlas in 1 of the 3; still to edge it in North or south? and Four corners",
    );
    expect(compass(tally(39, 39, 39, 0), AHEAD, AHEAD).earned).toBe(false);
  });

  it("names the unplayed games still to edge, in order", () => {
    const one = byId(
      readStamps(sources({ fourCorners: { bestRun: 0, bestSpread: 0, calls: AHEAD } })),
      "compass-boxing",
    );
    expect(one.note).toBe(
      "Ahead of Atlas in 1 of the 3; still to edge it in North or south? and East or west?",
    );
  });
});

describe("Seven bearings", () => {
  const ALL: TodayGameId[] = ["north-or-south", "east-or-west", "four-corners"];
  /** The days kept, with all three compass games finished where `full(i)`, two of them elsewhere. */
  const week = (full: (i: number) => boolean) =>
    byId(
      readStamps(
        sources({
          tallies: tallies(() => false).map((t, i) => ({
            ...t,
            finished: full(i) ? ALL : ALL.slice(0, 2),
          })),
        }),
      ),
      "compass-week",
    );

  it("is earned by seven days in a row with all three finished, on any days kept", () => {
    expect(week((i) => i >= 4 && i < 4 + COMPASS_STAMP_DAYS).earned).toBe(true);
    expect(week((i) => i >= 4 && i < 3 + COMPASS_STAMP_DAYS).earned).toBe(false);
    // Seven days with a day missed among them are no run.
    expect(week((i) => i <= COMPASS_STAMP_DAYS && i !== 3).earned).toBe(false);
  });

  it("counts the run so far, which an unfinished today hasn't broken", () => {
    const six = week((i) => i >= 1 && i <= 6);
    expect(six.earned).toBe(false);
    expect(six.progress).toEqual({ have: 6, need: COMPASS_STAMP_DAYS, unit: ["day", "days"] });
    expect(week((i) => i <= 2).progress?.have).toBe(3);
    expect(week((i) => i >= 2).progress?.have).toBe(0);
    expect(week(() => true).progress?.have).toBe(COMPASS_STAMP_DAYS);
  });
});

describe("loadFourCornersSources", () => {
  beforeEach(() => localStorage.clear());

  /** A photo in New York called `picked`; Atlas's pin north-west too. */
  const call = (i: number, picked: FcDayCall["picked"]): FcDayCall => ({
    id: `c${i}`,
    picked,
    lat: 40.7,
    lng: -74,
    atlas: { lat: 41, lng: -70 },
  });

  it("is empty in a fresh browser, and reads the free runs' best", () => {
    expect(loadFourCornersSources()).toEqual({
      bestRun: 0,
      bestSpread: 0,
      calls: latSenseTotals([]),
    });
    localStorage.setItem(BEST_FOUR_CORNERS_KEY, "5");
    expect(loadFourCornersSources().bestRun).toBe(5);
  });

  it("counts every call your sense of the quarters keeps", () => {
    // Right where Atlas was wrong, wrong where Atlas was right, and one Atlas sat out.
    keepQuarterCall(
      judgeFourCorners("a", "nw", { lat: 40.7, lng: -74, atlas: { lat: 48.9, lng: 2.4 } }),
    );
    keepQuarterCall(
      judgeFourCorners("b", "nw", { lat: -33.9, lng: 151.2, atlas: { lat: -37.8, lng: 145 } }),
    );
    keepQuarterCall(judgeFourCorners("c", "ne", { lat: 35.7, lng: 139.7, atlas: null }));
    expect(loadFourCornersSources().calls).toEqual({
      calls: 3,
      right: 2,
      atlasPlayed: 2,
      atlasRight: 1,
      rightWhereAtlas: 1,
    });
  });

  it("counts nothing from a malformed best", () => {
    localStorage.setItem(BEST_FOUR_CORNERS_KEY, '"lots"');
    expect(loadFourCornersSources().bestRun).toBe(0);
  });

  it("takes the longest of the free best and today's runs, a run still going too", () => {
    localStorage.setItem(BEST_FOUR_CORNERS_KEY, "3");
    rememberFcDay(
      TODAY,
      Array.from({ length: 5 }, (_, i) => call(i, "nw")),
      40,
    );
    expect(loadFourCornersSources().bestRun).toBe(5);
    // A day ended at a miss counts the calls before it.
    rememberFcDay("2026-11-08", [
      ...Array.from({ length: 6 }, (_, i) => call(i, "nw")),
      call(6, "se"),
    ]);
    expect(loadFourCornersSources().bestRun).toBe(6);
  });

  it("takes the best spread of the free runs' and today's, never a call after a day's miss", () => {
    localStorage.setItem(FC_SPREAD_KEY, "1");
    expect(loadFourCornersSources().bestSpread).toBe(1);
    // New York, Tokyo, Santiago and Sydney, each called right twice.
    const places = [
      { lat: 40.7, lng: -74, picked: "nw" },
      { lat: 35.7, lng: 139.7, picked: "ne" },
      { lat: -33.4, lng: -70.7, picked: "sw" },
      { lat: -33.9, lng: 151.2, picked: "se" },
    ] as const;
    const twice = [...places, ...places].map((p, i) => ({ ...call(i, p.picked), ...p }));
    rememberFcDay(TODAY, twice);
    expect(loadFourCornersSources().bestSpread).toBe(2);
    // The same calls kept after a miss on the first photo count for nothing.
    localStorage.clear();
    rememberFcDay(TODAY, [call(99, "se"), ...twice]);
    expect(loadFourCornersSources().bestSpread).toBe(0);
  });

  it("judges a kept day again from its places, not the quarter it says was right", () => {
    rememberFcDay(
      TODAY,
      Array.from({ length: 6 }, (_, i) => ({ ...call(i, "nw"), lat: -40.7 })),
    );
    expect(loadFourCornersSources().bestRun).toBe(0);
  });
});
