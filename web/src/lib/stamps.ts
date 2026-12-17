/**
 * Stamps: a page of things to collect, each earned from what this browser already keeps.
 *
 * - The five badges of the player's record (`lib/badges.ts`), with how far along the next one is
 *   where the record can say (rounds won, a Daily Five run, continents played, the closest pin).
 * - A continent cleared: a round played on a photo from every country the catalog has there,
 *   read from your map's history (`lib/playedMap.ts`), so the six inhabited continents each have
 *   one. The countries counted are the ones the game deals, so a stamp is always within reach.
 * - A full day and a full week of Today (`lib/game/today.ts`): every daily game finished in one
 *   day, and on seven days in a row, read from the days each game keeps.
 * - Beat Atlas: one per daily game Atlas can be called on, earned on a day you outscored it there,
 *   by the same rule as Atlas's day on Today (`DayTally.versus`). Until then, the note gives the
 *   closest you came on the days kept.
 * - Reading the clues: a road reader for a Left or right? run of `ROAD_READER_RUN`, a climate
 *   reader for every photo right in a whole Which climate? game and a ground reader for every
 *   photo right in a whole What's on the ground? game (free or today's; a practice game of your
 *   mix-ups is dealt from fewer climates or covers and doesn't count), and one per clue (the
 *   road, the climate, the ground) for reading it better than Atlas over at least `CLUE_PHOTOS`
 *   photos, by Your map's clue reading (`lib/game/quickRecord.ts`), with Atlas's rate over the
 *   photos it read.
 * - Your album (`lib/album.ts`): a quarter, half and all of the album found, and one per
 *   continent for its page complete, read from the same history the album is, so the counts on
 *   a stamp and on the album always agree.
 * - The World Tour (`lib/tour.ts`): one per leg of the route, earned when the leg is cleared, and
 *   one for the whole tour with how many legs are left, read from the record the tour page reads.
 * - Bullseye (`lib/game/bullseye.ts`): five tight rings held in one whole game, free or today's,
 *   and your rings holding their photos more often than Atlas's over at least
 *   `BULLSEYE_CALIBRATION_PHOTOS` photos, by Your calibration on Your map.
 * - Spot the clue (`lib/game/spotClue.ts`): Mind reader for Atlas's most telling square found on
 *   all five photos of one whole game, free or today's, and a running count of the hottest
 *   squares found in any game toward `SPOT_FOUND_STAMP`, by your read of Atlas on Your map.
 * - Trust Atlas? (`lib/game/trustAtlas.ts`): Lie detector for every call right in one whole game,
 *   free or today's, and calling more right than Atlas's own rule over at least
 *   `TRUST_READ_PHOTOS` photos, by your trust on Your map.
 * - Which fooled Atlas? (`lib/game/fooledAtlas.ts`): Blind spot for a run of `FOOLED_RUN_STAMP`
 *   right picks, free or today's, and picking more pairs right than Atlas's own sureness over at
 *   least `FOOLED_READ_PAIRS` pairs, by what fools Atlas on Your map.
 * - Hedge your bets (`lib/game/hedge.ts`): High roller for `HEDGE_GAME_STAMP` points in one whole
 *   game, free or today's, and scoring more points than Atlas's own probabilities over at least
 *   `HEDGE_READ_PHOTOS` photos, from the points your odds on Your map keeps.
 * - Match up (`lib/game/matchUp.ts`): Perfect match for all `MATCH_MAX` pairs right in one whole
 *   game, free or today's, and pairing more right than Atlas's pins over at least
 *   `MATCH_READ_BOARDS` boards, from the boards your mix-ups on Your map keeps.
 * - Think like Atlas (`lib/game/thinkAtlas.ts`): Model student for `THINK_GAME_STAMP` points in one
 *   whole game, free or today's, and pins nearer Atlas's guesses than the real places are, on
 *   average over at least `THINK_READ_PHOTOS` photos, from how you read Atlas on Your map.
 * - Photo by photo (`lib/game/photoByPhoto.ts`): First look for every country named right on its
 *   first photo in one whole game, free or today's, and more points than Atlas's pooled calls over
 *   at least `PBP_CALL_COUNTRIES` countries, from how early you call it on Your map.
 * - Push your luck (`lib/game/pushLuck.ts`): All in for every photo of one whole game, free or
 *   today's, taken all the way to a pin that paid, and more points kept than Atlas over at least
 *   `LUCK_STOP_PHOTOS` photos, from when to stop on Your map.
 * - Second opinion (`lib/game/secondOpinion.ts`): Good call for at least `SECOND_SHARP_MOVES` of
 *   Atlas's pins moved in one whole game, free or today's, every one landing nearer than Atlas's,
 *   and more points than Atlas over at least `SECOND_OVERRULE_PHOTOS` photos, from when to
 *   overrule on Your map.
 * - Same country? (`lib/game/sameCountry.ts`): Border sense for all `SAME_PAIRS` pairs called
 *   right in one whole game, free or today's, and more right calls than Atlas over the pairs it
 *   played, once at least `SAME_BORDER_PAIRS` pairs are counted in where borders blur on Your map.
 * - Find the country (`lib/game/findCountry.ts`): Pathfinder for all `FIND_ROUNDS` countries found
 *   in one whole game, free or today's, and more finds than Atlas over the rounds it played, once
 *   at least `FIND_STAMP_ROUNDS` rounds are counted in who you mistake for whom on Your map.
 * - Next door (`lib/game/nextDoor.ts`): Good neighbour for all `NEXT_DOOR_ROUNDS` neighbours found
 *   in one whole game, free or today's, and more finds than Atlas over the rounds it played, once
 *   at least `NEXT_DOOR_STAMP_ROUNDS` rounds are counted in your sense of distance on Your map.
 * - How far to the sea? (`lib/game/toTheSea.ts`): Shoreline for all `SEA_PHOTOS` photos called right
 *   in one whole game, free or today's, and more right than Atlas over the photos it pinned, once at
 *   least `SEA_STAMP_CALLS` calls are counted in your sense of the sea on Your map.
 * - How far from the equator? (`lib/game/equator.ts`): Sun reader for all `EQUATOR_PHOTOS` photos
 *   called right in one whole game, free or today's, and more right than Atlas over the photos it
 *   pinned, once at least `EQUATOR_STAMP_CALLS` calls are counted in your sense of latitude.
 * - North or south? (`lib/game/hemisphere.ts`): Line crosser for `HEMI_RUN_STAMP` sides called
 *   right in a row in one run, free or today's, and Pole star for more right than Atlas over the
 *   photos it pinned, once at least `HEMI_STAMP_CALLS` calls are counted in your sense of the
 *   hemispheres on Your map.
 * - East or west? (`lib/game/eastWest.ts`): Meridian walker for `EAST_WEST_RUN_STAMP` sides of
 *   Greenwich called right in a row in one run, and Chronometer for more right than Atlas over the
 *   photos it pinned, once at least `EAST_WEST_STAMP_CALLS` calls are counted in your sense of the
 *   meridian on Your map.
 * - Four corners (`lib/game/fourCorners.ts`): Compass rose for `FOUR_CORNERS_RUN_STAMP` quarters
 *   of the globe called right in a row in one run, free or today's, Four winds for one run that
 *   calls every quarter right at least `FOUR_CORNERS_SPREAD_STAMP` times, and Astrolabe for more
 *   right than Atlas over the photos it pinned, once at least `FOUR_CORNERS_STAMP_CALLS` calls are
 *   counted in your sense of the quarters on Your map.
 * - The compass games together: Boxing the compass for being ahead of Atlas in all three at once,
 *   each judged as its own Atlas stamp (Pole star, Chronometer, Astrolabe) judges it,
 *   and Seven bearings for all three of the day's finished `COMPASS_STAMP_DAYS` days in a row,
 *   read from the same tallies as a full week.
 *
 * The days every game keeps are the last `ARCHIVE_DAYS`, and the map's history is capped, so a
 * stamp could otherwise fade once its proof is gone. Each stamp is therefore written down under
 * `STAMPS_KEY` with the day it was first seen earned, and stays from then on, like a badge.
 * What comes back from storage is checked: unknown ids and malformed days are dropped.
 */

import { buildAlbum } from "@/lib/album";
import { BADGES, GLOBETROTTER_CONTINENTS, STREAK_DAYS, type BadgeId } from "@/lib/badges";
import { CONTINENT_OF, CONTINENTS, type Continent } from "@/lib/continents";
import { countryName } from "@/lib/countries";
import { compassFull, compassRun } from "@/lib/game/compassDay";
import { isDayKey } from "@/lib/game/dailyArchive";
import { regionSlug } from "@/lib/game/regions";
import { formatDistance, formatPoints } from "@/lib/geo";
import { loadClimateDays } from "@/lib/game/climateDaily";
import { loadGroundDays } from "@/lib/game/groundDaily";
import { GROUND_PHOTOS, loadBestGround } from "@/lib/game/onTheGround";
import { loadBestLeftRight } from "@/lib/game/leftRight";
import { BULLSEYE_PHOTOS, loadBestTight, tightRingsHeld } from "@/lib/game/bullseye";
import {
  calibrationLeader,
  emptyCalibration,
  heldRate,
  loadCalibration,
  totals,
  type Calibration,
} from "@/lib/game/bullseyeCalibration";
import { loadBullseyeDays } from "@/lib/game/bullseyeDaily";
import { SPOT_PHOTOS, loadBestHottest, spotTotals } from "@/lib/game/spotClue";
import { loadSpotDays } from "@/lib/game/spotDaily";
import { loadSpotRead } from "@/lib/game/spotRead";
import { TRUST_PHOTOS, loadBestTrust, trustTotals } from "@/lib/game/trustAtlas";
import { loadTrustDays } from "@/lib/game/trustDaily";
import { loadBestFooled } from "@/lib/game/fooledAtlas";
import { hedgeTotals, loadBestHedge } from "@/lib/game/hedge";
import { hedgeDayDone, loadHedgeDays } from "@/lib/game/hedgeDaily";
import {
  emptyHedgeOdds,
  hedgePointsLeader,
  loadHedgeOdds,
  type HedgeOdds,
} from "@/lib/game/hedgeOdds";
import { loadFooledDays } from "@/lib/game/fooledDaily";
import { MATCH_MAX, loadBestMatch } from "@/lib/game/matchUp";
import { loadMatchDays, matchDayDone, matchTotals } from "@/lib/game/matchDaily";
import { loadMatchBoards, matchLogTotals, type MatchBoardLog } from "@/lib/game/matchMixUps";
import { loadBestThink, thinkTotals } from "@/lib/game/thinkAtlas";
import { loadThinkDays, thinkDayDone } from "@/lib/game/thinkDaily";
import { loadThinkRead, thinkReadTotal, type ThinkRead } from "@/lib/game/thinkRead";
import { PBP_MAX, loadBestPbp, pbpTotals } from "@/lib/game/photoByPhoto";
import { loadPbpDays, pbpDayDone } from "@/lib/game/pbpDaily";
import {
  loadPbpCalls,
  pbpCallsTotal,
  sideCalls,
  sidePoints,
  type PbpCalls,
} from "@/lib/game/pbpCalls";
import { LUCK_PHOTOS, loadBestLuckPaid, luckTotals } from "@/lib/game/pushLuck";
import { loadLuckDays, luckDayDone } from "@/lib/game/luckDaily";
import { bankedTotal, loadLuckStops, type LuckStops } from "@/lib/game/luckStops";
import { SECOND_PHOTOS, loadBestSecondSharp, sharpMoves } from "@/lib/game/secondOpinion";
import { loadSecondDays, secondDayDone } from "@/lib/game/secondDaily";
import {
  loadOverrule,
  overruleTotal,
  yourPoints,
  type OverruleTally,
} from "@/lib/game/secondOverrule";
import { SAME_PAIRS, loadBestSame, sameScore } from "@/lib/game/sameCountry";
import { loadSameDays, sameDayDone, sameDayResults } from "@/lib/game/sameDaily";
import { bordersTotal, loadBorders, type BorderTally } from "@/lib/game/sameBorders";
import { FIND_ROUNDS, findScore, loadBestFind } from "@/lib/game/findCountry";
import { findDayDone, findDayResults, loadFindDays } from "@/lib/game/findDaily";
import { findLogTotals, loadFindRounds, type FindTally } from "@/lib/game/findMixUps";
import { NEXT_DOOR_ROUNDS, loadBestNextDoor, nextDoorScore } from "@/lib/game/nextDoor";
import { loadNextDoorDays, nextDoorDayDone, nextDoorDayResults } from "@/lib/game/nextDoorDaily";
import { loadNextDoorRounds, nextDoorTotals, type NextDoorTally } from "@/lib/game/nextDoorSense";
import { SEA_PHOTOS, loadBestSea, seaTotals } from "@/lib/game/toTheSea";
import { loadSeaDays, seaDayDone, seaDayResults } from "@/lib/game/seaDaily";
import { loadSeaCalls, seaSenseTotals, type SeaTally } from "@/lib/game/seaSense";
import { EQUATOR_PHOTOS, equatorTotals, loadBestEquator } from "@/lib/game/equator";
import { equatorDayDone, equatorDayResults, loadEquatorDays } from "@/lib/game/equatorDaily";
import { loadBestEastWest } from "@/lib/game/eastWest";
import { loadMeridianCalls } from "@/lib/game/meridianSense";
import { cornerSpread, FC_SPREAD_KEY, loadBestFourCorners } from "@/lib/game/fourCorners";
import { fcDayCounted, fcDayRun, loadFcDays } from "@/lib/game/fcDaily";
import { loadQuarterCalls } from "@/lib/game/quarterSense";
import { loadBestHemisphere } from "@/lib/game/hemisphere";
import { loadHemiCalls } from "@/lib/game/hemiSense";
import { hemiDayRun, loadHemiDays } from "@/lib/game/hemiDaily";
import { latSenseTotals, loadLatCalls, type LatTally } from "@/lib/game/latSense";
import {
  emptyFooledRead,
  fooledReadLeader,
  fooledReadTotals,
  loadFooledRead,
  type FooledRead,
} from "@/lib/game/fooledRead";
import {
  emptyTrustRead,
  loadTrustRead,
  trustReadLeader,
  trustReadTotals,
  type TrustRead,
} from "@/lib/game/trustRead";
import {
  clueReading,
  loadQuickRecord,
  percent,
  standing,
  standingLine,
  type Tally,
} from "@/lib/game/quickRecord";
import { loadSideDays } from "@/lib/game/sideDaily";
import { VERSUS_GAMES, type DayTally, type TodayGameId, type Versus } from "@/lib/game/today";
import { CLIMATE_PHOTOS, loadBestClimate } from "@/lib/game/whichClimate";
import { currentStreak, type PlayerRecord } from "@/lib/playerRecord";
import type { PlayedPhoto } from "@/lib/playedMap";
import { clearedCount, TOUR_ROUTE, type TourRecord } from "@/lib/tour";
import type { Units } from "@/lib/units";

