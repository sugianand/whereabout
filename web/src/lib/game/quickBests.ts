/**
 * Your bests in one place: each quick mode's best, as kept in this browser by the mode itself,
 * gathered for the results screen's mode cards so a player sees what to beat before opening one.
 *
 * Nothing new is stored here. Each mode keeps its own best under its own key (blitz.ts,
 * streak.ts, survival.ts, furtherNorth.ts, oddOneOut.ts, howFar.ts, whichWay.ts, hotCold.ts, bullseye.ts, thinkAtlas.ts,
 * spotClue.ts, trustAtlas.ts, hedge.ts, fooledAtlas.ts, matchUp.ts, nameCountry.ts, lineUp.ts, closeUp.ts, leftRight.ts,
 * whichClimate.ts, clueMix.ts, onTheGround.ts, photoByPhoto.ts, pushLuck.ts, secondOpinion.ts,
 * sameCountry.ts, findCountry.ts); this only reads them back through the
 * same loaders, so a value a mode would refuse (a negative streak, junk JSON) is refused here too.
 */

import { CONTINENTS, type Continent } from "@/lib/continents";
import { formatPoints } from "@/lib/geo";

import { loadBlitzBest } from "./blitz";
import { loadBestBullseye } from "./bullseye";
import { loadBestThink } from "./thinkAtlas";
import { loadBestNorth } from "./furtherNorth";
import { loadBestHot } from "./hotCold";
import { loadBestHowFar } from "./howFar";
import { loadBestLeftRight } from "./leftRight";
import { ROW, ROWS, loadBestLine } from "./lineUp";
import { CLOSE_MAX, loadBestClose } from "./closeUp";
import { loadBestClueMix } from "./clueMix";
import { loadBestName } from "./nameCountry";
import { loadBestOdd } from "./oddOneOut";
import { GROUND_PHOTOS, loadBestGround } from "./onTheGround";
import { EQUATOR_PHOTOS, loadBestEquator } from "./equator";
import { loadBestHemisphere } from "./hemisphere";
import { loadBestEastWest } from "./eastWest";
import { loadBestFourCorners } from "./fourCorners";
import { loadBestFooled } from "./fooledAtlas";
import { loadBestHedge } from "./hedge";
import { MATCH_MAX, loadBestMatch } from "./matchUp";
import { PBP_MAX, loadBestPbp } from "./photoByPhoto";
import { FIND_ROUNDS, loadBestFind } from "./findCountry";
import { NEXT_DOOR_ROUNDS, loadBestNextDoor } from "./nextDoor";
import { SEA_PHOTOS, loadBestSea } from "./toTheSea";
import { LUCK_MAX, loadBestLuck } from "./pushLuck";
import { regionSlug } from "./regions";
import { SAME_PAIRS, loadBestSame } from "./sameCountry";
import { SECOND_MAX, loadBestSecond } from "./secondOpinion";
import { loadBestSpot } from "./spotClue";
import { loadBestStreak } from "./streak";
import { loadBestSurvival, type SurvivalBest } from "./survival";
import { TRUST_PHOTOS, loadBestTrust } from "./trustAtlas";
import { CLIMATE_PHOTOS, loadBestClimate } from "./whichClimate";
import { loadBestWay } from "./whichWay";

/** The quick modes the results screen links to, in the order its cards show them. */
export const QUICK_MODES = [
  "blitz",
  "streak",
  "survival",
  "further-north",
  "odd-one-out",
  "how-far",
  "which-way",
  "hot-cold",
  "bullseye",
  "think-like-atlas",
  "spot-the-clue",
  "trust-atlas",
  "hedge",
  "fooled-atlas",
  "match-up",
  "photo-by-photo",
  "push-your-luck",
  "second-opinion",
  "same-country",
  "find-country",
  "next-door",
  "to-the-sea",
  "equator",
  "north-or-south",
  "east-or-west",
  "four-corners",
  "name-country",
  "line-up",
  "close-up",
  "left-right",
  "which-climate",
  "clue-mix",
  "on-the-ground",
] as const;

export type QuickMode = (typeof QUICK_MODES)[number];

/** A Country Streak best: how many in a row, and the continent it was dealt from (null: any). */
export interface StreakBest {
  streak: number;
  region: Continent | null;
}

