import { afterEach, describe, expect, it } from "vitest";

import { BLITZ_BEST_KEY } from "./blitz";
import { BEST_BULLSEYE_KEY } from "./bullseye";
import { BEST_THINK_KEY } from "./thinkAtlas";
import { BEST_PBP_KEY } from "./photoByPhoto";
import { BEST_LUCK_KEY } from "./pushLuck";
import { BEST_SECOND_KEY } from "./secondOpinion";
import { BEST_SAME_KEY } from "./sameCountry";
import { BEST_FIND_KEY } from "./findCountry";
import { BEST_NEXT_DOOR_KEY } from "./nextDoor";
import { BEST_SEA_KEY } from "./toTheSea";
import { BEST_EQUATOR_KEY } from "./equator";
import { BEST_HEMISPHERE_KEY } from "./hemisphere";
import { BEST_EAST_WEST_KEY } from "./eastWest";
import { BEST_FOUR_CORNERS_KEY } from "./fourCorners";
import { BEST_NORTH_KEY } from "./furtherNorth";
import { BEST_HOW_FAR_KEY } from "./howFar";
import { BEST_LEFT_RIGHT_KEY } from "./leftRight";
import { BEST_ODD_KEY } from "./oddOneOut";
import { BEST_HOT_KEY } from "./hotCold";
import { BEST_CLOSE_KEY } from "./closeUp";
import { BEST_CLUE_MIX_KEY } from "./clueMix";
import { BEST_LINE_KEY } from "./lineUp";
import { BEST_NAME_KEY } from "./nameCountry";
import { NO_BESTS, QUICK_MODES, bestLine, bestStreak, loadQuickBests } from "./quickBests";
import { BEST_STREAK_KEY, bestStreakKey } from "./streak";
import { BEST_SURVIVAL_KEY } from "./survival";
import { BEST_CLIMATE_KEY } from "./whichClimate";
import { BEST_GROUND_KEY } from "./onTheGround";
import { BEST_SPOT_KEY } from "./spotClue";
import { BEST_HEDGE_KEY } from "./hedge";
import { BEST_TRUST_KEY } from "./trustAtlas";
import { BEST_FOOLED_KEY } from "./fooledAtlas";
import { BEST_MATCH_KEY } from "./matchUp";
import { BEST_WAY_KEY } from "./whichWay";

afterEach(() => localStorage.clear());