export const STAMPS_KEY = "whereabout:stamps";

/** Full days in a row for "Full week". */
export const FULL_WEEK = 7;

/** A cleared continent's progress names the countries left once this few remain. */
export const NAME_LEFT = 3;

export type ContinentStampId = `cleared-${string}`;
export type AtlasStampId = `beat-atlas-${TodayGameId}`;
/** A Left or right? run this long earns the road reader. */
export const ROAD_READER_RUN = 10;

/** Photos of a clue read beside Atlas before a lead over it earns that clue's stamp. */
export const CLUE_PHOTOS = 30;

export const CLUE_STAMP_IDS = [
  "road-reader",
  "climate-reader",
  "ground-reader",
  "road-ahead",
  "climate-ahead",
  "ground-ahead",
] as const;
export type ClueStampId = (typeof CLUE_STAMP_IDS)[number];

/** The album's share stamps: a quarter, half and all of it found. */
export const ALBUM_SHARES = [
  { id: "album-quarter", name: "A quarter of the album", share: 1 / 4, icon: "🔖" },
  { id: "album-half", name: "Half the album", share: 1 / 2, icon: "📒" },
  { id: "album-whole", name: "The whole album", share: 1, icon: "📚" },
] as const;
export type AlbumShareStampId = (typeof ALBUM_SHARES)[number]["id"];
export type AlbumPageStampId = `album-${string}-page`;
export type TourLegStampId = `tour-${string}`;

/** Photos bet beside Atlas before holding your rings more often earns the calibration stamp. */
export const BULLSEYE_CALIBRATION_PHOTOS = 30;

export const BULLSEYE_STAMP_IDS = ["bullseye-five-tight", "bullseye-calibrated"] as const;
export type BullseyeStampId = (typeof BULLSEYE_STAMP_IDS)[number];

/** Atlas's hottest squares found, over every Spot the clue game, for the running-count stamp. */
export const SPOT_FOUND_STAMP = 25;

export const SPOT_STAMP_IDS = ["spot-mind-reader", "spot-found"] as const;
export type SpotStampId = (typeof SPOT_STAMP_IDS)[number];

/** Photos called in Trust Atlas? before calling more right than Atlas's own rule earns a stamp. */
export const TRUST_READ_PHOTOS = 50;

export const TRUST_STAMP_IDS = ["trust-lie-detector", "trust-second-opinion"] as const;
export type TrustStampId = (typeof TRUST_STAMP_IDS)[number];

/** Right picks in a row in one Which fooled Atlas? run that earn a stamp. */
export const FOOLED_RUN_STAMP = 10;

/** Pairs read in Which fooled Atlas? before picking more right than Atlas's sureness earns a stamp. */
export const FOOLED_READ_PAIRS = 50;

export const FOOLED_STAMP_IDS = ["fooled-blind-spot", "fooled-mind-over-model"] as const;
export type FooledStampId = (typeof FOOLED_STAMP_IDS)[number];

/** Points in one whole Hedge your bets game, of 5,000, that earn a stamp. */
export const HEDGE_GAME_STAMP = 4000;

/** Photos bet on in Hedge your bets before out-scoring Atlas's probabilities earns a stamp. */
export const HEDGE_READ_PHOTOS = 25;

export const HEDGE_STAMP_IDS = ["hedge-high-roller", "hedge-bookmaker"] as const;
export type HedgeStampId = (typeof HEDGE_STAMP_IDS)[number];

/** Boards locked in Match up before pairing more right than Atlas's pins earns a stamp. */
export const MATCH_READ_BOARDS = 10;

export const MATCH_STAMP_IDS = ["match-perfect", "match-fine-print"] as const;
export type MatchStampId = (typeof MATCH_STAMP_IDS)[number];

/** Points in one whole Think like Atlas game, of 25,000, that earn a stamp. */
export const THINK_GAME_STAMP = 20000;

/** Photos guessed in Think like Atlas before reading Atlas better than the truth earns a stamp. */
export const THINK_READ_PHOTOS = 25;

export const THINK_STAMP_IDS = ["think-model-student", "think-inside-job"] as const;
export type ThinkStampId = (typeof THINK_STAMP_IDS)[number];

/** Countries named in Photo by photo before out-scoring Atlas's pooled calls earns a stamp. */
export const PBP_CALL_COUNTRIES = 25;

export const PBP_STAMP_IDS = ["pbp-first-look", "pbp-quick-draw"] as const;
export type PbpStampId = (typeof PBP_STAMP_IDS)[number];

/** Push your luck photos played before keeping more than Atlas earns a stamp. */
export const LUCK_STOP_PHOTOS = 25;

export const LUCK_STAMP_IDS = ["luck-all-in", "luck-house-edge"] as const;
export type LuckStampId = (typeof LUCK_STAMP_IDS)[number];

/** Pins one whole Second opinion game must move, every one landing nearer than Atlas's. */
export const SECOND_SHARP_MOVES = 3;
/** Second opinion photos played before scoring more than Atlas earns a stamp. */
export const SECOND_OVERRULE_PHOTOS = 25;

export const SECOND_STAMP_IDS = ["second-good-call", "second-overruled"] as const;
export type SecondStampId = (typeof SECOND_STAMP_IDS)[number];

/** Same country? pairs counted before calling more right than Atlas earns a stamp. */
export const SAME_BORDER_PAIRS = 40;

export const SAME_STAMP_IDS = ["same-border-sense", "same-border-guard"] as const;
export type SameStampId = (typeof SAME_STAMP_IDS)[number];

/** Find the country rounds counted before finding more than Atlas earns a stamp. */
export const FIND_STAMP_ROUNDS = 40;

export const FIND_STAMP_IDS = ["find-pathfinder", "find-scout"] as const;
export type FindStampId = (typeof FIND_STAMP_IDS)[number];

/** Next door rounds counted before finding more neighbours than Atlas earns a stamp. */
export const NEXT_DOOR_STAMP_ROUNDS = 40;

export const NEXT_DOOR_STAMP_IDS = ["next-door-good-neighbour", "next-door-surveyor"] as const;
export type NextDoorStampId = (typeof NEXT_DOOR_STAMP_IDS)[number];

/** How far to the sea? calls counted before putting more right than Atlas earns a stamp. */
export const SEA_STAMP_CALLS = 40;

export const SEA_STAMP_IDS = ["sea-shoreline", "sea-tide-reader"] as const;
export type SeaStampId = (typeof SEA_STAMP_IDS)[number];

/** How far from the equator? calls counted before putting more right than Atlas earns a stamp. */
export const EQUATOR_STAMP_CALLS = 40;

export const EQUATOR_STAMP_IDS = ["equator-sun-reader", "equator-navigator"] as const;
export type EquatorStampId = (typeof EQUATOR_STAMP_IDS)[number];

/** Sides called right in a row in one North or south? run that earn a stamp. */
export const HEMI_RUN_STAMP = 15;

/** North or south? calls counted before putting more right than Atlas earns a stamp. */
export const HEMI_STAMP_CALLS = 40;

export const HEMI_STAMP_IDS = ["hemi-line-crosser", "hemi-pole-star"] as const;
export type HemiStampId = (typeof HEMI_STAMP_IDS)[number];

/** Sides of Greenwich called right in a row in one East or west? run that earn a stamp. */
export const EAST_WEST_RUN_STAMP = 15;

/** East or west? calls counted before putting more right than Atlas earns a stamp. */
export const EAST_WEST_STAMP_CALLS = 40;

export const EAST_WEST_STAMP_IDS = ["ew-meridian-walker", "ew-chronometer"] as const;
export type EastWestStampId = (typeof EAST_WEST_STAMP_IDS)[number];

/**
 * Quarters of the globe called right in a row in one Four corners run that earn a stamp. Fewer
 * than East or west?'s sides, as each call is one of four, not one of two.
 */
export const FOUR_CORNERS_RUN_STAMP = 10;

/** Four corners calls counted before putting more right than Atlas earns a stamp. */
export const FOUR_CORNERS_STAMP_CALLS = 40;

/**
 * Right calls every quarter of the globe needs in one Four corners run for Four winds, so a run
 * dealt mostly from one quarter doesn't earn it.
 */
export const FOUR_CORNERS_SPREAD_STAMP = 2;

export const FOUR_CORNERS_STAMP_IDS = ["fc-compass-rose", "fc-four-winds", "fc-astrolabe"] as const;
export type FourCornersStampId = (typeof FOUR_CORNERS_STAMP_IDS)[number];

/** The compass games Boxing the compass asks you to be ahead of Atlas in, each over its own bar. */
export const COMPASS_STAMP_GAMES = 3;

/** Days in a row with all three of the day's compass games finished for Seven bearings. */
export const COMPASS_STAMP_DAYS = 7;

export const COMPASS_STAMP_IDS = ["compass-boxing", "compass-week"] as const;
export type CompassStampId = (typeof COMPASS_STAMP_IDS)[number];

export type StampId =
  | BadgeId
  | ContinentStampId
  | "full-day"
  | "full-week"
  | AtlasStampId
  | ClueStampId
  | AlbumShareStampId
  | AlbumPageStampId
  | TourLegStampId
  | "tour-complete"
  | BullseyeStampId
  | SpotStampId
  | TrustStampId
  | FooledStampId
  | HedgeStampId
  | MatchStampId
  | ThinkStampId
  | PbpStampId
  | LuckStampId
  | SecondStampId
  | SameStampId
  | FindStampId
  | NextDoorStampId
  | SeaStampId
  | EquatorStampId
  | HemiStampId
  | EastWestStampId
  | FourCornersStampId
  | CompassStampId;

export type StampGroup =
  | "badges"
  | "continents"
  | "days"
  | "atlas"
  | "clues"
  | "album"
  | "tour"
  | "bullseye"
  | "spot"
  | "trust"
  | "fooled"
  | "hedge"
  | "match"
  | "think"
  | "pbp"
  | "luck"
  | "second"
  | "same"
  | "find"
  | "next-door"
  | "sea"
  | "equator"
  | "hemisphere"
  | "eastWest"
  | "fourCorners"
  | "compass";

export const STAMP_GROUPS: readonly { id: StampGroup; title: string }[] = [
  { id: "badges", title: "Badges" },
  { id: "continents", title: "Continents cleared" },
  { id: "days", title: "Full days" },
  { id: "atlas", title: "Beat Atlas" },
  { id: "clues", title: "Reading the clues" },
  { id: "album", title: "Your album" },
  { id: "tour", title: "World Tour" },
  { id: "bullseye", title: "Bullseye" },
  { id: "spot", title: "Spot the clue" },
  { id: "trust", title: "Trust Atlas?" },
  { id: "fooled", title: "Which fooled Atlas?" },
  { id: "hedge", title: "Hedge your bets" },
  { id: "match", title: "Match up" },
  { id: "think", title: "Think like Atlas" },
  { id: "pbp", title: "Photo by photo" },
  { id: "luck", title: "Push your luck" },
  { id: "second", title: "Second opinion" },
  { id: "same", title: "Same country?" },
  { id: "find", title: "Find the country" },
  { id: "next-door", title: "Next door" },
  { id: "sea", title: "How far to the sea?" },
  { id: "equator", title: "How far from the equator?" },
  { id: "hemisphere", title: "North or south?" },
  { id: "eastWest", title: "East or west?" },
  { id: "fourCorners", title: "Four corners" },
  { id: "compass", title: "The compass games" },
];

/** How far along an unearned stamp is: `have` of `need`, counted in `unit`. */
export interface StampProgress {
  have: number;
  need: number;
  /** Singular and plural, e.g. ["country", "countries"]. */
  unit: readonly [string, string];
}

