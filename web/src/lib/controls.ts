/**
 * Every control of each screen, as the help sheet lists it (`ControlsHelp`): what it does, the
 * keys that do it on a keyboard, and the click or gesture that does it with a mouse or a finger.
 *
 * The lists are the single source for the sheet and for the e2e check that presses every key
 * listed, so a key only appears here once it works (e2e/help.spec.ts).
 */

import { POINTS, POINT_KEYS } from "@/lib/game/whichWay";

/** One key as shown (`label`) and as a test presses it (`press`, a Playwright key name). */
export type Key = { label: string; press: string };

export type Control = {
  /** Stable id, so tests can check each control by name. */
  id: string;
  does: string;
  /** Alternatives: any one of these keys does it. Empty when only a click or tap can. */
  keys: readonly Key[];
  mouse: string;
  touch: string;
};

export type ControlGroup = {
  title: string;
  /** Where keyboard focus has to be for the group's keys, when it isn't anywhere. */
  focus?: string;
  controls: readonly Control[];
};

export type HelpScreen =
  | "round"
  | "further-north"
  | "odd-one-out"
  | "how-far"
  | "which-way"
  | "hot-cold"
  | "survival"
  | "streak"
  | "bullseye"
  | "think-like-atlas"
  | "spot-the-clue"
  | "trust-atlas"
  | "hedge"
  | "fooled-atlas"
  | "match-up"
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
  | "four-corners"
  | "name-country"
  | "line-up"
  | "close-up"
  | "left-right"
  | "which-climate"
  | "clue-mix"
  | "on-the-ground";

const k = (label: string, press = label): Key => ({ label, press });

const PLUS = k("+");
const MINUS = k("−", "-");
const ARROWS = [k("←", "ArrowLeft"), k("→", "ArrowRight"), k("↑", "ArrowUp"), k("↓", "ArrowDown")];

const HELP: Control = {
  id: "help",
  does: "Open this list of controls",
  keys: [k("?")],
  mouse: "The ? button",
  touch: "The ? button",
};

/** Keys that work wherever focus is, as long as it isn't in a text field (`isTypingTarget`). */
export const ROUND_KEYS = { hint: "h", guess: "g" } as const;

const PHOTO_CONTROLS: ControlGroup = {
  title: "The photo",
  focus: "Tab to the photo first",
  controls: [
    {
      id: "photo-zoom",
      does: "Zoom in and out",
      keys: [PLUS, MINUS],
      mouse: "Click the photo, or scroll",
      touch: "Tap the photo, or pinch",
    },
    {
      id: "photo-pan",
      does: "Look around a zoomed photo",
      keys: ARROWS,
      mouse: "Drag",
      touch: "Drag",
    },
    {
      id: "photo-reset",
      does: "Back to the whole photo",
      keys: [k("0"), k("Esc", "Escape")],
      mouse: "Click again",
      touch: "Tap again",
    },
  ],
};

const GLOBE_CONTROLS: ControlGroup = {
  title: "The globe",
  focus: "Tab to the globe first",
  controls: [
    {
      id: "globe-pin",
      does: "Drop your pin",
      keys: [k("Enter")],
      mouse: "Click the globe",
      touch: "Tap the globe",
    },
    {
      id: "globe-move",
      does: "Move your pin (hold Shift for bigger steps)",
      keys: ARROWS,
      mouse: "Click somewhere else",
      touch: "Tap somewhere else",
    },
    {
      id: "globe-zoom",
      does: "Zoom the globe",
      keys: [PLUS, MINUS],
      mouse: "Scroll, or the + and − buttons",
      touch: "Pinch, or the + and − buttons",
    },
    {
      id: "globe-spin",
      does: "Spin the globe",
      keys: [],
      mouse: "Drag",
      touch: "Drag with one finger",
    },
  ],
};