describe("loadQuickBests", () => {
  it("reads nothing from an empty browser", () => {
    expect(loadQuickBests()).toEqual(NO_BESTS);
    for (const mode of QUICK_MODES) expect(bestLine(mode, NO_BESTS)).toBeNull();
  });

  it("reads each mode's best from the key that mode keeps it under", () => {
    localStorage.setItem(BLITZ_BEST_KEY, "18250");
    localStorage.setItem(BEST_STREAK_KEY, "6");
    localStorage.setItem(BEST_SURVIVAL_KEY, JSON.stringify({ survived: 4, total: 15200 }));
    localStorage.setItem(BEST_NORTH_KEY, "9");
    localStorage.setItem(BEST_ODD_KEY, "3");
    localStorage.setItem(BEST_HOW_FAR_KEY, "3120");
    localStorage.setItem(BEST_WAY_KEY, "4");
    localStorage.setItem(BEST_HOT_KEY, "21500");
    localStorage.setItem(BEST_BULLSEYE_KEY, "2750");
    localStorage.setItem(BEST_THINK_KEY, "18450");
    localStorage.setItem(BEST_SPOT_KEY, "3420");
    localStorage.setItem(BEST_TRUST_KEY, "8");
    localStorage.setItem(BEST_HEDGE_KEY, "3640");
    localStorage.setItem(BEST_FOOLED_KEY, "6");
    localStorage.setItem(BEST_MATCH_KEY, "12");
    localStorage.setItem(BEST_PBP_KEY, "13");
    localStorage.setItem(BEST_LUCK_KEY, "21500");
    localStorage.setItem(BEST_SECOND_KEY, "17300");
    localStorage.setItem(BEST_SAME_KEY, "6");
    localStorage.setItem(BEST_FIND_KEY, "5");
    localStorage.setItem(BEST_NEXT_DOOR_KEY, "6");
    localStorage.setItem(BEST_SEA_KEY, "4");
    localStorage.setItem(BEST_EQUATOR_KEY, "5");
    localStorage.setItem(BEST_HEMISPHERE_KEY, "12");
    localStorage.setItem(BEST_EAST_WEST_KEY, "9");
    localStorage.setItem(BEST_FOUR_CORNERS_KEY, "6");
    localStorage.setItem(BEST_NAME_KEY, "7");
    localStorage.setItem(BEST_LINE_KEY, "14");
    localStorage.setItem(BEST_CLOSE_KEY, "11");
    localStorage.setItem(BEST_LEFT_RIGHT_KEY, "12");
    localStorage.setItem(BEST_CLIMATE_KEY, "4");
    localStorage.setItem(BEST_CLUE_MIX_KEY, "9");
    localStorage.setItem(BEST_GROUND_KEY, "2");
    expect(loadQuickBests()).toEqual({
      blitz: 18250,
      streak: { streak: 6, region: null },
      survival: { survived: 4, total: 15200 },
      "further-north": 9,
      "odd-one-out": 3,
      "how-far": 3120,
      "which-way": 4,
      "hot-cold": 21500,
      bullseye: 2750,
      "think-like-atlas": 18450,
      "spot-the-clue": 3420,
      "trust-atlas": 8,
      hedge: 3640,
      "fooled-atlas": 6,
      "match-up": 12,
      "photo-by-photo": 13,
      "push-your-luck": 21500,
      "second-opinion": 17300,
      "same-country": 6,
      "find-country": 5,
      "next-door": 6,
      "to-the-sea": 4,
      equator: 5,
      "north-or-south": 12,
      "east-or-west": 9,
      "four-corners": 6,
      "name-country": 7,
      "line-up": 14,
      "close-up": 11,
      "left-right": 12,
      "which-climate": 4,
      "clue-mix": 9,
      "on-the-ground": 2,
    });
  });

  it("refuses what the modes refuse: junk and zero streaks read as no best", () => {
    localStorage.setItem(BEST_NORTH_KEY, "0");
    localStorage.setItem(BEST_ODD_KEY, "not a number");
    localStorage.setItem(BEST_SURVIVAL_KEY, "{");
    localStorage.setItem(BEST_HOW_FAR_KEY, "9000");
    localStorage.setItem(BEST_WAY_KEY, "-1");
    localStorage.setItem(BEST_CLIMATE_KEY, "6");
    localStorage.setItem(BEST_GROUND_KEY, "0");
    localStorage.setItem(BEST_BULLSEYE_KEY, "1.5");
    localStorage.setItem(BEST_THINK_KEY, "25001");
    localStorage.setItem(BEST_PBP_KEY, "21");
    localStorage.setItem(BEST_LUCK_KEY, "40001");
    localStorage.setItem(BEST_SECOND_KEY, "25001");
    localStorage.setItem(BEST_SAME_KEY, "9");
    localStorage.setItem(BEST_FIND_KEY, "9");
    localStorage.setItem(BEST_NEXT_DOOR_KEY, "9");
    localStorage.setItem(BEST_SEA_KEY, "7");
    localStorage.setItem(BEST_EQUATOR_KEY, "7");
    localStorage.setItem(BEST_SPOT_KEY, "9000");
    localStorage.setItem(BEST_TRUST_KEY, "11");
    const bests = loadQuickBests();
    expect(bests["which-climate"]).toBeNull();
    expect(bests["on-the-ground"]).toBeNull();
    expect(bests["how-far"]).toBeNull();
    expect(bests["which-way"]).toBeNull();
    expect(bests["further-north"]).toBeNull();
    expect(bests["odd-one-out"]).toBeNull();
    expect(bests.survival).toBeNull();
    expect(bests.bullseye).toBeNull();
    expect(bests["think-like-atlas"]).toBeNull();
    // Five countries score 20 at most.
    expect(bests["photo-by-photo"]).toBeNull();
    // Five photos pay 40,000 at most.
    expect(bests["push-your-luck"]).toBeNull();
    // Five photos score 25,000 at most.
    expect(bests["second-opinion"]).toBeNull();
    // Only eight pairs can be called.
    expect(bests["same-country"]).toBeNull();
    // Only eight rounds can be played.
    expect(bests["find-country"]).toBeNull();
    expect(bests["next-door"]).toBeNull();
    // Only six photos can be called.
    expect(bests["to-the-sea"]).toBeNull();
    expect(bests.equator).toBeNull();
    // More than five photos can score.
    expect(bests["spot-the-clue"]).toBeNull();
    // Only ten photos can be called.
    expect(bests["trust-atlas"]).toBeNull();
  });
});

describe("bestStreak", () => {
  it("shows a continent's run when it beats the all-world one", () => {
    localStorage.setItem(BEST_STREAK_KEY, "3");
    localStorage.setItem(bestStreakKey("europe"), "7");
    localStorage.setItem(bestStreakKey("asia"), "5");
    expect(bestStreak()).toEqual({ streak: 7, region: "Europe" });
  });

  it("keeps the all-world run on a tie", () => {
    localStorage.setItem(BEST_STREAK_KEY, "4");
    localStorage.setItem(bestStreakKey("oceania"), "4");
    expect(bestStreak()).toEqual({ streak: 4, region: null });
  });

  it("is null before any streak", () => {
    expect(bestStreak(() => 0)).toBeNull();
  });
});