export interface Stamp {
  id: StampId;
  group: StampGroup;
  name: string;
  /** How it is earned, shown whether or not it has been. */
  how: string;
  /** A picture for the stamp's face. */
  icon: string;
  earned: boolean;
  /** Absent when the stamp is all or nothing (a Hard game won, say). */
  progress: StampProgress | null;
  /** A line of detail: the countries still to play, the closest pin so far. */
  note: string | null;
}

/** Everything stamps are read from; each part is loaded and validated by its own module. */
export interface StampSources {
  record: PlayerRecord;
  played: readonly PlayedPhoto[];
  /** Today's tallies of the days kept, newest first (`dayTallies`). */
  tallies: readonly DayTally[];
  /** The countries the game deals photos from, by continent. */
  countries: Partial<Record<Continent, readonly string[]>>;
  now: Date;
  /** For the closest pin; kilometres if not given. */
  units?: Units;
  /** What the clue games keep (`loadClueSources`); none played if not given. */
  clues?: ClueSources;
  /**
   * Each photo the album holds, by id, with its continent (`bundledContinents`); the album is
   * read from it and `played`, as on the album page. No album stamps if not given or empty.
   */
  album?: Readonly<Record<string, Continent>>;
  /** The World Tour's route (`tourRoute`) and its record (`loadTour`); no tour stamps without. */
  tour?: { route: readonly Continent[]; record: TourRecord };
  /** What Bullseye keeps (`loadBullseyeSources`); none played if not given. */
  bullseye?: BullseyeSources;
  /** What Spot the clue keeps (`loadSpotSources`); none played if not given. */
  spot?: SpotSources;
  /** What Trust Atlas? keeps (`loadTrustSources`); none played if not given. */
  trust?: TrustSources;
  /** What Which fooled Atlas? keeps (`loadFooledSources`); none played if not given. */
  fooled?: FooledSources;
  /** What Hedge your bets keeps (`loadHedgeSources`); none played if not given. */
  hedge?: HedgeSources;
  /** What Match up keeps (`loadMatchSources`); none played if not given. */
  match?: MatchSources;
  /** What Think like Atlas keeps (`loadThinkSources`); none played if not given. */
  think?: ThinkSources;
  /** What Photo by photo keeps (`loadPbpSources`); none played if not given. */
  pbp?: PbpSources;
  /** What Push your luck keeps (`loadLuckSources`); none played if not given. */
  luck?: LuckSources;
  /** What Second opinion keeps (`loadSecondSources`); none played if not given. */
  second?: SecondSources;
  /** What Same country? keeps (`loadSameSources`); none played if not given. */
  same?: SameSources;
  /** What Find the country keeps (`loadFindSources`); none played if not given. */
  find?: FindSources;
  /** What Next door keeps (`loadNextDoorSources`); none played if not given. */
  nextDoor?: NextDoorSources;
  /** What How far to the sea? keeps (`loadSeaSources`); none played if not given. */
  sea?: SeaSources;
  /** What How far from the equator? keeps (`loadEquatorSources`); none played if not given. */
  equator?: EquatorSources;
  /** What North or south? keeps (`loadHemiSources`); none played if not given. */
  hemisphere?: HemiSources;
  /** What East or west? keeps (`loadEastWestSources`); none played if not given. */
  eastWest?: EastWestSources;
  /** What Four corners keeps (`loadFourCornersSources`); none played if not given. */
  fourCorners?: FourCornersSources;
}

/** What Four corners keeps, for its stamps. */
export interface FourCornersSources {
  /** The longest run of right calls, free or today's. */
  bestRun: number;
  /** The best `cornerSpread` of one run, free, near the cross or today's. */
  bestSpread: number;
  /** Every call, as your sense of the quarters on Your map counts them. */
  calls: LatTally;
}

/** What East or west? keeps, for its stamps. */
export interface EastWestSources {
  /** The longest run of right calls. */
  bestRun: number;
  /** Every call, as your sense of the meridian on Your map counts them. */
  calls: LatTally;
}

/** What North or south? keeps, for its stamps. */
export interface HemiSources {
  /** The longest run of right calls, free or today's. */
  bestRun: number;
  /** Every call, as your sense of the hemispheres on Your map counts them. */
  calls: LatTally;
}

/** What How far from the equator? keeps, for its stamps. */
export interface EquatorSources {
  /** The most photos called right in one whole game, free or today's. */
  mostRight: number;
  /** Every call, as your sense of latitude on Your map counts them. */
  calls: LatTally;
}

/** What How far to the sea? keeps, for its stamps. */
export interface SeaSources {
  /** The most photos called right in one whole game, free or today's. */
  mostRight: number;
  /** Every call, as your sense of the sea on Your map counts them. */
  calls: SeaTally;
}

/** What Next door keeps, for its stamps. */
export interface NextDoorSources {
  /** The most neighbours found in one whole game, free or today's. */
  mostFound: number;
  /** Every round tapped, as your sense of distance on Your map counts them. */
  rounds: NextDoorTally;
}

/** What Find the country keeps, for its stamps. */
export interface FindSources {
  /** The most countries found in one whole game, free or today's. */
  mostFound: number;
  /** Every round tapped, as who you mistake for whom on Your map counts them. */
  rounds: FindTally;
}

/** What Same country? keeps, for its stamps. */
export interface SameSources {
  /** The most right calls in one whole game, free or today's. */
  mostRight: number;
  /** Every pair called, both kinds added up, as where borders blur on Your map counts them. */
  borders: BorderTally;
}

/** What Second opinion keeps, for its stamps. */
export interface SecondSources {
  /** The most pins one whole game, free or today's, moved with every one landing nearer. */
  mostSharp: number;
  /** Every photo played, as when to overrule on Your map counts them. */
  overrule: OverruleTally;
}

/** What Push your luck keeps, for its stamps. */
export interface LuckSources {
  /** The most photos one whole game, free or today's, took all the way to a pin that paid. */
  mostPaid: number;
  /** Every photo played, as when to stop on Your map counts them. */
  stops: LuckStops;
}

/** What Photo by photo keeps, for its stamps. */
export interface PbpSources {
  /** The most points in one whole game, free or today's. */
  bestGame: number;
  /** Every country named, as how early you call it on Your map keeps them. */
  calls: PbpCalls;
}

/** What Think like Atlas keeps, for its stamps. */
export interface ThinkSources {
  /** The most points in one whole game, free or today's. */
  bestGame: number;
  /** Every photo guessed, as how you read Atlas on Your map keeps them. */
  read: ThinkRead;
}

/** What Match up keeps, for its stamps. */
export interface MatchSources {
  /** The most right pairs in one whole game, free or today's. */
  bestGame: number;
  /** Every board locked, both sides' pairings, as your mix-ups on Your map keeps them. */
  boards: readonly MatchBoardLog[];
}

/** What Hedge your bets keeps, for its stamps. */
export interface HedgeSources {
  /** The most points in one whole game, free or today's. */
  bestGame: number;
  /** Every photo bet on, with both sides' points, as your odds on Your map keeps them. */
  odds: HedgeOdds;
}

/** What Which fooled Atlas? keeps, for its stamps. */
export interface FooledSources {
  /** The longest run of right picks, free or today's. */
  bestRun: number;
  /** Every pair picked, by how far apart the misses were, as what fools Atlas reads it. */
  read: FooledRead;
}

/** What Trust Atlas? keeps, for its stamps. */
export interface TrustSources {
  /** The most calls right in one whole game, free or today's. */
  bestCorrect: number;
  /** Every call kept, by Atlas's sureness, as your trust on Your map reads it. */
  read: TrustRead;
}

/** What Spot the clue keeps, for its stamps. */
export interface SpotSources {
  /** The most of Atlas's hottest squares found in one whole game, free or today's. */
  bestHottest: number;
  /** Atlas's hottest squares found over every square locked in, as your read of Atlas counts. */
  found: number;
}

/** What Bullseye keeps, for its stamps. */
export interface BullseyeSources {
  /** The most 250 km rings held in one whole game, free or today's. */
  bestTight: number;
  /** Every ring bet and held, yours and Atlas's, as Your calibration counts them. */
  calibration: Calibration;
}

/** What the clue games keep, for the clue stamps. */
export interface ClueSources {
  /** The longest Left or right? run: the free runs' best or a day's run. */
  bestRun: number;
  /** Most photos right in one whole Which climate? game, free or today's. */
  bestClimate: number;
  /** Most photos right in one whole What's on the ground? game, free or today's. */
  bestGround: number;
  /** Your clue reading against Atlas's, free and daily, Clue mix included (`clueReading`). */
  road: Tally;
  climate: Tally;
  ground: Tally;
}

export const NO_CLUES: ClueSources = {
  bestRun: 0,
  bestClimate: 0,
  bestGround: 0,
  road: { runs: 0, rounds: 0, right: 0, atlasPlayed: 0, atlasRight: 0 },
  climate: { runs: 0, rounds: 0, right: 0, atlasPlayed: 0, atlasRight: 0 },
  ground: { runs: 0, rounds: 0, right: 0, atlasPlayed: 0, atlasRight: 0 },
};

const BADGE_ICONS: Record<BadgeId, string> = {
  "first-win": "🏅",
  bullseye: "🎯",
  "daily-five": "📅",
  globetrotter: "🌐",
  "hard-won": "⛰️",
};

const CONTINENT_ICONS: Partial<Record<Continent, string>> = {
  Africa: "🌍",
  Europe: "🌍",
  Asia: "🌏",
  Oceania: "🌏",
  "North America": "🌎",
  "South America": "🌎",
};

export function continentStampId(c: Continent): ContinentStampId {
  return `cleared-${regionSlug(c)}`;
}

export function atlasStampId(game: TodayGameId): AtlasStampId {
  return `beat-atlas-${game}`;
}

export function albumPageStampId(c: Continent): AlbumPageStampId {
  return `album-${regionSlug(c)}-page`;
}

export function tourLegStampId(c: Continent): TourLegStampId {
  return `tour-${regionSlug(c)}`;
}

/** Every stamp id there can be, in the order the page lists them. */
export const STAMP_IDS: readonly StampId[] = [
  ...BADGES.map((b) => b.id),
  ...GLOBETROTTER_CONTINENTS.map(continentStampId),
  "full-day",
  "full-week",
  ...VERSUS_GAMES.map((g) => atlasStampId(g.id)),
  ...CLUE_STAMP_IDS,
  ...ALBUM_SHARES.map((a) => a.id),
  ...CONTINENTS.map(albumPageStampId),
  ...TOUR_ROUTE.map(tourLegStampId),
  "tour-complete",
  ...BULLSEYE_STAMP_IDS,
  ...SPOT_STAMP_IDS,
  ...TRUST_STAMP_IDS,
  ...FOOLED_STAMP_IDS,
  ...HEDGE_STAMP_IDS,
  ...MATCH_STAMP_IDS,
  ...THINK_STAMP_IDS,
  ...PBP_STAMP_IDS,
  ...LUCK_STAMP_IDS,
  ...SECOND_STAMP_IDS,
  ...SAME_STAMP_IDS,
  ...FIND_STAMP_IDS,
  ...NEXT_DOOR_STAMP_IDS,
  ...SEA_STAMP_IDS,
  ...EQUATOR_STAMP_IDS,
  ...HEMI_STAMP_IDS,
  ...EAST_WEST_STAMP_IDS,
  ...FOUR_CORNERS_STAMP_IDS,
  ...COMPASS_STAMP_IDS,
];

const KNOWN: ReadonlySet<string> = new Set(STAMP_IDS);

export const isStampId = (v: unknown): v is StampId => typeof v === "string" && KNOWN.has(v);