export const CONTROLS: Record<HelpScreen, readonly ControlGroup[]> = {
  round: [
    PHOTO_CONTROLS,
    GLOBE_CONTROLS,
    {
      title: "The round",
      controls: [
        {
          id: "round-hint",
          does: "Take a hint (the round is then worth less)",
          keys: [k("H", ROUND_KEYS.hint)],
          mouse: "The Hint button",
          touch: "The Hint button",
        },
        {
          id: "round-guess",
          does: "Guess where your pin is",
          keys: [k("G", ROUND_KEYS.guess)],
          mouse: "Guess here",
          touch: "Guess here",
        },
        {
          id: "round-next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "further-north": [
    {
      title: "Further North",
      controls: [
        {
          id: "pick",
          does: "Pick the photo taken further north",
          keys: [k("1"), k("2")],
          mouse: "Click a photo",
          touch: "Tap a photo",
        },
        {
          id: "next",
          does: "Next pair, from the answer",
          keys: [k("Enter")],
          mouse: "Next pair",
          touch: "Next pair",
        },
        HELP,
      ],
    },
  ],
  "odd-one-out": [
    {
      title: "Odd one out",
      controls: [
        {
          id: "pick",
          does: "Pick the photo from another continent",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click a photo",
          touch: "Tap a photo",
        },
        {
          id: "next",
          does: "Next four, from the answer",
          keys: [k("Enter")],
          mouse: "Next four",
          touch: "Next four",
        },
        HELP,
      ],
    },
  ],
  "how-far": [
    {
      title: "The slider",
      focus: "Tab to the slider first",
      controls: [
        {
          id: "distance",
          does: "Set how far apart the photos were taken",
          keys: [k("←", "ArrowLeft"), k("→", "ArrowRight")],
          mouse: "Drag the slider",
          touch: "Drag the slider",
        },
        {
          id: "lock",
          does: "Lock in your estimate",
          keys: [k("Enter")],
          mouse: "Lock it in",
          touch: "Lock it in",
        },
      ],
    },
    {
      title: "The answer",
      controls: [
        {
          id: "next",
          does: "Next pair, from the answer",
          keys: [k("Enter")],
          mouse: "Next pair",
          touch: "Next pair",
        },
        HELP,
      ],
    },
  ],
  "which-way": [
    {
      title: "Which way?",
      controls: [
        {
          id: "pick",
          does: "Pick the way from photo 1 to photo 2 (keys laid out like a number pad: 8 is north)",
          keys: POINTS.map((p) => k(POINT_KEYS[p])),
          mouse: "Click a compass point",
          touch: "Tap a compass point",
        },
        {
          id: "next",
          does: "Travel on, from the answer",
          keys: [k("Enter")],
          mouse: "Travel on",
          touch: "Travel on",
        },
        HELP,
      ],
    },
  ],
  survival: [
    PHOTO_CONTROLS,
    GLOBE_CONTROLS,
    {
      title: "The run",
      controls: [
        {
          id: "guess",
          does: "Guess here: a near pin heals, a miss costs health",
          keys: [k("G", ROUND_KEYS.guess)],
          mouse: "Guess here",
          touch: "Guess here",
        },
        {
          id: "next",
          does: "Next photo, or a new run once this one ends",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  streak: [
    PHOTO_CONTROLS,
    GLOBE_CONTROLS,
    {
      title: "The run",
      controls: [
        {
          id: "guess",
          does: "Name the country under your pin",
          keys: [k("G", ROUND_KEYS.guess)],
          mouse: "The button naming the country",
          touch: "The button naming the country",
        },
        {
          id: "next",
          does: "Next photo, or a new streak once this one ends",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "hot-cold": [
    PHOTO_CONTROLS,
    GLOBE_CONTROLS,
    {
      title: "The photo's pins",
      controls: [
        {
          id: "drop",
          does: "Drop this pin: a miss says how far off it was and which way to head",
          keys: [k("G", ROUND_KEYS.guess)],
          mouse: "Drop pin",
          touch: "Drop pin",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  bullseye: [
    PHOTO_CONTROLS,
    GLOBE_CONTROLS,
    {
      title: "Your bet",
      controls: [
        {
          id: "ring",
          does: "Pick your ring, tightest to widest",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "The ring buttons",
          touch: "The ring buttons",
        },
        {
          id: "bet",
          does: "Bet: the photo scores your ring's points if it was taken inside it",
          keys: [k("G", ROUND_KEYS.guess)],
          mouse: "Bet",
          touch: "Bet",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "push-your-luck": [
    PHOTO_CONTROLS,
    GLOBE_CONTROLS,
    {
      title: "Your run",
      controls: [
        {
          id: "pick",
          does: "Name the continent, then the country",
          keys: [k("1"), k("2"), k("3"), k("4"), k("5"), k("6")],
          mouse: "Click a name",
          touch: "Tap a name",
        },
        {
          id: "bank",
          does: "Bank the pot and stop here",
          keys: [k("B", "b")],
          mouse: "Bank",
          touch: "Bank",
        },
        {
          id: "guess",
          does: "Go on with your pin: within 1,000 km it adds its points to the pot",
          keys: [k("G", ROUND_KEYS.guess)],
          mouse: "Guess",
          touch: "Guess",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "second-opinion": [
    PHOTO_CONTROLS,
    GLOBE_CONTROLS,
    {
      title: "Your call",
      controls: [
        {
          id: "keep",
          does: "Keep Atlas's pin as your guess",
          keys: [k("K", "k")],
          mouse: "Keep Atlas's pin",
          touch: "Keep Atlas's pin",
        },
        {
          id: "guess",
          does: "Guess with your own pin instead",
          keys: [k("G", ROUND_KEYS.guess)],
          mouse: "Guess with your pin",
          touch: "Guess with your pin",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "same-country": [
    {
      title: "Same country?",
      controls: [
        {
          id: "same",
          does: "Call the two photos one country",
          keys: [k("S", "s")],
          mouse: "Same country",
          touch: "Same country",
        },
        {
          id: "different",
          does: "Call them two different countries",
          keys: [k("D", "d")],
          mouse: "Different countries",
          touch: "Different countries",
        },
        {
          id: "next",
          does: "Next pair, from the answer",
          keys: [k("Enter")],
          mouse: "Next pair",
          touch: "Next pair",
        },
        HELP,
      ],
    },
  ],
  "find-country": [
    {
      title: "Find the country",
      controls: [
        {
          id: "pick",
          does: "Pick the photo taken in the country named",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click a photo",
          touch: "Tap a photo",
        },
        {
          id: "next",
          does: "Next round, from the answer",
          keys: [k("Enter")],
          mouse: "Next round",
          touch: "Next round",
        },
        HELP,
      ],
    },
  ],
  "next-door": [
    {
      title: "Next door",
      controls: [
        {
          id: "pick",
          does: "Pick the photo taken nearest to this one",
          keys: [k("1"), k("2"), k("3")],
          mouse: "Click a photo",
          touch: "Tap a photo",
        },
        {
          id: "next",
          does: "Next round, from the answer",
          keys: [k("Enter")],
          mouse: "Next round",
          touch: "Next round",
        },
        HELP,
      ],
    },
  ],
  "to-the-sea": [
    {
      title: "How far to the sea?",
      controls: [
        {
          id: "pick",
          does: "Call how far the photo is from the sea, from the coast (1) to far inland (4)",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click a band",
          touch: "Tap a band",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  equator: [
    {
      title: "How far from the equator?",
      controls: [
        {
          id: "pick",
          does: "Call how far the photo is from the equator, from the tropics (1) to the high latitudes (4)",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click a band",
          touch: "Tap a band",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "east-or-west": [
    {
      title: "East or west?",
      controls: [
        {
          id: "pick",
          does: "Call the side of Greenwich the photo was taken on: west (1) or east (2)",
          keys: [k("1"), k("2")],
          mouse: "Click West or East",
          touch: "Tap West or East",
        },
        {
          id: "next",
          does: "Next photo, or a new run after a miss, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "four-corners": [
    {
      title: "Four corners",
      controls: [
        {
          id: "pick",
          does: "Call the photo's quarter of the globe: north-west (1), north-east (2), south-west (3) or south-east (4)",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click a quarter",
          touch: "Tap a quarter",
        },
        {
          id: "next",
          does: "Next photo, or a new run after a miss, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "north-or-south": [
    {
      title: "North or south?",
      controls: [
        {
          id: "pick",
          does: "Call the side of the equator the photo was taken on: north (1) or south (2)",
          keys: [k("1"), k("2")],
          mouse: "Click North or South",
          touch: "Tap North or South",
        },
        {
          id: "next",
          does: "Next photo, or a new run after a miss, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "think-like-atlas": [
    PHOTO_CONTROLS,
    GLOBE_CONTROLS,
    {
      title: "Your guess",
      controls: [
        {
          id: "guess",
          does: "Guess: your pin scores by how near it is to Atlas's",
          keys: [k("G", ROUND_KEYS.guess)],
          mouse: "Guess",
          touch: "Guess",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "spot-the-clue": [
    {
      title: "Your square",
      controls: [
        {
          id: "move",
          does: "Move your square around the photo",
          keys: ARROWS,
          mouse: "Click a square",
          touch: "Tap a square",
        },
        {
          id: "lock",
          does: "Lock in your square: it scores by how much it told Atlas",
          keys: [k("G", ROUND_KEYS.guess)],
          mouse: "Lock in",
          touch: "Lock in",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  hedge: [
    {
      title: "The bet",
      controls: [
        {
          id: "add",
          does: "Put a chip on the 1st, 2nd, 3rd or 4th country",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click + beside a country",
          touch: "Tap + beside a country",
        },
        {
          id: "take",
          does: "Take back the last chip you placed",
          keys: [k("Backspace")],
          mouse: "Click − beside a country",
          touch: "Tap − beside a country",
        },
        {
          id: "bet",
          does: "Bet, once all ten chips are on",
          keys: [k("G", "g")],
          mouse: "Bet",
          touch: "Bet",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "trust-atlas": [
    {
      title: "The call",
      controls: [
        {
          id: "call",
          does: "Call Atlas's answer: Y trusts it, N doubts it",
          keys: [k("Y", "y"), k("N", "n")],
          mouse: "Click Trust it or Doubt it",
          touch: "Tap Trust it or Doubt it",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "fooled-atlas": [
    {
      title: "Which fooled Atlas?",
      controls: [
        {
          id: "pick",
          does: "Pick the photo Atlas placed further from home",
          keys: [k("1"), k("2")],
          mouse: "Click a photo",
          touch: "Tap a photo",
        },
        {
          id: "next",
          does: "Next pair, from the answer",
          keys: [k("Enter")],
          mouse: "Next pair",
          touch: "Next pair",
        },
        HELP,
      ],
    },
  ],
  "match-up": [
    {
      title: "Match up",
      controls: [
        {
          id: "photo",
          does: "Choose the 1st to 5th photo to pair",
          keys: [k("1"), k("2"), k("3"), k("4"), k("5")],
          mouse: "Click a photo",
          touch: "Tap a photo",
        },
        {
          id: "place",
          does: "Pair the chosen photo with place A to E",
          keys: [k("A", "a"), k("B", "b"), k("C", "c"), k("D", "d"), k("E", "e")],
          mouse: "Click a place",
          touch: "Tap a place",
        },
        {
          id: "lock",
          does: "Lock the board in, once every photo has a place",
          keys: [k("G", "g")],
          mouse: "Lock in",
          touch: "Lock in",
        },
        {
          id: "next",
          does: "Next board, from the answer",
          keys: [k("Enter")],
          mouse: "Next board",
          touch: "Next board",
        },
        HELP,
      ],
    },
  ],
  "photo-by-photo": [
    PHOTO_CONTROLS,
    {
      title: "The country",
      controls: [
        {
          id: "more",
          does: "Show another of its photos, for one point less",
          keys: [k("N", "n")],
          mouse: "Another photo",
          touch: "Another photo",
        },
        {
          id: "pick",
          does: "Name the country",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click a name",
          touch: "Tap a name",
        },
        {
          id: "next",
          does: "Next country, from the answer",
          keys: [k("Enter")],
          mouse: "Next country",
          touch: "Next country",
        },
        HELP,
      ],
    },
  ],
  "name-country": [
    PHOTO_CONTROLS,
    {
      title: "The names",
      controls: [
        {
          id: "pick",
          does: "Name the country",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click a name",
          touch: "Tap a name",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "line-up": [
    {
      title: "The row",
      controls: [
        {
          id: "pick",
          does: "Pick a place up, then put it on another to swap the two",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click two photos, or drag one",
          touch: "Tap two photos, or drag one",
        },
        {
          id: "drop",
          does: "Put the picked place back down",
          keys: [k("Esc", "Escape")],
          mouse: "Click it again",
          touch: "Tap it again",
        },
        {
          id: "next",
          does: "Lock the row in, then go to the next",
          keys: [k("Enter")],
          mouse: "Lock it in, Next row",
          touch: "Lock it in, Next row",
        },
        HELP,
      ],
    },
  ],
  "close-up": [
    {
      title: "The names",
      controls: [
        {
          id: "pick",
          does: "Name the country",
          keys: [k("1"), k("2"), k("3"), k("4")],
          mouse: "Click a name",
          touch: "Tap a name",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "left-right": [
    {
      title: "The call",
      controls: [
        {
          id: "pick",
          does: "Call the side of the road they drive on",
          keys: [k("←", "ArrowLeft"), k("→", "ArrowRight")],
          mouse: "Click Left or Right, or drag the photo to a side",
          touch: "Tap Left or Right, or swipe the photo to a side",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "which-climate": [
    {
      title: "The climates",
      controls: [
        {
          id: "pick",
          does: "Name the climate: tropical, arid, temperate, continental or polar",
          keys: [k("1"), k("2"), k("3"), k("4"), k("5")],
          mouse: "Click a climate",
          touch: "Tap a climate",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "clue-mix": [
    {
      title: "The clues",
      controls: [
        {
          id: "pick-road",
          does: "Call the side of the road, when a photo asks it",
          keys: [k("←", "ArrowLeft"), k("→", "ArrowRight")],
          mouse: "Click Left or Right",
          touch: "Tap Left or Right",
        },
        {
          id: "pick",
          does: "Name the climate or the continent, by its number, when a photo asks it",
          keys: [k("1"), k("2"), k("3"), k("4"), k("5"), k("6"), k("7")],
          mouse: "Click a climate or a continent",
          touch: "Tap a climate or a continent",
        },
        {
          id: "pick-ground",
          does: "Name the ground: built-up, trees, grassland, water or bare ground, when a photo asks it",
          keys: [k("1"), k("2"), k("3"), k("4"), k("5")],
          mouse: "Click a land cover",
          touch: "Tap a land cover",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
  "on-the-ground": [
    {
      title: "The ground",
      controls: [
        {
          id: "pick",
          does: "Name the ground: built-up, trees, grassland, water or bare ground",
          keys: [k("1"), k("2"), k("3"), k("4"), k("5")],
          mouse: "Click a land cover",
          touch: "Tap a land cover",
        },
        {
          id: "next",
          does: "Next photo, from the answer",
          keys: [k("Enter")],
          mouse: "Next photo",
          touch: "Next photo",
        },
        HELP,
      ],
    },
  ],
};

/** The sheet's title for each screen. */
export const SCREEN_TITLES: Record<HelpScreen, string> = {
  round: "Controls for a round",
  "further-north": "Controls for Further North",
  "odd-one-out": "Controls for Odd one out",
  "how-far": "Controls for How far apart?",
  "which-way": "Controls for Which way?",
  "hot-cold": "Controls for Hot and cold",
  survival: "Controls for Survival",
  streak: "Controls for Country Streak",
  bullseye: "Controls for Bullseye",
  "think-like-atlas": "Controls for Think like Atlas",
  "spot-the-clue": "Controls for Spot the clue",
  "trust-atlas": "Controls for Trust Atlas?",
  hedge: "Controls for Hedge your bets",
  "fooled-atlas": "Controls for Which fooled Atlas?",
  "match-up": "Controls for Match up",
  "photo-by-photo": "Controls for Photo by photo",
  "push-your-luck": "Controls for Push your luck",
  "second-opinion": "Controls for Second opinion",
  "same-country": "Controls for Same country?",
  "find-country": "Controls for Find the country",
  "next-door": "Controls for Next door",
  "to-the-sea": "Controls for How far to the sea?",
  equator: "Controls for How far from the equator?",
  "north-or-south": "Controls for North or south?",
  "east-or-west": "Controls for East or west?",
  "four-corners": "Controls for Four corners",
  "name-country": "Controls for Name the country",
  "line-up": "Controls for Line them up",
  "close-up": "Controls for Close-up",
  "left-right": "Controls for Left or right?",
  "which-climate": "Controls for Which climate?",
  "clue-mix": "Controls for Clue mix",
  "on-the-ground": "Controls for What's on the ground?",
};

/**
 * True when a key press is going into something the player types or chooses in. A slider, a
 * radio button or a checkbox only takes arrow, paging and Space keys, so a shortcut like `?` or
 * Bullseye's G still works while one has focus.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== "function") return false;
  const el = target as HTMLElement;
  if (el.isContentEditable) return true;
  // Sliders, radio buttons and checkboxes take only arrows, paging and Space, never letters.
  return !!el.closest(
    "input:not([type='range']):not([type='radio']):not([type='checkbox']), textarea, select, [contenteditable='true']",
  );
}

/** True for a bare key press (no Ctrl, Alt or Cmd) that isn't typing into a field. */
export function isShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.repeat) return false;
  if (event.ctrlKey || event.altKey || event.metaKey) return false;
  return !isTypingTarget(event.target);
}