describe("bestLine", () => {
  const bests = {
    blitz: 18250,
    streak: { streak: 7, region: "South America" as const },
    survival: { survived: 1, total: 4800 },
    "further-north": 9,
    "odd-one-out": 1,
    "how-far": 3120,
    "which-way": 2,
    "hot-cold": 21500,
    bullseye: 2750,
    "think-like-atlas": 18450,
    "spot-the-clue": 3420,
    "trust-atlas": 8,
    hedge: 3640,
    "fooled-atlas": 6,
    "match-up": 12,
    "photo-by-photo": 13,
    "push-your-luck": 21500,
    "second-opinion": 17300,
    "same-country": 6,
    "find-country": 5,
    "next-door": 6,
    "to-the-sea": 4,
    equator: 5,
    "north-or-south": 12,
    "east-or-west": 9,
    "four-corners": 6,
    "name-country": 7,
    "line-up": 14,
    "close-up": 11,
    "left-right": 12,
    "which-climate": 3,
    "clue-mix": 11,
    "on-the-ground": 5,
  };

  it("reads each best the way its card shows it", () => {
    expect(bestLine("blitz", bests)).toBe("Best: 18,250 points");
    expect(bestLine("streak", bests)).toBe("Best: 7 in a row in South America");
    expect(bestLine("survival", bests)).toBe("Best: 1 photo, 4,800 points");
    expect(bestLine("further-north", bests)).toBe("Best: 9 in a row");
    expect(bestLine("odd-one-out", bests)).toBe("Best: 1 in a row");
    expect(bestLine("how-far", bests)).toBe("Best: 3,120 points");
    expect(bestLine("which-way", bests)).toBe("Best: 2 in a row");
    expect(bestLine("hot-cold", bests)).toBe("Best: 21,500 points");
    expect(bestLine("bullseye", bests)).toBe("Best: 2,750 points");
    expect(bestLine("think-like-atlas", bests)).toBe("Best: 18,450 points");
    expect(bestLine("spot-the-clue", bests)).toBe("Best: 3,420 points");
    expect(bestLine("trust-atlas", bests)).toBe("Best: 8 of 10 called right");
    expect(bestLine("hedge", bests)).toBe("Best: 3,640 points");
    expect(bestLine("fooled-atlas", bests)).toBe("Best: 6 in a row");
    expect(bestLine("match-up", bests)).toBe("Best: 12 of 15 pairs");
    expect(bestLine("photo-by-photo", bests)).toBe("Best: 13 of 20 points");
    expect(bestLine("push-your-luck", bests)).toBe("Best: 21,500 of 40,000 points");
    expect(bestLine("second-opinion", bests)).toBe("Best: 17,300 of 25,000 points");
    expect(bestLine("same-country", bests)).toBe("Best: 6 of 8 called right");
    expect(bestLine("find-country", bests)).toBe("Best: 5 of 8 found");
    expect(bestLine("next-door", bests)).toBe("Best: 6 of 8 right");
    expect(bestLine("to-the-sea", bests)).toBe("Best: 4 of 6 right");
    expect(bestLine("equator", bests)).toBe("Best: 5 of 6 right");
    expect(bestLine("north-or-south", bests)).toBe("Best: 12 in a row");
    expect(bestLine("east-or-west", bests)).toBe("Best: 9 in a row");
    expect(bestLine("four-corners", bests)).toBe("Best: 6 in a row");
    expect(bestLine("name-country", bests)).toBe("Best: 7 in a row");
    expect(bestLine("line-up", bests)).toBe("Best: 14 of 20 in place");
    expect(bestLine("close-up", bests)).toBe("Best: 11 of 15 points");
    expect(bestLine("left-right", bests)).toBe("Best: 12 in a row");
    expect(bestLine("which-climate", bests)).toBe("Best: 3 of 5 right");
    expect(bestLine("clue-mix", bests)).toBe("Best: 11 in a row");
    expect(bestLine("on-the-ground", bests)).toBe("Best: 5 of 5 right");
  });

  it("names no continent for an all-world streak, and counts photos in the plural", () => {
    expect(bestLine("streak", { ...bests, streak: { streak: 2, region: null } })).toBe(
      "Best: 2 in a row",
    );
    expect(bestLine("survival", { ...bests, survival: { survived: 3, total: 9000 } })).toBe(
      "Best: 3 photos, 9,000 points",
    );
  });

  it("shows a Blitz of no points as a best: the game was played", () => {
    expect(bestLine("blitz", { ...NO_BESTS, blitz: 0 })).toBe("Best: 0 points");
  });
});