const count = (n: number, [one, many]: readonly [string, string]) =>
  `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** "3 countries to go", for the next stamp up. */
export function toGo(p: StampProgress): string {
  return `${count(Math.max(0, p.need - p.have), p.unit)} to go`;
}

/** The longest run of full days among the tallies (consecutive days, newest first). */
export function longestFullRun(tallies: readonly DayTally[]): number {
  return longestRun(tallies, (t) => t.of > 0 && t.done >= t.of);
}

/** The longest run of days `kept` among the tallies (consecutive days, newest first). */
function longestRun(tallies: readonly DayTally[], kept: (t: DayTally) => boolean): number {
  let best = 0;
  let run = 0;
  for (const t of tallies) {
    run = kept(t) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** The current run of full days: from today if it is full, else from yesterday. */
function currentFullRun(tallies: readonly DayTally[]): number {
  const full = (t: DayTally) => t.of > 0 && t.done >= t.of;
  let days = 0;
  for (
    let i = tallies[0] && full(tallies[0]) ? 0 : 1;
    i < tallies.length && full(tallies[i]);
    i++
  ) {
    days++;
  }
  return days;
}

function closestKm(played: readonly PlayedPhoto[]): number | null {
  const km = played.map((p) => p.km).filter((k): k is number => k !== null);
  return km.length ? Math.min(...km) : null;
}

function badgeStamps({ record, played, now, units = "km" }: StampSources): Stamp[] {
  const has = new Set(record.badges);
  const continentsPlayed = GLOBETROTTER_CONTINENTS.filter(
    (c) => (record.continents[c]?.rounds ?? 0) > 0,
  ).length;
  const streak = currentStreak(record, now);
  const closest = closestKm(played);
  return BADGES.map((b): Stamp => {
    const earned = has.has(b.id);
    let progress: StampProgress | null = null;
    let note: string | null = null;
    switch (b.id) {
      case "first-win":
        progress = {
          have: Math.min(record.roundsWon, 1),
          need: 1,
          unit: ["round won", "rounds won"],
        };
        break;
      case "daily-five":
        progress = {
          have: Math.min(streak, STREAK_DAYS),
          need: STREAK_DAYS,
          unit: ["day", "days"],
        };
        if (!earned && record.bestStreak > streak)
          note = `Best run so far: ${count(record.bestStreak, ["day", "days"])}`;
        break;
      case "globetrotter":
        progress = {
          have: continentsPlayed,
          need: GLOBETROTTER_CONTINENTS.length,
          unit: ["continent", "continents"],
        };
        break;
      case "bullseye":
        if (!earned && closest !== null)
          note = `Closest pin so far: ${formatDistance(closest, units)}`;
        break;
      case "hard-won":
        break;
    }
    return {
      id: b.id,
      group: "badges",
      name: b.name,
      how: b.how,
      icon: BADGE_ICONS[b.id],
      earned,
      progress,
      note,
    };
  });
}

function continentStamps({ played, countries }: StampSources): Stamp[] {
  const seen = new Set(played.map((p) => p.country).filter((c): c is string => c !== null));
  return GLOBETROTTER_CONTINENTS.flatMap((c): Stamp[] => {
    const all = countries[c] ?? [];
    if (all.length === 0) return [];
    const left = all.filter((code) => !seen.has(code));
    const earned = left.length === 0;
    const names = left.map(countryName).sort((a, b) => a.localeCompare(b));
    return [
      {
        id: continentStampId(c),
        group: "continents",
        name: `${c} cleared`,
        how: `Pin a photo from each of the ${all.length} countries the game has in ${c}`,
        icon: CONTINENT_ICONS[c] ?? "🌐",
        earned,
        progress: {
          have: all.length - left.length,
          need: all.length,
          unit: ["country", "countries"],
        },
        note: !earned && left.length <= NAME_LEFT ? `Still to play: ${names.join(", ")}` : null,
      },
    ];
  });
}

function dayStamps({ tallies }: StampSources): Stamp[] {
  const today = tallies[0];
  const fullDay = tallies.some((t) => t.of > 0 && t.done >= t.of);
  const week = longestFullRun(tallies) >= FULL_WEEK;
  return [
    {
      id: "full-day",
      group: "days",
      name: "Full day",
      how: "Finish every daily game on Today in one day",
      icon: "☀️",
      earned: fullDay,
      progress: today ? { have: today.done, need: today.of, unit: ["game", "games"] } : null,
      note: null,
    },
    {
      id: "full-week",
      group: "days",
      name: "Full week",
      how: `Finish every daily game ${FULL_WEEK} days in a row`,
      icon: "🗓️",
      earned: week,
      progress: {
        have: Math.min(currentFullRun(tallies), FULL_WEEK),
        need: FULL_WEEK,
        unit: ["day", "days"],
      },
      note: null,
    },
  ];
}

/** A tally in its unit: "4,200 points", "14 in place", "3 right". */
export function versusTally(n: number, unit: string): string {
  return `${unit === "points" ? formatPoints(n) : n} ${unit}`;
}

/** "Closest so far: 3 right to Atlas's 4" or "Level with Atlas so far: 3 right each". */
export function closestWords(v: Pick<Versus, "you" | "atlas" | "unit">): string {
  if (v.you === v.atlas) return `Level with Atlas so far: ${versusTally(v.you, v.unit)} each`;
  const atlas = v.unit === "points" ? formatPoints(v.atlas) : String(v.atlas);
  return `Closest so far: ${versusTally(v.you, v.unit)} to Atlas's ${atlas}`;
}

/**
 * One stamp per game Atlas can be called on: earned on any day kept where you outscored it.
 * Unearned, the note is the closest you came, the day with the smallest gap (ties to the newest),
 * so a near miss shows how little is left; a game never finished against Atlas has no note.
 */
function atlasStamps({ tallies }: StampSources): Stamp[] {
  return VERSUS_GAMES.map((game): Stamp => {
    const calls = tallies
      .map((t) => t.versus?.[game.id])
      .filter((v): v is Versus => v !== undefined);
    const earned = calls.some((v) => v.call === "you");
    let closest: Versus | null = null;
    for (const v of calls) {
      if (!closest || v.you - v.atlas > closest.you - closest.atlas) closest = v;
    }
    return {
      id: atlasStampId(game.id),
      group: "atlas",
      name: `Beat Atlas: ${game.name}`,
      how: `Outscore Atlas at today's ${game.name}, with Atlas playing all of it too`,
      icon: game.icon,
      earned,
      progress: null,
      note: !earned && closest ? closestWords(closest) : null,
    };
  });
}

/**
 * A clue read better than Atlas: earned once both of you have read `CLUE_PHOTOS` photos of it
 * and your rate is ahead of Atlas's, by the same whole percentages Your map shows. Short of the
 * photos, the progress counts them; past them but not ahead, there is no progress left to make,
 * only the gap to close.
 */
function aheadStamp(id: ClueStampId, tally: Tally, name: string, how: string, icon: string): Stamp {
  const photos = Math.min(tally.rounds, tally.atlasPlayed);
  const enough = photos >= CLUE_PHOTOS;
  const s = standing(tally);
  const earned = enough && s.lead === "you";
  let note: string | null = null;
  if (!earned && enough) note = `${standingLine(tally, "photo")} Read on to pull ahead.`;
  else if (!earned && s.you !== null && s.atlas !== null)
    note = `So far: you ${s.you}%, Atlas ${s.atlas}%`;
  return {
    id,
    group: "clues",
    name,
    how,
    icon,
    earned,
    progress: enough
      ? null
      : {
          have: photos,
          need: CLUE_PHOTOS,
          unit: ["photo read with Atlas", "photos read with Atlas"],
        },
    note,
  };
}

/**
 * Every photo right in one whole game of five: `best` is the most right in a whole game kept,
 * and until the stamp is earned the note gives the rate over every call of that clue so far.
 */
function wholeGameStamp(
  id: ClueStampId,
  best: number,
  need: number,
  tally: Tally,
  name: string,
  how: string,
  icon: string,
  named: string,
): Stamp {
  const rate = percent(tally.right, tally.rounds);
  return {
    id,
    group: "clues",
    name,
    how,
    icon,
    earned: best >= need,
    progress: { have: Math.min(best, need), need, unit: ["photo right", "photos right"] },
    note: best < need && rate !== null ? `Right on ${rate}% of the ${named} you've named` : null,
  };
}

function clueStamps({ clues = NO_CLUES }: StampSources): Stamp[] {
  return [
    {
      id: "road-reader",
      group: "clues",
      name: "Road reader",
      how: `Call the side of the road right ${ROAD_READER_RUN} photos in a row at Left or right?`,
      icon: "🛣️",
      earned: clues.bestRun >= ROAD_READER_RUN,
      progress: {
        have: Math.min(clues.bestRun, ROAD_READER_RUN),
        need: ROAD_READER_RUN,
        unit: ["call in a row", "calls in a row"],
      },
      note: null,
    },
    wholeGameStamp(
      "climate-reader",
      clues.bestClimate,
      CLIMATE_PHOTOS,
      clues.climate,
      "Climate reader",
      `Name the climate of all ${CLIMATE_PHOTOS} photos of a Which climate? game`,
      "🌦️",
      "climates",
    ),
    wholeGameStamp(
      "ground-reader",
      clues.bestGround,
      GROUND_PHOTOS,
      clues.ground,
      "Ground reader",
      `Name the ground of all ${GROUND_PHOTOS} photos of a What's on the ground? game`,
      "🌱",
      "covers",
    ),
    aheadStamp(
      "road-ahead",
      clues.road,
      "Road ahead of Atlas",
      `Read the side of the road better than Atlas over at least ${CLUE_PHOTOS} photos`,
      "🚗",
    ),
    aheadStamp(
      "climate-ahead",
      clues.climate,
      "Climate ahead of Atlas",
      `Read the climate better than Atlas over at least ${CLUE_PHOTOS} photos`,
      "🌡️",
    ),
    aheadStamp(
      "ground-ahead",
      clues.ground,
      "Ground ahead of Atlas",
      `Read what covers the ground better than Atlas over at least ${CLUE_PHOTOS} photos`,
      "🌳",
    ),
  ];
}

/** Photos found before a share of the album is reached: never zero, so no stamp comes free. */
export function albumShareNeed(total: number, share: number): number {
  return Math.max(1, Math.ceil(total * share));
}

/**
 * The album's stamps, from the album as its page builds it (`buildAlbum`): a quarter, half and
 * all of it found, then one per continent the album has a page for, in the album's order. They
 * count photos only, never which ones, so a stamp gives nothing away the album doesn't.
 */
function albumStamps({ album: continents, played }: StampSources): Stamp[] {
  if (!continents) return [];
  const album = buildAlbum(continents, played);
  if (album.total === 0) return [];
  const unit = ["photo found", "photos found"] as const;
  const shares = ALBUM_SHARES.map((a): Stamp => {
    const need = albumShareNeed(album.total, a.share);
    return {
      id: a.id,
      group: "album",
      name: a.name,
      how:
        a.share === 1
          ? `Find all ${album.total} photos the game deals, on every continent`
          : `Find ${need} of the ${album.total} photos the game deals`,
      icon: a.icon,
      earned: album.found >= need,
      progress: { have: Math.min(album.found, need), need, unit },
      note: null,
    };
  });
  const pages = album.continents.map((row): Stamp => {
    const have = row.found.length;
    return {
      id: albumPageStampId(row.continent),
      group: "album",
      name: `${row.continent}'s page`,
      how: `Find all ${row.total} ${row.total === 1 ? "photo" : "photos"} the game deals in ${row.continent}`,
      icon: "📖",
      earned: have >= row.total,
      progress: { have, need: row.total, unit },
      note: null,
    };
  });
  return [...shares, ...pages];
}

/**
 * The World Tour's stamps: one per leg in route order, earned once the leg is cleared, then the
 * whole tour with the legs cleared counted. A leg played but not cleared notes its best game
 * against Atlas, the same lead or deficit the tour page shows, so a near miss says how near.
 */
function tourStamps({ tour }: StampSources): Stamp[] {
  if (!tour || tour.route.length === 0) return [];
  const { route, record } = tour;
  const legs = route.map((c): Stamp => {
    const leg = record[c];
    const earned = Boolean(leg?.cleared);
    return {
      id: tourLegStampId(c),
      group: "tour",
      name: `${c} leg`,
      how: `Outscore Atlas over a five-photo game in ${c}`,
      icon: "🚩",
      earned,
      progress: null,
      note:
        !earned && leg
          ? closestWords({ you: leg.best.you, atlas: leg.best.atlas, unit: "points" })
          : null,
    };
  });
  const cleared = clearedCount(route, record);
  const whole: Stamp = {
    id: "tour-complete",
    group: "tour",
    name: "The whole tour",
    how: `Clear all ${route.length} legs of the World Tour`,
    icon: "🗺️",
    earned: cleared >= route.length,
    progress: { have: cleared, need: route.length, unit: ["leg", "legs"] },
    note: null,
  };
  return [...legs, whole];
}

const pct = (rate: number | null) => `${Math.round((rate ?? 0) * 100)}%`;

/**
 * Bullseye's stamps. Five tight rings in one game counts the most held in a whole game kept.
 * Rings held more often than Atlas is earned once Atlas has bet on `BULLSEYE_CALIBRATION_PHOTOS`
 * photos beside you (it only bets on photos you bet on too) and your rings hold their photos more
 * often than its do, by the same comparison as Your calibration, so the stamp and Your map agree.
 */
function bullseyeStamps({ bullseye }: StampSources): Stamp[] {
  const bestTight = bullseye?.bestTight ?? 0;
  const cal = bullseye?.calibration ?? emptyCalibration();
  const you = totals(cal.you);
  const atlas = totals(cal.atlas);
  const photos = Math.min(you.bet, atlas.bet);
  const enough = photos >= BULLSEYE_CALIBRATION_PHOTOS;
  const leader = calibrationLeader(cal);
  const calibrated = enough && leader === "you";
  const rates = `yours ${pct(heldRate(you))}, Atlas's ${pct(heldRate(atlas))}`;
  let note: string | null = null;
  if (!calibrated && enough) note = `Rings held: ${rates}. Bet on to pull ahead.`;
  else if (!calibrated && leader !== null) note = `Rings held so far: ${rates}`;
  return [
    {
      id: "bullseye-five-tight",
      group: "bullseye",
      name: "Five tight rings",
      how: `Bet the tightest ring on all ${BULLSEYE_PHOTOS} photos of a Bullseye game and hold every one`,
      icon: "🏹",
      earned: bestTight >= BULLSEYE_PHOTOS,
      progress: {
        have: Math.min(bestTight, BULLSEYE_PHOTOS),
        need: BULLSEYE_PHOTOS,
        unit: ["tight ring in a game", "tight rings in a game"],
      },
      note: null,
    },
    {
      id: "bullseye-calibrated",
      group: "bullseye",
      name: "Surer than Atlas",
      how: `Hold your Bullseye rings more often than Atlas holds its over at least ${BULLSEYE_CALIBRATION_PHOTOS} photos`,
      icon: "⚖️",
      earned: calibrated,
      progress: enough
        ? null
        : {
            have: photos,
            need: BULLSEYE_CALIBRATION_PHOTOS,
            unit: ["photo bet with Atlas", "photos bet with Atlas"],
          },
      note,
    },
  ];
}