/** Every quick mode's best in this browser; null where the mode has no best yet. */
export interface QuickBests {
  /** The best Blitz game's points. */
  blitz: number | null;
  /** The longest Country Streak, from any continent's runs or the all-world one. */
  streak: StreakBest | null;
  survival: SurvivalBest | null;
  /** The longest run of right picks. */
  "further-north": number | null;
  /** The longest run of right taps. */
  "odd-one-out": number | null;
  /** The best whole game's points. */
  "how-far": number | null;
  /** The longest run of right compass picks. */
  "which-way": number | null;
  /** The best whole game's points. */
  "hot-cold": number | null;
  bullseye: number | null;
  /** The most points in a whole Think like Atlas game. */
  "think-like-atlas": number | null;
  /** The best whole game's points. */
  "spot-the-clue": number | null;
  /** The most correct calls in a whole game. */
  "trust-atlas": number | null;
  /** The most points in a whole game. */
  hedge: number | null;
  /** The longest run of pairs called. */
  "fooled-atlas": number | null;
  /** The most pairs right in a whole game. */
  "match-up": number | null;
  /** The most points in a whole Photo by photo game. */
  "photo-by-photo": number | null;
  /** The most points in a whole Push your luck game. */
  "push-your-luck": number | null;
  /** The most points in a whole Second opinion game. */
  "second-opinion": number | null;
  /** The most right calls in a whole Same country? game. */
  "same-country": number | null;
  /** The most photos found in a whole Find the country game. */
  "find-country": number | null;
  /** The most right taps in a whole Next door game. */
  "next-door": number | null;
  /** The most bands called right in a whole How far to the sea? game. */
  "to-the-sea": number | null;
  /** The most bands of latitude called right in a whole How far from the equator? game. */
  equator: number | null;
  /** The longest run of hemispheres called right. */
  "north-or-south": number | null;
  /** The longest run of sides of Greenwich called right. */
  "east-or-west": number | null;
  /** The longest run of quarters of the globe called right. */
  "four-corners": number | null;
  /** The longest run of countries named. */
  "name-country": number | null;
  /** The most photos put in place in a whole game. */
  "line-up": number | null;
  /** The most points in a whole game. */
  "close-up": number | null;
  /** The longest run of right calls. */
  "left-right": number | null;
  /** The most photos named right in a whole game. */
  "which-climate": number | null;
  /** The longest run of clues read right. */
  "clue-mix": number | null;
  /** The most photos whose ground was named right in a whole game. */
  "on-the-ground": number | null;
}

export const NO_BESTS: QuickBests = {
  blitz: null,
  streak: null,
  survival: null,
  "further-north": null,
  "odd-one-out": null,
  "how-far": null,
  "which-way": null,
  "hot-cold": null,
  bullseye: null,
  "think-like-atlas": null,
  "spot-the-clue": null,
  "trust-atlas": null,
  hedge: null,
  "fooled-atlas": null,
  "match-up": null,
  "photo-by-photo": null,
  "push-your-luck": null,
  "second-opinion": null,
  "same-country": null,
  "find-country": null,
  "next-door": null,
  "to-the-sea": null,
  equator: null,
  "north-or-south": null,
  "east-or-west": null,
  "four-corners": null,
  "name-country": null,
  "line-up": null,
  "close-up": null,
  "left-right": null,
  "which-climate": null,
  "clue-mix": null,
  "on-the-ground": null,
};

/**
 * The longest Country Streak kept: the all-world best, unless a continent's runs went longer,
 * so a player who only plays Europe still sees their best. A tie goes to the all-world run,
 * then to the continent listed first.
 */
export function bestStreak(
  load: (region: string | null) => number = loadBestStreak,
): StreakBest | null {
  let best: StreakBest | null = null;
  const consider = (streak: number, region: Continent | null) => {
    if (streak > 0 && (!best || streak > best.streak)) best = { streak, region };
  };
  consider(load(null), null);
  for (const continent of CONTINENTS) consider(load(regionSlug(continent)), continent);
  return best;
}