/**
 * Spot the clue's stamps. Mind reader counts the most of Atlas's hottest squares found in a whole
 * game kept; the running count is every square that was one of them, in any game, as your read
 * of Atlas on Your map counts them.
 */
function spotStamps({ spot }: StampSources): Stamp[] {
  const bestHottest = Math.min(spot?.bestHottest ?? 0, SPOT_PHOTOS);
  const found = spot?.found ?? 0;
  return [
    {
      id: "spot-mind-reader",
      group: "spot",
      name: "Mind reader",
      how: `Find Atlas's most telling square on all ${SPOT_PHOTOS} photos of a Spot the clue game`,
      icon: "🔮",
      earned: bestHottest >= SPOT_PHOTOS,
      progress: {
        have: bestHottest,
        need: SPOT_PHOTOS,
        unit: ["hottest square in a game", "hottest squares in a game"],
      },
      note: null,
    },
    {
      id: "spot-found",
      group: "spot",
      name: "Sharp eye",
      how: `Find Atlas's most telling square ${SPOT_FOUND_STAMP} times, in any Spot the clue game`,
      icon: "👁️",
      earned: found >= SPOT_FOUND_STAMP,
      progress:
        found >= SPOT_FOUND_STAMP
          ? null
          : { have: found, need: SPOT_FOUND_STAMP, unit: ["square found", "squares found"] },
      note: found >= SPOT_FOUND_STAMP ? `${found} found so far` : null,
    },
  ];
}

/**
 * Trust Atlas?'s stamps. Lie detector counts the most calls right in a whole game kept; Second
 * opinion compares your calls with Atlas's own rule on the same photos, by `trustReadLeader`, so
 * the stamp and your trust on Your map always agree.
 */
function trustStamps({ trust }: StampSources): Stamp[] {
  const bestCorrect = Math.min(trust?.bestCorrect ?? 0, TRUST_PHOTOS);
  const read = trust?.read ?? emptyTrustRead();
  const { photos, you, rule } = trustReadTotals(read);
  const enough = photos >= TRUST_READ_PHOTOS;
  const leader = trustReadLeader(read);
  const ahead = enough && leader === "you";
  const counts = `yours ${you}, Atlas's own rule ${rule}`;
  let note: string | null = null;
  if (ahead) note = `Calls right over ${photos} photos: ${counts}`;
  else if (enough) note = `Calls right over ${photos} photos: ${counts}. Call on to pull ahead.`;
  else if (leader !== null) note = `Calls right so far: ${counts}`;
  return [
    {
      id: "trust-lie-detector",
      group: "trust",
      name: "Lie detector",
      how: `Call all ${TRUST_PHOTOS} photos of a Trust Atlas? game right`,
      icon: "🕵️",
      earned: bestCorrect >= TRUST_PHOTOS,
      progress: {
        have: bestCorrect,
        need: TRUST_PHOTOS,
        unit: ["call right in a game", "calls right in a game"],
      },
      note: null,
    },
    {
      id: "trust-second-opinion",
      group: "trust",
      name: "Second opinion",
      how: `Call more Trust Atlas? photos right than Atlas's own sureness does, over at least ${TRUST_READ_PHOTOS} photos`,
      icon: "🧐",
      earned: ahead,
      progress: enough
        ? null
        : { have: photos, need: TRUST_READ_PHOTOS, unit: ["photo called", "photos called"] },
      note,
    },
  ];
}

/**
 * Which fooled Atlas?'s stamps. Blind spot counts the longest run kept; Mind over model compares
 * your picks with Atlas's own sureness on the same pairs, by `fooledReadLeader`, so the stamp and
 * what fools Atlas on Your map always agree. Dead heats are left out of both counts there, so
 * they are here too.
 */
function fooledStamps({ fooled }: StampSources): Stamp[] {
  const bestRun = Math.min(fooled?.bestRun ?? 0, FOOLED_RUN_STAMP);
  const read = fooled?.read ?? emptyFooledRead();
  const { pairs, you, atlas } = fooledReadTotals(read);
  const enough = pairs >= FOOLED_READ_PAIRS;
  const leader = fooledReadLeader(read);
  const ahead = enough && leader === "you";
  const counts = `yours ${you}, Atlas's own sureness ${atlas}`;
  let note: string | null = null;
  if (ahead) note = `Pairs right over ${pairs} pairs: ${counts}`;
  else if (enough) note = `Pairs right over ${pairs} pairs: ${counts}. Pick on to pull ahead.`;
  else if (leader !== null) note = `Pairs right so far: ${counts}`;
  return [
    {
      id: "fooled-blind-spot",
      group: "fooled",
      name: "Blind spot",
      how: `Pick ${FOOLED_RUN_STAMP} pairs right in a row in one Which fooled Atlas? run`,
      icon: "🙈",
      earned: bestRun >= FOOLED_RUN_STAMP,
      progress: {
        have: bestRun,
        need: FOOLED_RUN_STAMP,
        unit: ["pick in a row", "picks in a row"],
      },
      note: null,
    },
    {
      id: "fooled-mind-over-model",
      group: "fooled",
      name: "Mind over model",
      how: `Pick more Which fooled Atlas? pairs right than Atlas's own sureness does, over at least ${FOOLED_READ_PAIRS} pairs`,
      icon: "🧠",
      earned: ahead,
      progress: enough
        ? null
        : { have: pairs, need: FOOLED_READ_PAIRS, unit: ["pair read", "pairs read"] },
      note,
    },
  ];
}

/**
 * Hedge your bets' stamps. High roller counts the best whole game kept; Bookmaker compares both
 * sides' points over the same photos, by the game's own rule (`hedgePointsLeader`), counting
 * only photos bet on since points were kept. A level score is not out-scoring.
 */
function hedgeStamps({ hedge }: StampSources): Stamp[] {
  const best = Math.min(hedge?.bestGame ?? 0, HEDGE_GAME_STAMP);
  const odds = hedge?.odds ?? emptyHedgeOdds();
  const { photos, you, atlas } = odds.scored;
  const enough = photos >= HEDGE_READ_PHOTOS;
  const leader = hedgePointsLeader(odds);
  const ahead = enough && leader === "you";
  const fmt = (n: number) => n.toLocaleString("en-US");
  const counts = `yours ${fmt(you)}, Atlas's probabilities ${fmt(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Points over ${photos} photos: ${counts}`;
  else if (enough) note = `Points over ${photos} photos: ${counts}. Bet on to pull ahead.`;
  else if (leader !== null) note = `Points so far: ${counts}`;
  return [
    {
      id: "hedge-high-roller",
      group: "hedge",
      name: "High roller",
      how: `Score ${fmt(HEDGE_GAME_STAMP)} points or more in one whole Hedge your bets game`,
      icon: "🎰",
      earned: best >= HEDGE_GAME_STAMP,
      progress: { have: best, need: HEDGE_GAME_STAMP, unit: ["point", "points"] },
      note: null,
    },
    {
      id: "hedge-bookmaker",
      group: "hedge",
      name: "Bookmaker",
      how: `Score more Hedge your bets points than Atlas's own probabilities, over at least ${HEDGE_READ_PHOTOS} photos`,
      icon: "⚖️",
      earned: ahead,
      progress: enough
        ? null
        : { have: photos, need: HEDGE_READ_PHOTOS, unit: ["photo bet on", "photos bet on"] },
      note,
    },
  ];
}

/**
 * Match up's stamps. Perfect match counts the best whole game kept; Fine print compares your
 * right pairs with Atlas's pins' over the same boards, as your mix-ups on Your map keeps them. A
 * level count is not out-pairing.
 */
function matchStamps({ match }: StampSources): Stamp[] {
  const best = Math.min(match?.bestGame ?? 0, MATCH_MAX);
  const { boards, pairs, you, atlas } = matchLogTotals(match?.boards ?? []);
  const enough = boards >= MATCH_READ_BOARDS;
  const ahead = enough && you > atlas;
  const fmt = (n: number) => n.toLocaleString("en-US");
  const counts = `yours ${fmt(you)} of ${fmt(pairs)}, Atlas's pins ${fmt(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Right pairs over ${fmt(boards)} boards: ${counts}`;
  else if (enough)
    note = `Right pairs over ${fmt(boards)} boards: ${counts}. Pair on to pull ahead.`;
  else if (boards > 0) note = `Right pairs so far: ${counts}`;
  return [
    {
      id: "match-perfect",
      group: "match",
      name: "Perfect match",
      how: `Pair all ${MATCH_MAX} photos right in one whole Match up game`,
      icon: "🧩",
      earned: best >= MATCH_MAX,
      progress: { have: best, need: MATCH_MAX, unit: ["pair", "pairs"] },
      note: null,
    },
    {
      id: "match-fine-print",
      group: "match",
      name: "Fine print",
      how: `Pair more Match up photos right than Atlas's pins do, over at least ${MATCH_READ_BOARDS} boards`,
      icon: "🔍",
      earned: ahead,
      progress: enough
        ? null
        : { have: boards, need: MATCH_READ_BOARDS, unit: ["board locked", "boards locked"] },
      note,
    },
  ];
}

/**
 * Think like Atlas's stamps. Model student counts the best whole game kept; Inside job compares
 * how far your pins landed from Atlas's with how far Atlas's landed from the truth, summed over
 * the same photos as how you read Atlas keeps them. Level is not nearer.
 */
function thinkStamps({ think }: StampSources): Stamp[] {
  const best = Math.min(think?.bestGame ?? 0, THINK_GAME_STAMP);
  const { photos, youKm, missKm } = thinkReadTotal(think?.read ?? {});
  const enough = photos >= THINK_READ_PHOTOS;
  const ahead = enough && youKm < missKm;
  const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
  const counts =
    photos > 0
      ? `your pins ${fmt(youKm / photos)} km from Atlas's on average, Atlas's ${fmt(missKm / photos)} km from the truth`
      : "";
  let note: string | null = null;
  if (ahead) note = `Over ${photos} photos: ${counts}`;
  else if (enough) note = `Over ${photos} photos: ${counts}. Read on to get nearer.`;
  else if (photos > 0) note = `So far: ${counts}`;
  return [
    {
      id: "think-model-student",
      group: "think",
      name: "Model student",
      how: `Score ${fmt(THINK_GAME_STAMP)} points or more in one whole Think like Atlas game`,
      icon: "🧠",
      earned: best >= THINK_GAME_STAMP,
      progress: { have: best, need: THINK_GAME_STAMP, unit: ["point", "points"] },
      note: null,
    },
    {
      id: "think-inside-job",
      group: "think",
      name: "Inside job",
      how: `Pin nearer Atlas's guesses than the real places are, on average over at least ${THINK_READ_PHOTOS} Think like Atlas photos`,
      icon: "🕵️",
      earned: ahead,
      progress: enough
        ? null
        : { have: photos, need: THINK_READ_PHOTOS, unit: ["photo guessed", "photos guessed"] },
      note,
    },
  ];
}

/**
 * Photo by photo's stamps. First look counts the best whole game kept: every country right on its
 * first photo is the most a game can score. Quick draw sets your points against Atlas's pooled
 * calls over the same countries as how early you call it keeps them, a country Atlas sat out
 * scoring it nothing; level is not ahead.
 */
function pbpStamps({ pbp }: StampSources): Stamp[] {
  const best = Math.min(pbp?.bestGame ?? 0, PBP_MAX);
  const total = pbpCallsTotal(pbp?.calls ?? {});
  const countries = sideCalls(total.you);
  const you = sidePoints(total.you);
  const atlas = sidePoints(total.atlas);
  const enough = countries >= PBP_CALL_COUNTRIES;
  const ahead = enough && you > atlas;
  const counts = `you ${you} points, Atlas ${atlas}`;
  let note: string | null = null;
  if (ahead) note = `Over ${countries} countries: ${counts}`;
  else if (enough) note = `Over ${countries} countries: ${counts}. Call on to pull ahead.`;
  else if (countries > 0) note = `So far: ${counts}`;
  return [
    {
      id: "pbp-first-look",
      group: "pbp",
      name: "First look",
      how: `Name every country right on its first photo in one whole Photo by photo game, ${PBP_MAX} points`,
      icon: "👀",
      earned: best >= PBP_MAX,
      progress: { have: best, need: PBP_MAX, unit: ["point", "points"] },
      note: null,
    },
    {
      id: "pbp-quick-draw",
      group: "pbp",
      name: "Quick draw",
      how: `Score more than Atlas's pooled calls over at least ${PBP_CALL_COUNTRIES} Photo by photo countries`,
      icon: "⚡",
      earned: ahead,
      progress: enough
        ? null
        : { have: countries, need: PBP_CALL_COUNTRIES, unit: ["country named", "countries named"] },
      note,
    },
  ];
}

/**
 * Push your luck's stamps. All in counts the most photos one whole game took all the way to a
 * pin that kept the pot. House edge sets the points you kept against Atlas's over the photos when
 * to stop counts, a photo Atlas sat out keeping it nothing; level is not ahead.
 */
function luckStamps({ luck }: StampSources): Stamp[] {
  const most = Math.min(luck?.mostPaid ?? 0, LUCK_PHOTOS);
  const photos = luck?.stops.you.photos ?? 0;
  const you = luck ? bankedTotal(luck.stops.you) : 0;
  const atlas = luck ? bankedTotal(luck.stops.atlas) : 0;
  const enough = photos >= LUCK_STOP_PHOTOS;
  const ahead = enough && you > atlas;
  const counts = `you kept ${formatPoints(you)} points, Atlas ${formatPoints(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Over ${photos} photos: ${counts}`;
  else if (enough) note = `Over ${photos} photos: ${counts}. Play on to pull ahead.`;
  else if (photos > 0) note = `So far: ${counts}`;
  return [
    {
      id: "luck-all-in",
      group: "luck",
      name: "All in",
      how: `Take all ${LUCK_PHOTOS} photos of one whole Push your luck game to a pin that pays`,
      icon: "🎲",
      earned: most >= LUCK_PHOTOS,
      progress: { have: most, need: LUCK_PHOTOS, unit: ["paying pin", "paying pins"] },
      note: null,
    },
    {
      id: "luck-house-edge",
      group: "luck",
      name: "House edge",
      how: `Keep more points than Atlas over at least ${LUCK_STOP_PHOTOS} Push your luck photos`,
      icon: "🏦",
      earned: ahead,
      progress: enough
        ? null
        : { have: photos, need: LUCK_STOP_PHOTOS, unit: ["photo played", "photos played"] },
      note,
    },
  ];
}

/**
 * Second opinion's stamps. Good call counts the most pins one whole game moved with every one
 * landing nearer than Atlas's; a game with any moved pin level or further counts none. Overruled
 * sets your points against Atlas's over the photos when to overrule counts, which is what keeping
 * every one of its pins would have scored; level is not ahead.
 */
function secondStamps({ second }: StampSources): Stamp[] {
  const most = Math.min(second?.mostSharp ?? 0, SECOND_PHOTOS);
  const photos = second?.overrule.photos ?? 0;
  const you = second ? yourPoints(second.overrule) : 0;
  const atlas = second?.overrule.keepPoints ?? 0;
  const enough = photos >= SECOND_OVERRULE_PHOTOS;
  const ahead = enough && you > atlas;
  const counts = `you ${formatPoints(you)} points, Atlas ${formatPoints(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Over ${photos} photos: ${counts}`;
  else if (enough) note = `Over ${photos} photos: ${counts}. Move a pin when you know better.`;
  else if (photos > 0) note = `So far: ${counts}`;
  return [
    {
      id: "second-good-call",
      group: "second",
      name: "Good call",
      how: `Move at least ${SECOND_SHARP_MOVES} of Atlas's pins in one whole Second opinion game and land every pin you move nearer than Atlas's`,
      icon: "🦉",
      earned: most >= SECOND_SHARP_MOVES,
      progress: {
        have: Math.min(most, SECOND_SHARP_MOVES),
        need: SECOND_SHARP_MOVES,
        unit: ["pin moved nearer", "pins moved nearer"],
      },
      note: null,
    },
    {
      id: "second-overruled",
      group: "second",
      name: "Overruled",
      how: `Score more points than Atlas over at least ${SECOND_OVERRULE_PHOTOS} Second opinion photos`,
      icon: "🔨",
      earned: ahead,
      progress: enough
        ? null
        : { have: photos, need: SECOND_OVERRULE_PHOTOS, unit: ["photo played", "photos played"] },
      note,
    },
  ];
}

/**
 * Same country?'s stamps. Border sense counts the most right calls in one whole game. Border guard
 * sets your right calls against Atlas's over the pairs it played (it sits out a pair it named no
 * country for), once enough pairs are counted; level is not ahead.
 */
function sameStamps({ same }: StampSources): Stamp[] {
  const most = Math.min(same?.mostRight ?? 0, SAME_PAIRS);
  const pairs = same?.borders.pairs ?? 0;
  const you = same?.borders.rightWhereAtlas ?? 0;
  const atlas = same?.borders.atlasRight ?? 0;
  const atlasPlayed = same?.borders.atlasPlayed ?? 0;
  const enough = pairs >= SAME_BORDER_PAIRS;
  const ahead = enough && you > atlas;
  const counts = `on the ${atlasPlayed.toLocaleString("en-US")} Atlas played, you called ${you.toLocaleString("en-US")} right, Atlas ${atlas.toLocaleString("en-US")}`;
  let note: string | null = null;
  if (ahead) note = `Over ${pairs} pairs, ${counts}`;
  else if (enough) note = `Over ${pairs} pairs, ${counts}. Look for what changes at a border.`;
  else if (atlasPlayed > 0) note = `So far, ${counts}`;
  return [
    {
      id: "same-border-sense",
      group: "same",
      name: "Border sense",
      how: `Call all ${SAME_PAIRS} pairs right in one whole Same country? game`,
      icon: "🛂",
      earned: most >= SAME_PAIRS,
      progress: { have: most, need: SAME_PAIRS, unit: ["right call", "right calls"] },
      note: null,
    },
    {
      id: "same-border-guard",
      group: "same",
      name: "Border guard",
      how: `Call more pairs right than Atlas over at least ${SAME_BORDER_PAIRS} Same country? pairs, set against the pairs it played`,
      icon: "🚧",
      earned: ahead,
      progress: enough
        ? null
        : { have: pairs, need: SAME_BORDER_PAIRS, unit: ["pair called", "pairs called"] },
      note,
    },
  ];
}

/**
 * Find the country's stamps. Pathfinder counts the most countries found in one whole game. Scout
 * sets your finds against Atlas's over the rounds it played (it sits out a round where it listed
 * the named country for none of the photos), once enough rounds are counted; level is not ahead.
 */
function findStamps({ find }: StampSources): Stamp[] {
  const most = Math.min(find?.mostFound ?? 0, FIND_ROUNDS);
  const rounds = find?.rounds.rounds ?? 0;
  const you = find?.rounds.foundWhereAtlas ?? 0;
  const atlas = find?.rounds.atlasFound ?? 0;
  const atlasPlayed = find?.rounds.atlasPlayed ?? 0;
  const enough = rounds >= FIND_STAMP_ROUNDS;
  const ahead = enough && you > atlas;
  const n = (v: number) => v.toLocaleString("en-US");
  const counts = `on the ${n(atlasPlayed)} Atlas played, you found ${n(you)}, Atlas ${n(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Over ${n(rounds)} rounds, ${counts}`;
  else if (enough) {
    note = `Over ${n(rounds)} rounds, ${counts}. Your map lists who you mistake for whom.`;
  } else if (atlasPlayed > 0) note = `So far, ${counts}`;
  return [
    {
      id: "find-pathfinder",
      group: "find",
      name: "Pathfinder",
      how: `Find all ${FIND_ROUNDS} countries in one whole Find the country game`,
      icon: "🧭",
      earned: most >= FIND_ROUNDS,
      progress: { have: most, need: FIND_ROUNDS, unit: ["country found", "countries found"] },
      note: null,
    },
    {
      id: "find-scout",
      group: "find",
      name: "Scout",
      how: `Find more countries than Atlas over at least ${FIND_STAMP_ROUNDS} Find the country rounds, set against the rounds it played`,
      icon: "🔭",
      earned: ahead,
      progress: enough
        ? null
        : { have: rounds, need: FIND_STAMP_ROUNDS, unit: ["round played", "rounds played"] },
      note,
    },
  ];
}

/**
 * Next door's stamps. Good neighbour counts the most neighbours found in one whole game. Surveyor
 * sets your finds against Atlas's over the rounds it played (it sits out a round where it didn't
 * pin all four photos), once enough rounds are counted; level is not ahead.
 */
function nextDoorStamps({ nextDoor }: StampSources): Stamp[] {
  const most = Math.min(nextDoor?.mostFound ?? 0, NEXT_DOOR_ROUNDS);
  const rounds = nextDoor?.rounds.rounds ?? 0;
  const you = nextDoor?.rounds.foundWhereAtlas ?? 0;
  const atlas = nextDoor?.rounds.atlasFound ?? 0;
  const atlasPlayed = nextDoor?.rounds.atlasPlayed ?? 0;
  const enough = rounds >= NEXT_DOOR_STAMP_ROUNDS;
  const ahead = enough && you > atlas;
  const n = (v: number) => v.toLocaleString("en-US");
  const counts = `on the ${n(atlasPlayed)} Atlas played, you found ${n(you)}, Atlas ${n(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Over ${n(rounds)} rounds, ${counts}`;
  else if (enough) {
    note = `Over ${n(rounds)} rounds, ${counts}. Your map shows your sense of distance.`;
  } else if (atlasPlayed > 0) note = `So far, ${counts}`;
  return [
    {
      id: "next-door-good-neighbour",
      group: "next-door",
      name: "Good neighbour",
      how: `Find all ${NEXT_DOOR_ROUNDS} neighbours in one whole Next door game`,
      icon: "🏘️",
      earned: most >= NEXT_DOOR_ROUNDS,
      progress: {
        have: most,
        need: NEXT_DOOR_ROUNDS,
        unit: ["neighbour found", "neighbours found"],
      },
      note: null,
    },
    {
      id: "next-door-surveyor",
      group: "next-door",
      name: "Surveyor",
      how: `Find more neighbours than Atlas over at least ${NEXT_DOOR_STAMP_ROUNDS} Next door rounds, set against the rounds it played`,
      icon: "📐",
      earned: ahead,
      progress: enough
        ? null
        : { have: rounds, need: NEXT_DOOR_STAMP_ROUNDS, unit: ["round played", "rounds played"] },
      note,
    },
  ];
}

/**
 * How far to the sea?'s stamps. Shoreline counts the most photos called right in one whole game.
 * Tide reader sets your right calls against Atlas's over the photos it pinned (it sits out a photo
 * it never pinned), once enough calls are counted; level is not ahead.
 */
function seaStamps({ sea }: StampSources): Stamp[] {
  const most = Math.min(sea?.mostRight ?? 0, SEA_PHOTOS);
  const calls = sea?.calls.calls ?? 0;
  const you = sea?.calls.rightWhereAtlas ?? 0;
  const atlas = sea?.calls.atlasRight ?? 0;
  const atlasPlayed = sea?.calls.atlasPlayed ?? 0;
  const enough = calls >= SEA_STAMP_CALLS;
  const ahead = enough && you > atlas;
  const n = (v: number) => v.toLocaleString("en-US");
  const counts = `on the ${n(atlasPlayed)} Atlas pinned, you put ${n(you)} right, Atlas ${n(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Over ${n(calls)} photos, ${counts}`;
  else if (enough) {
    note = `Over ${n(calls)} photos, ${counts}. Your map shows your sense of the sea.`;
  } else if (atlasPlayed > 0) note = `So far, ${counts}`;
  return [
    {
      id: "sea-shoreline",
      group: "sea",
      name: "Shoreline",
      how: `Call all ${SEA_PHOTOS} photos right in one whole How far to the sea? game`,
      icon: "🏖️",
      earned: most >= SEA_PHOTOS,
      progress: { have: most, need: SEA_PHOTOS, unit: ["photo right", "photos right"] },
      note: null,
    },
    {
      id: "sea-tide-reader",
      group: "sea",
      name: "Tide reader",
      how: `Call more photos right than Atlas over at least ${SEA_STAMP_CALLS} How far to the sea? photos, set against the ones it pinned`,
      icon: "🌊",
      earned: ahead,
      progress: enough
        ? null
        : { have: calls, need: SEA_STAMP_CALLS, unit: ["photo called", "photos called"] },
      note,
    },
  ];
}

/**
 * How far from the equator?'s stamps. Sun reader counts the most photos called right in one whole
 * game. Navigator sets your right calls against Atlas's over the photos it pinned (it sits out a
 * photo it never pinned), once enough calls are counted; level is not ahead.
 */
function equatorStamps({ equator }: StampSources): Stamp[] {
  const most = Math.min(equator?.mostRight ?? 0, EQUATOR_PHOTOS);
  const calls = equator?.calls.calls ?? 0;
  const you = equator?.calls.rightWhereAtlas ?? 0;
  const atlas = equator?.calls.atlasRight ?? 0;
  const atlasPlayed = equator?.calls.atlasPlayed ?? 0;
  const enough = calls >= EQUATOR_STAMP_CALLS;
  const ahead = enough && you > atlas;
  const n = (v: number) => v.toLocaleString("en-US");
  const counts = `on the ${n(atlasPlayed)} Atlas pinned, you put ${n(you)} right, Atlas ${n(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Over ${n(calls)} photos, ${counts}`;
  else if (enough) {
    note = `Over ${n(calls)} photos, ${counts}. Your map shows your sense of latitude.`;
  } else if (atlasPlayed > 0) note = `So far, ${counts}`;
  return [
    {
      id: "equator-sun-reader",
      group: "equator",
      name: "Sun reader",
      how: `Call all ${EQUATOR_PHOTOS} photos right in one whole How far from the equator? game`,
      icon: "🌅",
      earned: most >= EQUATOR_PHOTOS,
      progress: { have: most, need: EQUATOR_PHOTOS, unit: ["photo right", "photos right"] },
      note: null,
    },
    {
      id: "equator-navigator",
      group: "equator",
      name: "Navigator",
      how: `Call more photos right than Atlas over at least ${EQUATOR_STAMP_CALLS} How far from the equator? photos, set against the ones it pinned`,
      icon: "⛵",
      earned: ahead,
      progress: enough
        ? null
        : { have: calls, need: EQUATOR_STAMP_CALLS, unit: ["photo called", "photos called"] },
      note,
    },
  ];
}