/** Read every quick mode's best from this browser. Safe on the server: nothing is kept there. */
export function loadQuickBests(): QuickBests {
  const positive = (n: number) => (n > 0 ? n : null);
  return {
    blitz: loadBlitzBest(),
    streak: bestStreak(),
    survival: loadBestSurvival(),
    "further-north": positive(loadBestNorth()),
    "odd-one-out": positive(loadBestOdd()),
    "how-far": positive(loadBestHowFar()),
    "which-way": positive(loadBestWay()),
    "hot-cold": positive(loadBestHot()),
    bullseye: positive(loadBestBullseye()),
    "think-like-atlas": positive(loadBestThink()),
    "spot-the-clue": positive(loadBestSpot()),
    "trust-atlas": positive(loadBestTrust()),
    hedge: positive(loadBestHedge()),
    "fooled-atlas": positive(loadBestFooled()),
    "match-up": positive(loadBestMatch()),
    "photo-by-photo": positive(loadBestPbp()),
    "push-your-luck": positive(loadBestLuck()),
    "second-opinion": positive(loadBestSecond()),
    "same-country": positive(loadBestSame()),
    "find-country": positive(loadBestFind()),
    "next-door": positive(loadBestNextDoor()),
    "to-the-sea": positive(loadBestSea()),
    equator: positive(loadBestEquator()),
    "north-or-south": positive(loadBestHemisphere()),
    "east-or-west": positive(loadBestEastWest()),
    "four-corners": positive(loadBestFourCorners()),
    "name-country": positive(loadBestName()),
    "line-up": positive(loadBestLine()),
    "close-up": positive(loadBestClose()),
    "left-right": positive(loadBestLeftRight()),
    "which-climate": positive(loadBestClimate()),
    "clue-mix": positive(loadBestClueMix()),
    "on-the-ground": positive(loadBestGround()),
  };
}

function inARow(n: number): string {
  return `${n} in a row`;
}

/**
 * The best as the card reads it, "Best: 7 in a row in Europe", or null when the mode has none
 * yet. Survival's photos are the ones survived, as its own end card counts them.
 */
export function bestLine(mode: QuickMode, bests: QuickBests): string | null {
  switch (mode) {
    case "blitz":
      return bests.blitz === null ? null : `Best: ${formatPoints(bests.blitz)} points`;
    case "streak": {
      const s = bests.streak;
      if (!s) return null;
      return `Best: ${inARow(s.streak)}${s.region ? ` in ${s.region}` : ""}`;
    }
    case "survival": {
      const s = bests.survival;
      if (!s) return null;
      return `Best: ${s.survived} ${s.survived === 1 ? "photo" : "photos"}, ${formatPoints(s.total)} points`;
    }
    case "line-up": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${ROW * ROWS} in place`;
    }
    case "close-up": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${CLOSE_MAX} points`;
    }
    case "which-climate": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${CLIMATE_PHOTOS} right`;
    }
    case "on-the-ground": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${GROUND_PHOTOS} right`;
    }
    case "match-up": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${MATCH_MAX} pairs`;
    }
    case "photo-by-photo": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${PBP_MAX} points`;
    }
    case "push-your-luck": {
      const n = bests[mode];
      return n === null ? null : `Best: ${formatPoints(n)} of ${formatPoints(LUCK_MAX)} points`;
    }
    case "second-opinion": {
      const n = bests[mode];
      return n === null ? null : `Best: ${formatPoints(n)} of ${formatPoints(SECOND_MAX)} points`;
    }
    case "same-country": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${SAME_PAIRS} called right`;
    }
    case "find-country": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${FIND_ROUNDS} found`;
    }
    case "next-door": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${NEXT_DOOR_ROUNDS} right`;
    }
    case "to-the-sea": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${SEA_PHOTOS} right`;
    }
    case "equator": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${EQUATOR_PHOTOS} right`;
    }
    case "trust-atlas": {
      const n = bests[mode];
      return n === null ? null : `Best: ${n} of ${TRUST_PHOTOS} called right`;
    }
    case "further-north":
    case "north-or-south":
    case "east-or-west":
    case "four-corners":
    case "fooled-atlas":
    case "odd-one-out":
    case "which-way":
    case "name-country":
    case "left-right":
    case "clue-mix": {
      const n = bests[mode];
      return n === null ? null : `Best: ${inARow(n)}`;
    }
    case "how-far":
    case "hot-cold":
    case "bullseye":
    case "think-like-atlas":
    case "hedge":
    case "spot-the-clue": {
      const n = bests[mode];
      return n === null ? null : `Best: ${formatPoints(n)} points`;
    }
  }
}