/** Every stamp as the browser's records stand, before what was kept is added in. */
export function readStamps(sources: StampSources): Stamp[] {
  return [
    ...badgeStamps(sources),
    ...continentStamps(sources),
    ...dayStamps(sources),
    ...atlasStamps(sources),
    ...clueStamps(sources),
    ...albumStamps(sources),
    ...tourStamps(sources),
    ...bullseyeStamps(sources),
    ...spotStamps(sources),
    ...trustStamps(sources),
    ...fooledStamps(sources),
    ...hedgeStamps(sources),
    ...matchStamps(sources),
    ...thinkStamps(sources),
    ...pbpStamps(sources),
    ...luckStamps(sources),
    ...secondStamps(sources),
    ...sameStamps(sources),
    ...findStamps(sources),
    ...nextDoorStamps(sources),
    ...seaStamps(sources),
    ...equatorStamps(sources),
    ...hemiStamps(sources),
    ...eastWestStamps(sources),
    ...fourCornersStamps(sources),
    ...compassStamps(sources),
  ];
}

/**
 * What Bullseye keeps in this browser, for `StampSources.bullseye`: the most tight rings held in
 * a whole free game, or in one of today's games played out, and every bet as Your calibration
 * counts them. A friend's challenge counts toward the calibration but not the five tight rings,
 * as it never counts toward the best either.
 */
export function loadBullseyeSources(): BullseyeSources {
  const days = Object.values(loadBullseyeDays())
    .filter((d) => d.results.length >= BULLSEYE_PHOTOS)
    .map((d) => tightRingsHeld(d.results));
  return { bestTight: Math.max(loadBestTight(), ...days), calibration: loadCalibration() };
}

/**
 * What Spot the clue keeps in this browser, for `StampSources.spot`: the most of Atlas's hottest
 * squares found in a whole free game, or in one of today's games played out, and every one found
 * as your read of Atlas counts them. A friend's challenge counts toward the running count but not
 * Mind reader, as it never counts toward the best either.
 */
export function loadSpotSources(): SpotSources {
  const days = Object.values(loadSpotDays())
    .filter((d) => d.results.length >= SPOT_PHOTOS)
    .map((d) => spotTotals(d.results).hottest);
  return { bestHottest: Math.max(loadBestHottest(), ...days), found: loadSpotRead().hottest };
}

/**
 * What Trust Atlas? keeps in this browser, for `StampSources.trust`: the most calls right in a
 * whole free game, or in one of today's games played out, and every call as your trust on Your
 * map counts them. A friend's challenge counts toward the calls but not Lie detector, as it
 * never counts toward the best either.
 */
export function loadTrustSources(): TrustSources {
  const days = Object.values(loadTrustDays())
    .filter((d) => d.results.length >= TRUST_PHOTOS)
    .map((d) => trustTotals(d.results).correct);
  return { bestCorrect: Math.max(loadBestTrust(), ...days), read: loadTrustRead() };
}

/**
 * What Which fooled Atlas? keeps in this browser, for `StampSources.fooled`: the longest free run
 * (kept after every right pick, so a run left midway counts as far as it got), or the longest of
 * today's runs kept, and every pair as what fools Atlas counts them. A friend's challenge counts
 * toward the pairs but not Blind spot, as it never counts toward the best either.
 */
export function loadFooledSources(): FooledSources {
  const days = Object.values(loadFooledDays()).map((d) => d.streak);
  return { bestRun: Math.max(loadBestFooled(), ...days), read: loadFooledRead() };
}

/**
 * What Hedge your bets keeps in this browser, for `StampSources.hedge`: the best free game (kept
 * only once a whole game is bet), or the most points of today's games bet through, and every
 * photo's points as your odds counts them. A friend's challenge counts toward the photos but not
 * High roller, as it never counts toward the best either.
 */
export function loadHedgeSources(): HedgeSources {
  const days = Object.values(loadHedgeDays())
    .filter((d) => hedgeDayDone(d))
    .map((d) => hedgeTotals(d.results).total);
  return { bestGame: Math.max(loadBestHedge(), ...days), odds: loadHedgeOdds() };
}

/**
 * What Match up keeps in this browser, for `StampSources.match`: the best free game (kept only
 * once a whole game is locked), or the most right pairs of today's games locked through, and every
 * board as your mix-ups counts them. A friend's challenge counts toward the boards but not
 * Perfect match, as it never counts toward the best either.
 */
export function loadMatchSources(): MatchSources {
  const days = Object.values(loadMatchDays())
    .filter((d) => matchDayDone(d))
    .map((d) => matchTotals(d.boards).total);
  return { bestGame: Math.max(loadBestMatch(), ...days), boards: loadMatchBoards() };
}

/**
 * What Think like Atlas keeps in this browser, for `StampSources.think`: the best free game (kept
 * only once a whole game is guessed), or the most points of today's games guessed through, and
 * every photo as how you read Atlas counts them. A friend's challenge counts toward the photos but
 * not Model student, as it never counts toward the best either.
 */
export function loadThinkSources(): ThinkSources {
  const days = Object.values(loadThinkDays())
    .filter((d) => thinkDayDone(d))
    .map((d) => thinkTotals(d.results).total);
  return { bestGame: Math.max(loadBestThink(), ...days), read: loadThinkRead() };
}

/**
 * What Photo by photo keeps in this browser, for `StampSources.pbp`: the best free game (kept only
 * once a whole game is named), or the most points of today's games named through, and every
 * country as how early you call it counts them. A friend's challenge counts toward the countries
 * but not First look, as it never counts toward the best either.
 */
export function loadPbpSources(): PbpSources {
  const days = Object.values(loadPbpDays())
    .filter((d) => pbpDayDone(d))
    .map((d) => pbpTotals(d.results).you);
  return { bestGame: Math.max(loadBestPbp(), ...days), calls: loadPbpCalls() };
}

/**
 * What Push your luck keeps in this browser, for `StampSources.luck`: the most photos a whole free
 * game took all the way and kept, or a whole day's, and every photo as when to stop counts them.
 * A friend's challenge counts toward the photos but not All in, as it never counts toward the
 * best either.
 */
export function loadLuckSources(): LuckSources {
  const days = Object.values(loadLuckDays())
    .filter((d) => luckDayDone(d))
    .map((d) => luckTotals(d.results).allTheWay);
  return { mostPaid: Math.max(loadBestLuckPaid(), ...days), stops: loadLuckStops() };
}

/**
 * What Second opinion keeps in this browser, for `StampSources.second`: the most pins a whole free
 * game, or a whole day's, moved with every one landing nearer than Atlas's, and every photo as
 * when to overrule counts them. A friend's challenge counts toward the photos but not Good call,
 * as it never counts toward the best either.
 */
export function loadSecondSources(): SecondSources {
  const days = Object.values(loadSecondDays())
    .filter((d) => secondDayDone(d))
    .map((d) => sharpMoves(d.results));
  return {
    mostSharp: Math.max(loadBestSecondSharp(), ...days),
    overrule: overruleTotal(loadOverrule()),
  };
}

/**
 * What Same country? keeps in this browser, for `StampSources.same`: the most right calls of a
 * whole free game (its best) or a whole day's game, judged again from the calls it keeps, and every
 * pair as where borders blur counts them. A friend's challenge counts toward the pairs but not
 * Border sense, as it never counts toward the best either.
 */
export function loadSameSources(): SameSources {
  const days = Object.values(loadSameDays())
    .filter((d) => sameDayDone(d))
    .map((d) => sameScore(sameDayResults(d.calls)));
  return {
    mostRight: Math.max(loadBestSame(), ...days),
    borders: bordersTotal(loadBorders()),
  };
}

/**
 * What Find the country keeps in this browser, for `StampSources.find`: the most countries found
 * in a whole free game (its best) or a whole day's game, judged again from the taps it keeps, and
 * every round as who you mistake for whom counts them. A friend's challenge counts toward the
 * rounds but not Pathfinder, as it never counts toward the best either.
 */
export function loadFindSources(): FindSources {
  const days = Object.values(loadFindDays())
    .filter((d) => findDayDone(d))
    .map((d) => findScore(findDayResults(d.taps)));
  return {
    mostFound: Math.max(loadBestFind(), ...days),
    rounds: findLogTotals(loadFindRounds()),
  };
}

/**
 * What Next door keeps in this browser, for `StampSources.nextDoor`: the most neighbours found in
 * a whole free game (its best) or a whole day's game, judged again from the places it keeps, and
 * every round as your sense of distance counts them. A friend's challenge counts toward the
 * rounds but not Good neighbour, as it never counts toward the best either.
 */
export function loadNextDoorSources(): NextDoorSources {
  const days = Object.values(loadNextDoorDays())
    .filter((d) => nextDoorDayDone(d))
    .map((d) => nextDoorScore(nextDoorDayResults(d.taps)));
  return {
    mostFound: Math.max(loadBestNextDoor(), ...days),
    rounds: nextDoorTotals(loadNextDoorRounds()),
  };
}

/**
 * What How far to the sea? keeps in this browser, for `StampSources.sea`: the most photos called
 * right in a whole free game (its best) or a whole day's game, judged again from the distances it
 * keeps, and every call as your sense of the sea counts them. A friend's challenge and a practice
 * game count toward the calls but not Shoreline, as neither counts toward the best either.
 */
export function loadSeaSources(): SeaSources {
  const days = Object.values(loadSeaDays())
    .filter((d) => seaDayDone(d))
    .map((d) => seaTotals(seaDayResults(d.calls)).right);
  return {
    mostRight: Math.max(loadBestSea(), ...days),
    calls: seaSenseTotals(loadSeaCalls()),
  };
}

/**
 * North or south?'s stamps. Line crosser counts the longest run kept, free or today's. Pole star
 * sets your right calls against Atlas's over the photos it pinned (it sits out a photo it never
 * pinned), once enough calls are counted; level is not ahead.
 */
function hemiStamps({ hemisphere }: StampSources): Stamp[] {
  const bestRun = Math.min(hemisphere?.bestRun ?? 0, HEMI_RUN_STAMP);
  const calls = hemisphere?.calls.calls ?? 0;
  const you = hemisphere?.calls.rightWhereAtlas ?? 0;
  const atlas = hemisphere?.calls.atlasRight ?? 0;
  const atlasPlayed = hemisphere?.calls.atlasPlayed ?? 0;
  const enough = calls >= HEMI_STAMP_CALLS;
  const ahead = enough && you > atlas;
  const n = (v: number) => v.toLocaleString("en-US");
  const counts = `on the ${n(atlasPlayed)} Atlas pinned, you put ${n(you)} right, Atlas ${n(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Over ${n(calls)} photos, ${counts}`;
  else if (enough) {
    note = `Over ${n(calls)} photos, ${counts}. Your map shows your sense of the hemispheres.`;
  } else if (atlasPlayed > 0) note = `So far, ${counts}`;
  return [
    {
      id: "hemi-line-crosser",
      group: "hemisphere",
      name: "Line crosser",
      how: `Call ${HEMI_RUN_STAMP} photos' side of the equator right in a row in one North or south? run`,
      icon: "🌐",
      earned: bestRun >= HEMI_RUN_STAMP,
      progress: {
        have: bestRun,
        need: HEMI_RUN_STAMP,
        unit: ["call in a row", "calls in a row"],
      },
      note: null,
    },
    {
      id: "hemi-pole-star",
      group: "hemisphere",
      name: "Pole star",
      how: `Call more photos' side right than Atlas over at least ${HEMI_STAMP_CALLS} North or south? photos, set against the ones it pinned`,
      icon: "⭐",
      earned: ahead,
      progress: enough
        ? null
        : { have: calls, need: HEMI_STAMP_CALLS, unit: ["photo called", "photos called"] },
      note,
    },
  ];
}

/**
 * East or west?'s stamps. Meridian walker counts the longest run kept. Chronometer sets your right
 * calls against Atlas's over the photos it pinned (it sits out a photo it never pinned), once
 * enough calls are counted; level is not ahead.
 */
function eastWestStamps({ eastWest }: StampSources): Stamp[] {
  const bestRun = Math.min(eastWest?.bestRun ?? 0, EAST_WEST_RUN_STAMP);
  const calls = eastWest?.calls.calls ?? 0;
  const you = eastWest?.calls.rightWhereAtlas ?? 0;
  const atlas = eastWest?.calls.atlasRight ?? 0;
  const atlasPlayed = eastWest?.calls.atlasPlayed ?? 0;
  const enough = calls >= EAST_WEST_STAMP_CALLS;
  const ahead = enough && you > atlas;
  const n = (v: number) => v.toLocaleString("en-US");
  const counts = `on the ${n(atlasPlayed)} Atlas pinned, you put ${n(you)} right, Atlas ${n(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Over ${n(calls)} photos, ${counts}`;
  else if (enough) {
    note = `Over ${n(calls)} photos, ${counts}. Your map shows your sense of the meridian.`;
  } else if (atlasPlayed > 0) note = `So far, ${counts}`;
  return [
    {
      id: "ew-meridian-walker",
      group: "eastWest",
      name: "Meridian walker",
      how: `Call ${EAST_WEST_RUN_STAMP} photos' side of Greenwich right in a row in one East or west? run`,
      icon: "🧭",
      earned: bestRun >= EAST_WEST_RUN_STAMP,
      progress: {
        have: bestRun,
        need: EAST_WEST_RUN_STAMP,
        unit: ["call in a row", "calls in a row"],
      },
      note: null,
    },
    {
      id: "ew-chronometer",
      group: "eastWest",
      name: "Chronometer",
      how: `Call more photos' side right than Atlas over at least ${EAST_WEST_STAMP_CALLS} East or west? photos, set against the ones it pinned`,
      icon: "⏱️",
      earned: ahead,
      progress: enough
        ? null
        : { have: calls, need: EAST_WEST_STAMP_CALLS, unit: ["photo called", "photos called"] },
      note,
    },
  ];
}

/**
 * What East or west? keeps in this browser, for `StampSources.eastWest`: the free runs' best, kept
 * after every right call, so a run left midway counts as far as it got, and every call as your
 * sense of the meridian counts them.
 */
export function loadEastWestSources(): EastWestSources {
  return { bestRun: loadBestEastWest(), calls: latSenseTotals(loadMeridianCalls()) };
}

/**
 * Four corners' stamps. Compass rose counts the longest run kept, free or today's. Astrolabe sets
 * your right calls against Atlas's over the photos it pinned (it sits out a photo it never
 * pinned), once enough calls are counted; level is not ahead.
 */
function fourCornersStamps({ fourCorners }: StampSources): Stamp[] {
  const bestRun = Math.min(fourCorners?.bestRun ?? 0, FOUR_CORNERS_RUN_STAMP);
  const bestSpread = Math.min(fourCorners?.bestSpread ?? 0, FOUR_CORNERS_SPREAD_STAMP);
  const calls = fourCorners?.calls.calls ?? 0;
  const you = fourCorners?.calls.rightWhereAtlas ?? 0;
  const atlas = fourCorners?.calls.atlasRight ?? 0;
  const atlasPlayed = fourCorners?.calls.atlasPlayed ?? 0;
  const enough = calls >= FOUR_CORNERS_STAMP_CALLS;
  const ahead = enough && you > atlas;
  const n = (v: number) => v.toLocaleString("en-US");
  const counts = `on the ${n(atlasPlayed)} Atlas pinned, you put ${n(you)} right, Atlas ${n(atlas)}`;
  let note: string | null = null;
  if (ahead) note = `Over ${n(calls)} photos, ${counts}`;
  else if (enough) {
    note = `Over ${n(calls)} photos, ${counts}. Your map shows your sense of the quarters.`;
  } else if (atlasPlayed > 0) note = `So far, ${counts}`;
  return [
    {
      id: "fc-compass-rose",
      group: "fourCorners",
      name: "Compass rose",
      how: `Call ${FOUR_CORNERS_RUN_STAMP} photos' quarter of the globe right in a row in one Four corners run`,
      icon: "✳️",
      earned: bestRun >= FOUR_CORNERS_RUN_STAMP,
      progress: {
        have: bestRun,
        need: FOUR_CORNERS_RUN_STAMP,
        unit: ["call in a row", "calls in a row"],
      },
      note: null,
    },
    {
      id: "fc-four-winds",
      group: "fourCorners",
      name: "Four winds",
      how: `Call every quarter of the globe right at least ${FOUR_CORNERS_SPREAD_STAMP} times in one Four corners run`,
      icon: "🌬️",
      earned: bestSpread >= FOUR_CORNERS_SPREAD_STAMP,
      progress: {
        have: bestSpread,
        need: FOUR_CORNERS_SPREAD_STAMP,
        unit: ["right call in every quarter", "right calls in every quarter"],
      },
      note: null,
    },
    {
      id: "fc-astrolabe",
      group: "fourCorners",
      name: "Astrolabe",
      how: `Call more photos' quarter right than Atlas over at least ${FOUR_CORNERS_STAMP_CALLS} Four corners photos, set against the ones it pinned`,
      icon: "🛰️",
      earned: ahead,
      progress: enough
        ? null
        : { have: calls, need: FOUR_CORNERS_STAMP_CALLS, unit: ["photo called", "photos called"] },
      note,
    },
  ];
}

/**
 * The compass games together. Boxing the compass asks for an edge over Atlas in North or south?,
 * East or west? and Four corners at once, each judged as its own Atlas stamp judges it: at least
 * that game's calls counted, and more right than Atlas on the photos it pinned (level is not
 * ahead). Progress counts the games you are ahead in; the note names the ones still to edge.
 * Seven bearings asks for all three of the day's finished `COMPASS_STAMP_DAYS` days running, on
 * any days kept; progress is the run as Today's compass card counts it.
 */
function compassStamps({ hemisphere, eastWest, fourCorners, tallies }: StampSources): Stamp[] {
  const games = [
    { name: "North or south?", calls: hemisphere?.calls, need: HEMI_STAMP_CALLS },
    { name: "East or west?", calls: eastWest?.calls, need: EAST_WEST_STAMP_CALLS },
    { name: "Four corners", calls: fourCorners?.calls, need: FOUR_CORNERS_STAMP_CALLS },
  ];
  const ahead = games.map(
    (g) => !!g.calls && g.calls.calls >= g.need && g.calls.rightWhereAtlas > g.calls.atlasRight,
  );
  const have = ahead.filter(Boolean).length;
  const behind = games.filter((_, i) => !ahead[i]).map((g) => g.name);
  const listed =
    behind.length > 1 ? `${behind.slice(0, -1).join(", ")} and ${behind.at(-1)}` : behind[0];
  const note =
    have === 0
      ? null
      : have === COMPASS_STAMP_GAMES
        ? "Ahead of Atlas in all three compass games"
        : `Ahead of Atlas in ${have} of the ${COMPASS_STAMP_GAMES}; still to edge it in ${listed}`;
  return [
    {
      id: "compass-boxing",
      group: "compass",
      name: "Boxing the compass",
      how: `Call more photos right than Atlas in North or south?, East or west? and Four corners at once, each over at least the photos its own Atlas stamp asks for`,
      icon: "⚓",
      earned: have === COMPASS_STAMP_GAMES,
      progress: {
        have,
        need: COMPASS_STAMP_GAMES,
        unit: ["game ahead of Atlas", "games ahead of Atlas"],
      },
      note,
    },
    {
      id: "compass-week",
      group: "compass",
      name: "Seven bearings",
      how: `Finish all three of the day's compass games ${COMPASS_STAMP_DAYS} days in a row`,
      icon: "🧲",
      earned: longestRun(tallies, compassFull) >= COMPASS_STAMP_DAYS,
      progress: {
        have: Math.min(compassRun(tallies).days, COMPASS_STAMP_DAYS),
        need: COMPASS_STAMP_DAYS,
        unit: ["day", "days"],
      },
      note: null,
    },
  ];
}

/**
 * What Four corners keeps in this browser, for `StampSources.fourCorners`: the free runs' best
 * (kept after every right call, so a run left midway counts as far as it got), or the longest of
 * today's runs kept, judged again from the places each keeps, the same for how evenly one run's
 * right calls covered the quarters, and every call as your sense of the quarters counts them.
 */
export function loadFourCornersSources(): FourCornersSources {
  const kept = Object.values(loadFcDays());
  const days = kept.map((d) => fcDayRun(d).streak);
  return {
    bestRun: Math.max(loadBestFourCorners(), ...days),
    bestSpread: Math.max(
      loadBestFourCorners(FC_SPREAD_KEY),
      ...kept.map((d) => cornerSpread(fcDayCounted(d))),
    ),
    calls: latSenseTotals(loadQuarterCalls()),
  };
}

/**
 * What North or south? keeps in this browser, for `StampSources.hemisphere`: the free runs' best
 * (kept after every right call, so a run left midway counts as far as it got), or the longest of
 * today's runs kept, judged again from the latitudes each keeps, and every call as your sense of
 * the hemispheres counts them.
 */
export function loadHemiSources(): HemiSources {
  const days = Object.values(loadHemiDays()).map((d) => hemiDayRun(d).streak);
  return {
    bestRun: Math.max(loadBestHemisphere(), ...days),
    calls: latSenseTotals(loadHemiCalls()),
  };
}

/**
 * What How far from the equator? keeps in this browser, for `StampSources.equator`: the most photos
 * called right in a whole free game (its best) or a whole day's game, judged again from the
 * latitudes it keeps, and every call as your sense of latitude counts them. A friend's challenge
 * counts toward the calls but not Sun reader, as it never counts toward the best either.
 */
export function loadEquatorSources(): EquatorSources {
  const days = Object.values(loadEquatorDays())
    .filter((d) => equatorDayDone(d))
    .map((d) => equatorTotals(equatorDayResults(d.calls)).right);
  return {
    mostRight: Math.max(loadBestEquator(), ...days),
    calls: latSenseTotals(loadLatCalls()),
  };
}

/**
 * What the clue games keep in this browser, for `StampSources.clues`: the free bests and the
 * days each daily keeps (only whole Which climate? and What's on the ground? days), and Your
 * map's clue reading. A practice game of your mix-ups keeps its best under its own key, so it
 * is never read here.
 */
export function loadClueSources(): ClueSources {
  const runs = Object.values(loadSideDays()).map((d) => d.streak);
  const games = Object.values(loadClimateDays())
    .filter((d) => d.results.length >= CLIMATE_PHOTOS)
    .map((d) => d.results.filter((r) => r.correct).length);
  const grounds = Object.values(loadGroundDays())
    .filter((d) => d.results.length >= GROUND_PHOTOS)
    .map((d) => d.results.filter((r) => r.correct).length);
  // The same figures as Your map's clue reading: Clue mix's calls count with each clue's game.
  const reading = clueReading(loadQuickRecord());
  return {
    bestRun: Math.max(loadBestLeftRight(), ...runs),
    bestClimate: Math.max(loadBestClimate(), ...games),
    bestGround: Math.max(loadBestGround(), ...grounds),
    road: reading.road.total,
    climate: reading.climate.total,
    ground: reading.ground.total,
  };
}

/** Stamp ids with the UTC day each was first seen earned. */
export type KeptStamps = Partial<Record<StampId, string>>;

/** Read kept stamps back; junk reads as none, and a bad entry drops only itself. */
export function parseKeptStamps(raw: string | null): KeptStamps {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  const out: KeptStamps = {};
  for (const [id, day] of Object.entries(data as Record<string, unknown>)) {
    if (isStampId(id) && isDayKey(day)) out[id] = day;
  }
  return out;
}

export interface Collected {
  stamps: Stamp[];
  kept: KeptStamps;
  /** Stamps earned since the stamps were last kept: new to this browser's collection. */
  fresh: StampId[];
}

/**
 * Join what the records show with what was kept: a stamp kept earlier stays earned even when
 * its proof has aged out, and a stamp earned now is kept from `today`. Pure.
 */
export function collectStamps(
  stamps: readonly Stamp[],
  kept: KeptStamps,
  today: string,
): Collected {
  const next: KeptStamps = { ...kept };
  const fresh: StampId[] = [];
  const out = stamps.map((s) => {
    if (kept[s.id]) return { ...s, earned: true };
    if (s.earned) {
      next[s.id] = today;
      fresh.push(s.id);
    }
    return s;
  });
  return { stamps: out, kept: next, fresh };
}

/**
 * The unearned stamps closest to done, by share of their progress, ties in the stamps' own order:
 * at most `limit`. Only stamps already started are listed, unless none is, when it is the first
 * one alone. Empty once every stamp with progress is earned.
 */
export function nextStamps(stamps: readonly Stamp[], limit: number): Stamp[] {
  const open = stamps.filter((s) => !s.earned && s.progress && s.progress.need > 0);
  const started = open.filter((s) => s.progress!.have > 0);
  if (started.length === 0) return open.slice(0, Math.min(1, limit));
  const share = (s: Stamp) => s.progress!.have / s.progress!.need;
  return started.sort((a, b) => share(b) - share(a)).slice(0, limit);
}

/** Minimal storage surface, so tests can pass a fake (including one that throws). */
export type StampStore = Pick<Storage, "getItem" | "setItem">;

function browserStore(): StampStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadKeptStamps(store: StampStore | null = browserStore()): KeptStamps {
  if (!store) return {};
  try {
    return parseKeptStamps(store.getItem(STAMPS_KEY));
  } catch {
    return {};
  }
}

/** Collect against the stored stamps and keep any new ones, best effort. */
export function keepStamps(
  stamps: readonly Stamp[],
  today: string,
  store: StampStore | null = browserStore(),
): Collected {
  const collected = collectStamps(stamps, loadKeptStamps(store), today);
  if (collected.fresh.length > 0) {
    try {
      store?.setItem(STAMPS_KEY, JSON.stringify(collected.kept));
    } catch {
      // Quota or privacy mode: the page still shows the stamps of this visit.
    }
  }
  return collected;
}

/** The countries a set of photos was taken in, by continent, sorted; for `StampSources`. */
export function countriesByContinent(
  photoCountries: Iterable<string | null | undefined>,
): Partial<Record<Continent, string[]>> {
  const sets = new Map<Continent, Set<string>>();
  for (const code of photoCountries) {
    const c = code ? CONTINENT_OF.get(code) : undefined;
    if (!c || !code) continue;
    const s = sets.get(c) ?? new Set<string>();
    s.add(code);
    sets.set(c, s);
  }
  const out: Partial<Record<Continent, string[]>> = {};
  for (const [c, s] of sets) out[c] = [...s].sort();
  return out;
}
