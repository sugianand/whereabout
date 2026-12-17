import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { BEST_TIGHT_KEY, settleBet } from "@/lib/game/bullseye";
import { recordBullseyeRound } from "@/lib/game/bullseyeCalibration";
import { BEST_HOTTEST_KEY } from "@/lib/game/spotClue";
import { recordSpotRead } from "@/lib/game/spotRead";
import { BEST_TRUST_KEY, type TrustResult } from "@/lib/game/trustAtlas";
import { recordTrustRead } from "@/lib/game/trustRead";
import { BEST_FOOLED_KEY, judgeFooled } from "@/lib/game/fooledAtlas";
import { rememberFooledDay } from "@/lib/game/fooledDaily";
import { recordFooledRead } from "@/lib/game/fooledRead";
import { BEST_HEDGE_KEY, hedgeScore, type HedgeResult } from "@/lib/game/hedge";
import { rememberHedgeDay } from "@/lib/game/hedgeDaily";
import { recordHedgeOdds } from "@/lib/game/hedgeOdds";
import { BEST_MATCH_KEY, type LockedBoard } from "@/lib/game/matchUp";
import { rememberMatchDay } from "@/lib/game/matchDaily";
import { MATCH_BOARDS_KEY } from "@/lib/game/matchMixUps";
import { BEST_THINK_KEY } from "@/lib/game/thinkAtlas";
import { BEST_PBP_KEY } from "@/lib/game/photoByPhoto";
import { BEST_LUCK_PAID_KEY } from "@/lib/game/pushLuck";
import { EMPTY_SIDE, LUCK_STOPS_KEY } from "@/lib/game/luckStops";
import { BEST_SECOND_SHARP_KEY, secondRound } from "@/lib/game/secondOpinion";
import { recordSecondOverrule } from "@/lib/game/secondOverrule";
import { BEST_SAME_KEY, judgeSame } from "@/lib/game/sameCountry";
import { recordSameBorders } from "@/lib/game/sameBorders";
import { BEST_FIND_KEY, judgeFindWeights } from "@/lib/game/findCountry";
import { keepFindRound } from "@/lib/game/findMixUps";
import { BEST_NEXT_DOOR_KEY } from "@/lib/game/nextDoor";
import { keepNextDoorRound } from "@/lib/game/nextDoorSense";
import { BEST_SEA_KEY, judgeSea } from "@/lib/game/toTheSea";
import { keepSeaCall } from "@/lib/game/seaSense";
import { BEST_EQUATOR_KEY, judgeEquator } from "@/lib/game/equator";
import { BEST_FOUR_CORNERS_KEY } from "@/lib/game/fourCorners";
import { BEST_EAST_WEST_KEY } from "@/lib/game/eastWest";
import { BEST_HEMISPHERE_KEY } from "@/lib/game/hemisphere";
import { keepLatCall } from "@/lib/game/latSense";
import { PBP_CALLS_KEY } from "@/lib/game/pbpCalls";
import { THINK_READ_KEY } from "@/lib/game/thinkRead";
import { rememberClimateDay } from "@/lib/game/climateDaily";
import { rememberGroundDay } from "@/lib/game/groundDaily";
import { BEST_LEFT_RIGHT_KEY } from "@/lib/game/leftRight";
import { rememberNameDay } from "@/lib/game/nameDaily";
import { QUICK_RECORD_KEY } from "@/lib/game/quickRecord";
import { rememberNorthDay } from "@/lib/game/northDaily";
import { rememberOddDay } from "@/lib/game/oddDaily";
import { PLAYED_KEY } from "@/lib/playedMap";
import { RECORD_KEY } from "@/lib/playerRecord";
import {
  EAST_WEST_RUN_STAMP,
  FOUR_CORNERS_RUN_STAMP,
  HEMI_RUN_STAMP,
  STAMPS_KEY,
} from "@/lib/stamps";
import { TOUR_KEY } from "@/lib/tour";

import Stamps from "./Stamps";

const IDS = ["a", "b", "c", "d", "e"];
const COUNTRIES = { Oceania: ["AU", "NZ", "PF"], Europe: ["FR", "GB"] };
const now = () => new Date("2026-11-10T12:00:00Z");

const pin = (id: string, country: string, km: number) => ({
  id,
  lng: 0,
  lat: 0,
  place: "Somewhere",
  country,
  km,
  score: 3000,
  day: "2026-11-09",
});

/** The stamps named as next up, each as its words and where it leads. */
const nextUp = () =>
  within(screen.getByRole("list", { name: "Next up" }))
    .getAllByRole("link")
    .map((a) => [a.lastElementChild!.textContent, a.getAttribute("href")]);

beforeEach(() => localStorage.clear());

describe("Stamps", () => {
  it("shows every stamp uncollected on a first visit, with the next one up", async () => {
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("stamps-standing")).toHaveTextContent(/^0 of 83 collected\.$/);
    expect(screen.getByRole("heading", { name: "Continents cleared" })).toBeInTheDocument();
    expect(screen.getByTestId("stamp-cleared-oceania")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-cleared-oceania-progress")).toHaveTextContent(
      "0 of 3 countries",
    );
    // Nothing started: the first stamp with progress is the one named next.
    expect(nextUp()).toEqual([["First win 1 round won to go", "#stamp-first-win"]]);
    expect(localStorage.getItem(STAMPS_KEY)).toBeNull();
    // Nothing collected, so nothing to narrow the page to.
    expect(screen.queryByRole("group", { name: "Stamps to list" })).toBeNull();
  });

  it("narrows to the stamps collected, or to those still to collect, with only their groups", async () => {
    localStorage.setItem(
      PLAYED_KEY,
      JSON.stringify([pin("p1", "AU", 900), pin("p2", "NZ", 900), pin("p3", "PF", 900)]),
    );
    const { container } = render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    const shown = () => container.querySelectorAll('[data-testid^="stamp-"][data-earned]').length;
    const collected = await screen.findByRole("button", { name: "Collected: 1" });
    expect(screen.getByRole("button", { name: "All 83" })).toHaveAttribute("aria-pressed", "true");
    expect(shown()).toBe(83);

    fireEvent.click(collected);
    expect(collected).toHaveAttribute("aria-pressed", "true");
    expect(shown()).toBe(1);
    expect(screen.getByTestId("stamp-cleared-oceania")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Next up",
      "Continents cleared",
    ]);

    // A stamp named as next up isn't collected, so going to its card lists every stamp again.
    const first = within(screen.getByRole("list", { name: "Next up" })).getAllByRole("link")[0]!;
    expect(document.querySelector(first.getAttribute("href")!)).toBeNull();
    fireEvent.click(first);
    expect(shown()).toBe(83);
    expect(document.querySelector(first.getAttribute("href")!)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Still to collect: 82" }));
    expect(shown()).toBe(82);
    expect(screen.queryByTestId("stamp-cleared-oceania")).toBeNull();
    expect(screen.getByTestId("stamp-cleared-europe")).toBeInTheDocument();
    // The standing is of every stamp, whatever is listed.
    expect(screen.getByTestId("stamps-standing")).toHaveTextContent("1 of 83 collected.");
  });

  it("names the three stamps closest to being collected, each a link to its card", async () => {
    localStorage.setItem(
      PLAYED_KEY,
      JSON.stringify([pin("p1", "AU", 900), pin("p2", "NZ", 900), pin("p3", "FR", 900)]),
    );
    rememberNorthDay("2026-11-10", { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" });
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    await screen.findByTestId("stamps-next");
    const next = nextUp();
    expect(next).toHaveLength(3);
    // Two countries of three, then one of two.
    expect(next.slice(0, 2)).toEqual([
      ["Oceania cleared 1 country to go", "#stamp-cleared-oceania"],
      ["Europe cleared 1 country to go", "#stamp-cleared-europe"],
    ]);
    for (const [, href] of next) {
      const card = document.querySelector<HTMLElement>(href!)!;
      expect(card).toHaveAttribute("data-earned", "false");
      expect(within(card).getByRole("progressbar")).toBeInTheDocument();
    }
  });

  it("collects what the browser's records show, marks it new once, and keeps it", async () => {
    localStorage.setItem(
      PLAYED_KEY,
      JSON.stringify([
        pin("p1", "AU", 40),
        pin("p2", "NZ", 900),
        pin("p3", "PF", 300),
        pin("p4", "FR", 61),
      ]),
    );
    localStorage.setItem(
      RECORD_KEY,
      JSON.stringify({
        games: 1,
        roundsVsAtlas: 4,
        roundsWon: 2,
        best: 9000,
        lastDaily: null,
        streak: 0,
        bestStreak: 0,
        continents: {},
        badges: [],
      }),
    );
    const { unmount } = render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    const standing = await screen.findByTestId("stamps-standing");
    expect(standing).toHaveTextContent("2 of 83 collected. 2 new stamps since you last looked.");
    const oceania = screen.getByTestId("stamp-cleared-oceania");
    expect(oceania).toHaveAttribute("data-earned", "true");
    expect(within(oceania).getByText("New")).toBeInTheDocument();
    expect(within(oceania).queryByRole("progressbar")).toBeNull();
    expect(screen.getByTestId("stamp-first-win")).toHaveAttribute("data-earned", "true");
    expect(screen.getByTestId("stamp-bullseye")).toHaveTextContent("Closest pin so far: 40 km");
    expect(
      screen.getByRole("progressbar", { name: "Europe cleared: 1 of 2 countries" }),
    ).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByTestId("stamp-cleared-europe")).toHaveTextContent(
      "Still to play: United Kingdom",
    );
    // Of those still to collect, only Europe is started.
    expect(nextUp()).toEqual([["Europe cleared 1 country to go", "#stamp-cleared-europe"]]);
    unmount();

    // The map forgotten, the stamp stays, no longer new.
    localStorage.removeItem(PLAYED_KEY);
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("stamps-standing")).toHaveTextContent(/^2 of 83 collected\.$/);
    const kept = screen.getByTestId("stamp-cleared-oceania");
    expect(kept).toHaveAttribute("data-earned", "true");
    expect(within(kept).queryByText("New")).toBeNull();
  });

  it("earns a Beat Atlas stamp from a game each daily keeps, and says how close a loss came", async () => {
    // Yesterday's Name the country: 3 right to Atlas's 2 on the same four photos.
    rememberNameDay("2026-11-09", { streak: 3, atlasRight: 2, atlasPlayed: 4, ended: "miss" });
    // Today's Odd one out: 1 right to Atlas's 2.
    rememberOddDay("2026-11-10", { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" });
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("stamps-standing")).toHaveTextContent(
      "1 of 83 collected. 1 new stamp since you last looked.",
    );
    expect(screen.getByRole("heading", { name: "Beat Atlas" })).toBeInTheDocument();
    const won = screen.getByTestId("stamp-beat-atlas-name-country");
    expect(won).toHaveAttribute("data-earned", "true");
    expect(within(won).getByText("New")).toBeInTheDocument();
    expect(screen.getByTestId("stamp-beat-atlas-odd-one-out")).toHaveTextContent(
      "Closest so far: 1 right to Atlas's 2",
    );
    expect(
      within(screen.getByTestId("stamps-atlas-intro")).getByRole("link", {
        name: "Atlas's day on Today",
      }),
    ).toHaveAttribute("href", "/today");
  });

  it("earns the clue stamps from what the clue games keep, and says where the rest stand", async () => {
    // A free Left or right? run of 10, and yesterday's Which climate? five of five.
    localStorage.setItem(BEST_LEFT_RIGHT_KEY, "10");
    rememberClimateDay(
      "2026-11-09",
      ["a", "b", "c", "d", "e"].map((id) => ({
        id,
        picked: "Arid" as const,
        truth: "Arid" as const,
        correct: true,
        atlas: "Temperate" as const,
      })),
    );
    // Today's What's on the ground?, five of five, Atlas reading only the one built-up photo.
    rememberGroundDay(
      "2026-11-10",
      (["Built-up", "Grassland", "Tree cover", "Grassland", "Tree cover"] as const).map(
        (cover, i) => ({
          id: `g${i}`,
          picked: cover,
          truth: cover,
          correct: true,
          atlas: cover === "Built-up" ? cover : null,
        }),
      ),
    );
    // 40 free road calls, 30 right, Atlas 33 of 40: behind past thirty photos.
    const free = { runs: 3, rounds: 40, right: 30, atlasPlayed: 40, atlasRight: 33 };
    // 34 free ground calls, 27 right; Atlas read 29 of them: one photo short.
    const ground = { runs: 7, rounds: 34, right: 27, atlasPlayed: 29, atlasRight: 12 };
    localStorage.setItem(
      QUICK_RECORD_KEY,
      JSON.stringify({ "left-right": free, "on-the-ground": ground }),
    );
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("stamps-standing")).toHaveTextContent(
      "4 of 83 collected. 4 new stamps since you last looked.",
    );
    expect(screen.getByRole("heading", { name: "Reading the clues" })).toBeInTheDocument();
    expect(screen.getByTestId("stamp-road-reader")).toHaveAttribute("data-earned", "true");
    expect(screen.getByTestId("stamp-climate-reader")).toHaveAttribute("data-earned", "true");
    expect(screen.getByTestId("stamp-ground-reader")).toHaveAttribute("data-earned", "true");
    // Today's game makes it 30 photos read with Atlas: you 82% (32 of 39), Atlas 43% (13 of 30).
    expect(screen.getByTestId("stamp-ground-ahead")).toHaveAttribute("data-earned", "true");
    const road = screen.getByTestId("stamp-road-ahead");
    expect(road).toHaveAttribute("data-earned", "false");
    expect(within(road).queryByRole("progressbar")).toBeNull();
    expect(road).toHaveTextContent("Atlas is ahead of you by 8 points. Read on to pull ahead.");
    // The climate day is five photos read with Atlas, all of them right to its none.
    expect(screen.getByTestId("stamp-climate-ahead-progress")).toHaveTextContent(
      "5 of 30 photos read with Atlas",
    );
    expect(screen.getByTestId("stamp-climate-ahead")).toHaveTextContent(
      "So far: you 100%, Atlas 0%",
    );
    const intro = screen.getByTestId("stamps-clues-intro");
    expect(within(intro).getByRole("link", { name: "Left or right?" })).toHaveAttribute(
      "href",
      "/left-right",
    );
    expect(within(intro).getByRole("link", { name: "Which climate?" })).toHaveAttribute(
      "href",
      "/which-climate",
    );
    expect(within(intro).getByRole("link", { name: "What's on the ground?" })).toHaveAttribute(
      "href",
      "/on-the-ground",
    );
  });

  it("shows the album's stamps with how close you are, and collects a full page", async () => {
    const album = { p1: "Oceania", p2: "Oceania", p4: "Europe", e2: "Europe" } as const;
    localStorage.setItem(PLAYED_KEY, JSON.stringify([pin("p1", "AU", 40), pin("p2", "NZ", 900)]));
    render(<Stamps countries={COUNTRIES} deckIds={IDS} album={album} now={now} />);
    expect(await screen.findByRole("heading", { name: "Your album" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-album-intro");
    expect(within(intro).getByRole("link", { name: "your album" })).toHaveAttribute(
      "href",
      "/album",
    );
    expect(within(intro).getByRole("link", { name: "Find the rest" })).toHaveAttribute(
      "href",
      "/?find",
    );
    // Two of four found: the quarter and half, and Oceania's page.
    expect(screen.getByTestId("stamp-album-quarter")).toHaveAttribute("data-earned", "true");
    expect(screen.getByTestId("stamp-album-half")).toHaveAttribute("data-earned", "true");
    expect(screen.getByTestId("stamp-album-oceania-page")).toHaveAttribute("data-earned", "true");
    expect(screen.getByTestId("stamp-album-whole-progress")).toHaveTextContent(
      "2 of 4 photos found",
    );
    expect(screen.getByTestId("stamp-album-europe-page-progress")).toHaveTextContent(
      "0 of 2 photos found",
    );
    expect(JSON.parse(localStorage.getItem(STAMPS_KEY)!)).toMatchObject({
      "album-quarter": "2026-11-10",
      "album-oceania-page": "2026-11-10",
    });
  });

  it("shows the World Tour's stamps from the tour's record, with the legs left", async () => {
    localStorage.setItem(
      TOUR_KEY,
      JSON.stringify({
        Europe: { tries: 2, best: { you: 14000, atlas: 12000 }, cleared: "2026-11-09" },
        Africa: { tries: 1, best: { you: 8000, atlas: 9500 }, cleared: null },
      }),
    );
    render(
      <Stamps
        countries={COUNTRIES}
        deckIds={IDS}
        tourRoute={["Europe", "Africa", "Asia"]}
        now={now}
      />,
    );
    expect(await screen.findByRole("heading", { name: "World Tour" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-tour-intro");
    expect(within(intro).getByRole("link", { name: "World Tour" })).toHaveAttribute(
      "href",
      "/tour",
    );
    expect(screen.getByTestId("stamp-tour-europe")).toHaveAttribute("data-earned", "true");
    const africa = screen.getByTestId("stamp-tour-africa");
    expect(africa).toHaveAttribute("data-earned", "false");
    expect(africa).toHaveTextContent("Closest so far: 8,000 points to Atlas's 9,500");
    expect(screen.getByTestId("stamp-tour-complete-progress")).toHaveTextContent("1 of 3 legs");
    expect(JSON.parse(localStorage.getItem(STAMPS_KEY)!)).toEqual({ "tour-europe": "2026-11-10" });
  });

  it("shows Bullseye's stamps from the tight rings kept and every ring bet", async () => {
    localStorage.setItem(BEST_TIGHT_KEY, "5");
    const at = { lng: 0, lat: 0 };
    // Four photos bet beside Atlas: your 2,000 km ring held three, Atlas's 750 km ring one.
    for (let i = 0; i < 4; i++) {
      recordBullseyeRound({
        id: `p${i}`,
        you: settleBet(at, 2, i < 3 ? 100 : 9000),
        atlas: settleBet(at, 1, i < 1 ? 100 : 9000),
      });
    }
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Bullseye" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-bullseye-intro");
    expect(within(intro).getByRole("link", { name: "Bullseye" })).toHaveAttribute(
      "href",
      "/bullseye",
    );
    expect(within(intro).getByRole("link", { name: /your calibration/ })).toHaveAttribute(
      "href",
      "/map",
    );
    expect(screen.getByTestId("stamp-bullseye-five-tight")).toHaveAttribute("data-earned", "true");
    const calibrated = screen.getByTestId("stamp-bullseye-calibrated");
    expect(calibrated).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-bullseye-calibrated-progress")).toHaveTextContent(
      "4 of 30 photos bet with Atlas",
    );
    expect(calibrated).toHaveTextContent("Rings held so far: yours 75%, Atlas's 25%");
    expect(JSON.parse(localStorage.getItem(STAMPS_KEY)!)).toEqual({
      "bullseye-five-tight": "2026-11-10",
    });
  });
  it("shows Spot the clue's stamps from the most hottest kept and every square found", async () => {
    localStorage.setItem(BEST_HOTTEST_KEY, "4");
    const cells = Array<number>(49).fill(0);
    cells[6] = 1;
    // Three squares picked, two of them Atlas's hottest.
    for (const cell of [6, 6, 30]) recordSpotRead({ grid: 7, crop: [0, 0, 1, 1], cells }, cell);
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Spot the clue" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-spot-intro");
    expect(within(intro).getByRole("link", { name: "Spot the clue" })).toHaveAttribute(
      "href",
      "/spot-the-clue",
    );
    expect(within(intro).getByRole("link", { name: "today's Spot the clue" })).toHaveAttribute(
      "href",
      "/spot-the-clue/daily",
    );
    expect(within(intro).getByRole("link", { name: /your read of Atlas/ })).toHaveAttribute(
      "href",
      "/map",
    );
    expect(screen.getByTestId("stamp-spot-mind-reader")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-spot-mind-reader-progress")).toHaveTextContent(
      "4 of 5 hottest squares in a game",
    );
    expect(screen.getByTestId("stamp-spot-found-progress")).toHaveTextContent(
      "2 of 25 squares found",
    );
  });

  it("collects Mind reader from a whole game of five", async () => {
    localStorage.setItem(BEST_HOTTEST_KEY, "5");
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("stamp-spot-mind-reader")).toHaveAttribute(
      "data-earned",
      "true",
    );
    expect(JSON.parse(localStorage.getItem(STAMPS_KEY)!)).toEqual({
      "spot-mind-reader": "2026-11-10",
    });
  });

  it("shows Trust Atlas?'s stamps from the best kept and every call on Your map", async () => {
    localStorage.setItem(BEST_TRUST_KEY, "7");
    // Three calls at 30% sure, Atlas wrong on all: its rule doubts them, as do you twice.
    const call = (id: string, c: "trust" | "doubt"): TrustResult => ({
      id,
      call: c,
      atlasRight: false,
      correct: c === "doubt",
      atlasCall: "doubt",
      atlasCorrect: true,
    });
    recordTrustRead(call("a", "doubt"), 0.3);
    recordTrustRead(call("b", "doubt"), 0.3);
    recordTrustRead(call("c", "trust"), 0.3);
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Trust Atlas?" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-trust-intro");
    expect(within(intro).getByRole("link", { name: "Trust Atlas?" })).toHaveAttribute(
      "href",
      "/trust-atlas",
    );
    expect(within(intro).getByRole("link", { name: "today's Trust Atlas?" })).toHaveAttribute(
      "href",
      "/trust-atlas/daily",
    );
    expect(within(intro).getByRole("link", { name: /your trust on Your map/ })).toHaveAttribute(
      "href",
      "/map",
    );
    expect(screen.getByTestId("stamp-trust-lie-detector")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-trust-lie-detector-progress")).toHaveTextContent(
      "7 of 10 calls right in a game",
    );
    expect(screen.getByTestId("stamp-trust-second-opinion-progress")).toHaveTextContent(
      "3 of 50 photos called",
    );
    expect(screen.getByTestId("stamp-trust-second-opinion")).toHaveTextContent(
      "Calls right so far: yours 2, Atlas's own rule 3",
    );
  });

  it("collects Lie detector from a whole game of ten right", async () => {
    localStorage.setItem(BEST_TRUST_KEY, "10");
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("stamp-trust-lie-detector")).toHaveAttribute(
      "data-earned",
      "true",
    );
    expect(JSON.parse(localStorage.getItem(STAMPS_KEY)!)).toEqual({
      "trust-lie-detector": "2026-11-10",
    });
  });

  it("shows Which fooled Atlas?'s stamps from the best run kept and every pair on Your map", async () => {
    localStorage.setItem(BEST_FOOLED_KEY, "6");
    // Two pairs far apart: you pick both right, Atlas's sureness one.
    recordFooledRead(judgeFooled("b", 5, 200), judgeFooled("b", 5, 200), 5, 200);
    recordFooledRead(judgeFooled("b", 5, 200), judgeFooled("a", 5, 200), 5, 200);
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Which fooled Atlas?" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-fooled-intro");
    expect(within(intro).getByRole("link", { name: "Which fooled Atlas?" })).toHaveAttribute(
      "href",
      "/fooled-atlas",
    );
    expect(within(intro).getByRole("link", { name: "today's run" })).toHaveAttribute(
      "href",
      "/fooled-atlas/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /what fools Atlas on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-fooled-blind-spot")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-fooled-blind-spot-progress")).toHaveTextContent(
      "6 of 10 picks in a row",
    );
    expect(screen.getByTestId("stamp-fooled-mind-over-model-progress")).toHaveTextContent(
      "2 of 50 pairs read",
    );
    expect(screen.getByTestId("stamp-fooled-mind-over-model")).toHaveTextContent(
      "Pairs right so far: yours 2, Atlas's own sureness 1",
    );
  });

  it("collects Blind spot from today's run of ten", async () => {
    rememberFooledDay("2026-11-10", { streak: 10, atlasRight: 4, atlasPlayed: 10, ended: null });
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("stamp-fooled-blind-spot")).toHaveAttribute(
      "data-earned",
      "true",
    );
    expect(JSON.parse(localStorage.getItem(STAMPS_KEY)!)).toEqual({
      "fooled-blind-spot": "2026-11-10",
    });
  });

  /** A bet on photo `id`, the right country first, Atlas with seven chips on it and one on each other. */
  const hedgeBet = (id: string, chips: number[]): HedgeResult => ({
    id,
    options: ["FR", "BE", "CH", "LU"],
    chips,
    atlasChips: [7, 1, 1, 1],
    right: 0,
    score: hedgeScore(chips, 0)!,
    atlasScore: hedgeScore([7, 1, 1, 1], 0)!,
  });

  it("shows Hedge your bets' stamps from the best game kept and the points on Your map", async () => {
    localStorage.setItem(BEST_HEDGE_KEY, "3400");
    // All in on the right country beats Atlas's seven; an even spread doesn't.
    recordHedgeOdds(hedgeBet("a", [10, 0, 0, 0]));
    recordHedgeOdds(hedgeBet("b", [3, 3, 2, 2]));
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Hedge your bets" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-hedge-intro");
    expect(within(intro).getByRole("link", { name: "Hedge your bets" })).toHaveAttribute(
      "href",
      "/hedge",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/hedge/daily",
    );
    expect(within(intro).getByRole("link", { name: /your odds on Your map/ })).toHaveAttribute(
      "href",
      "/map",
    );
    expect(screen.getByTestId("stamp-hedge-high-roller")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-hedge-high-roller-progress")).toHaveTextContent(
      "3,400 of 4,000 points",
    );
    expect(screen.getByTestId("stamp-hedge-bookmaker-progress")).toHaveTextContent(
      "2 of 25 photos bet on",
    );
    const atlas = hedgeScore([7, 1, 1, 1], 0)! * 2;
    const yours = 1000 + hedgeScore([3, 3, 2, 2], 0)!;
    expect(screen.getByTestId("stamp-hedge-bookmaker")).toHaveTextContent(
      `Points so far: yours ${yours.toLocaleString("en-US")}, Atlas's probabilities ${atlas.toLocaleString("en-US")}`,
    );
  });

  it("collects High roller from today's game bet through", async () => {
    rememberHedgeDay(
      "2026-11-10",
      ["a", "b", "c", "d", "e"].map((id) => hedgeBet(id, [9, 1, 0, 0])),
    );
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("stamp-hedge-high-roller")).toHaveAttribute(
      "data-earned",
      "true",
    );
    expect(JSON.parse(localStorage.getItem(STAMPS_KEY)!)).toEqual({
      "hedge-high-roller": "2026-11-10",
    });
  });

  it("shows Match up's stamps from the best game kept and the boards on Your map", async () => {
    localStorage.setItem(BEST_MATCH_KEY, "12");
    // Two boards: yours all right on one and two right on the other; Atlas's three right on each.
    localStorage.setItem(
      MATCH_BOARDS_KEY,
      JSON.stringify([
        { countries: ["SE", "NO", "FI", "DK", "IS"], you: [0, 1, 2, 3, 4], atlas: [0, 1, 2, 4, 3] },
        { countries: ["FR", "BE", "CH", "LU", "NL"], you: [0, 1, 3, 4, 2], atlas: [0, 1, 2, 4, 3] },
      ]),
    );
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Match up" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-match-intro");
    expect(within(intro).getByRole("link", { name: "Match up" })).toHaveAttribute(
      "href",
      "/match-up",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/match-up/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /the places you mix up on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-match-perfect")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-match-perfect-progress")).toHaveTextContent("12 of 15 pairs");
    expect(screen.getByTestId("stamp-match-fine-print-progress")).toHaveTextContent(
      "2 of 10 boards locked",
    );
    expect(screen.getByTestId("stamp-match-fine-print")).toHaveTextContent(
      "Right pairs so far: yours 7 of 10, Atlas's pins 6",
    );
  });

  it("collects Perfect match from today's game locked through", async () => {
    const board = (b: number): LockedBoard => {
      const ids = [0, 1, 2, 3, 4].map((i) => `p${b}${i}`);
      const all = Object.fromEntries(ids.map((id) => [id, id]));
      return { ids, pairs: all, atlas: all };
    };
    rememberMatchDay("2026-11-10", [board(0), board(1), board(2)]);
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("stamp-match-perfect")).toHaveAttribute("data-earned", "true");
    // Atlas's pins were all right too, so the day is level and earns no Beat Atlas stamp.
    expect(JSON.parse(localStorage.getItem(STAMPS_KEY)!)).toEqual({
      "match-perfect": "2026-11-10",
    });
  });

  it("shows Think like Atlas's stamps from the best game kept and how you read Atlas", async () => {
    localStorage.setItem(BEST_THINK_KEY, "17250");
    localStorage.setItem(
      THINK_READ_KEY,
      JSON.stringify({ Asia: { photos: 4, youKm: 1600, missKm: 8000, nearer: 4 } }),
    );
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Think like Atlas" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-think-intro");
    expect(within(intro).getByRole("link", { name: "Think like Atlas" })).toHaveAttribute(
      "href",
      "/think-like-atlas",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/think-like-atlas/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /how you read Atlas on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-think-model-student")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-think-model-student-progress")).toHaveTextContent(
      "17,250 of 20,000 points",
    );
    expect(screen.getByTestId("stamp-think-inside-job-progress")).toHaveTextContent(
      "4 of 25 photos guessed",
    );
    expect(screen.getByTestId("stamp-think-inside-job")).toHaveTextContent(
      "So far: your pins 400 km from Atlas's on average, Atlas's 2,000 km from the truth",
    );
  });

  it("shows Photo by photo's stamps from the best game kept and how early you call it", async () => {
    localStorage.setItem(BEST_PBP_KEY, "17");
    localStorage.setItem(
      PBP_CALLS_KEY,
      JSON.stringify({
        Asia: {
          you: { calls: [2, 1, 0, 0], right: [2, 1, 0, 0] },
          atlas: { calls: [0, 3, 0, 0], right: [0, 2, 0, 0] },
        },
      }),
    );
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Photo by photo" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-pbp-intro");
    expect(within(intro).getByRole("link", { name: "Photo by photo" })).toHaveAttribute(
      "href",
      "/photo-by-photo",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/photo-by-photo/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /how early you call it on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-pbp-first-look")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-pbp-first-look-progress")).toHaveTextContent(
      "17 of 20 points",
    );
    expect(screen.getByTestId("stamp-pbp-quick-draw-progress")).toHaveTextContent(
      "3 of 25 countries named",
    );
    expect(screen.getByTestId("stamp-pbp-quick-draw")).toHaveTextContent(
      "So far: you 11 points, Atlas 6",
    );
  });

  it("shows Push your luck's stamps from the most paid in a game and when to stop", async () => {
    localStorage.setItem(BEST_LUCK_PAID_KEY, "3");
    const kept = (photos: number, banked: number) => ({
      ...EMPTY_SIDE,
      photos,
      continentRight: photos,
      toCountry: photos,
      countryRight: photos,
      countryPoints: photos * banked,
    });
    localStorage.setItem(
      LUCK_STOPS_KEY,
      JSON.stringify({ you: kept(7, 3000), atlas: kept(6, 1000) }),
    );
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Push your luck" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-luck-intro");
    expect(within(intro).getByRole("link", { name: "Push your luck" })).toHaveAttribute(
      "href",
      "/push-your-luck",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/push-your-luck/daily",
    );
    expect(within(intro).getByRole("link", { name: /when to stop on Your map/ })).toHaveAttribute(
      "href",
      "/map",
    );
    expect(screen.getByTestId("stamp-luck-all-in")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-luck-all-in-progress")).toHaveTextContent(
      "3 of 5 paying pins",
    );
    expect(screen.getByTestId("stamp-luck-house-edge-progress")).toHaveTextContent(
      "7 of 25 photos played",
    );
    expect(screen.getByTestId("stamp-luck-house-edge")).toHaveTextContent(
      "So far: you kept 21,000 points, Atlas 6,000",
    );
  });

  it("shows Second opinion's stamps from the most pins moved nearer and when to overrule", async () => {
    localStorage.setItem(BEST_SECOND_SHARP_KEY, "2");
    // Taken in London: one pin moved there from Atlas's in Paris, one of Atlas's kept.
    const LONDON = { lng: -0.1276, lat: 51.5072 };
    const PARIS = { lng: 2.3522, lat: 48.8566 };
    const moved = secondRound("a", LONDON, PARIS, LONDON, false);
    const kept = secondRound("b", PARIS, PARIS, LONDON, true);
    recordSecondOverrule(moved, "GB", 0.9);
    recordSecondOverrule(kept, "GB", 0.9);
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Second opinion" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-second-intro");
    expect(within(intro).getByRole("link", { name: "Second opinion" })).toHaveAttribute(
      "href",
      "/second-opinion",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/second-opinion/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /when to overrule on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-second-good-call")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-second-good-call-progress")).toHaveTextContent(
      "2 of 3 pins moved nearer",
    );
    expect(screen.getByTestId("stamp-second-overruled-progress")).toHaveTextContent(
      "2 of 25 photos played",
    );
    const you = moved.score + kept.score;
    const atlas = moved.atlasScore + kept.atlasScore;
    expect(screen.getByTestId("stamp-second-overruled")).toHaveTextContent(
      `So far: you ${you.toLocaleString("en-US")} points, Atlas ${atlas.toLocaleString("en-US")}`,
    );
  });

  it("shows Same country?'s stamps from the best game and where borders blur", async () => {
    localStorage.setItem(BEST_SAME_KEY, "7");
    // Two pairs called right; Atlas picked France for every photo, so it got the second wrong.
    recordSameBorders(judgeSame(true, ["FR", "FR"], ["FR", "FR"]), ["FR", "FR"]);
    recordSameBorders(judgeSame(false, ["FR", "DE"], ["FR", "FR"]), ["FR", "DE"]);
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Same country?" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-same-intro");
    expect(within(intro).getByRole("link", { name: "Same country?" })).toHaveAttribute(
      "href",
      "/same-country",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/same-country/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /where borders blur on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-same-border-sense")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-same-border-sense-progress")).toHaveTextContent(
      "7 of 8 right calls",
    );
    expect(screen.getByTestId("stamp-same-border-guard-progress")).toHaveTextContent(
      "2 of 40 pairs called",
    );
    expect(screen.getByTestId("stamp-same-border-guard")).toHaveTextContent(
      "So far, on the 2 Atlas played, you called 2 right, Atlas 1",
    );
  });

  it("shows Find the country's stamps from the best game and who you mistake for whom", async () => {
    localStorage.setItem(BEST_FIND_KEY, "6");
    // Two rounds asking for France: found, then missed; Atlas found France both times.
    const countries = ["FR", "ES", "PT", "IT"];
    for (const pick of [0, 1]) {
      const round = { country: "FR", ids: ["a", "b", "c", "d"] };
      keepFindRound("FR", countries, judgeFindWeights(round, pick, countries, [0.6, 0, 0, 0])!);
    }
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Find the country" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-find-intro");
    expect(within(intro).getByRole("link", { name: "Find the country" })).toHaveAttribute(
      "href",
      "/find-country",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/find-country/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /who you mistake for whom on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-find-pathfinder")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-find-pathfinder-progress")).toHaveTextContent(
      "6 of 8 countries found",
    );
    expect(screen.getByTestId("stamp-find-scout-progress")).toHaveTextContent(
      "2 of 40 rounds played",
    );
    expect(screen.getByTestId("stamp-find-scout")).toHaveTextContent(
      "So far, on the 2 Atlas played, you found 1, Atlas 2",
    );
  });

  it("shows Next door's stamps from the best game and your sense of distance", async () => {
    localStorage.setItem(BEST_NEXT_DOOR_KEY, "5");
    // Two rounds with the first of three nearest: found, then missed; Atlas found it both times.
    for (const pick of [0, 1]) {
      keepNextDoorRound("FR", ["FR", "ES", "IT"], {
        answer: 0,
        pick,
        correct: pick === 0,
        km: [111, 556, 1112],
        atlas: { index: 0, km: 3 },
        atlasCorrect: true,
      });
    }
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Next door" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-next-door-intro");
    expect(within(intro).getByRole("link", { name: "Next door" })).toHaveAttribute(
      "href",
      "/next-door",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/next-door/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /your sense of distance on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-next-door-good-neighbour")).toHaveAttribute(
      "data-earned",
      "false",
    );
    expect(screen.getByTestId("stamp-next-door-good-neighbour-progress")).toHaveTextContent(
      "5 of 8 neighbours found",
    );
    expect(screen.getByTestId("stamp-next-door-surveyor-progress")).toHaveTextContent(
      "2 of 40 rounds played",
    );
    expect(screen.getByTestId("stamp-next-door-surveyor")).toHaveTextContent(
      "So far, on the 2 Atlas played, you found 1, Atlas 2",
    );
  });

  it("shows How far to the sea?'s stamps from the best game and your sense of the sea", async () => {
    localStorage.setItem(BEST_SEA_KEY, "4");
    // Two coastal photos: called right, then wrong; Atlas's pin on the coast both times.
    for (const band of ["coast", "far"] as const) {
      keepSeaCall(judgeSea("s", band, { km: 5, atlasKm: 3 }));
    }
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "How far to the sea?" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-sea-intro");
    expect(within(intro).getByRole("link", { name: "How far to the sea?" })).toHaveAttribute(
      "href",
      "/to-the-sea",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/to-the-sea/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /your sense of the sea on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-sea-shoreline")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-sea-shoreline-progress")).toHaveTextContent(
      "4 of 6 photos right",
    );
    expect(screen.getByTestId("stamp-sea-tide-reader-progress")).toHaveTextContent(
      "2 of 40 photos called",
    );
    expect(screen.getByTestId("stamp-sea-tide-reader")).toHaveTextContent(
      "So far, on the 2 Atlas pinned, you put 1 right, Atlas 2",
    );
  });

  it("shows How far from the equator?'s stamps from the best game and your sense of latitude", async () => {
    localStorage.setItem(BEST_EQUATOR_KEY, "3");
    // Two tropical photos: called right, then wrong; Atlas's pin in the tropics both times.
    for (const band of ["tropics", "high"] as const) {
      keepLatCall(judgeEquator("e", band, { lat: 10, atlasLat: 12 }));
    }
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(
      await screen.findByRole("heading", { name: "How far from the equator?" }),
    ).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-equator-intro");
    expect(within(intro).getByRole("link", { name: "How far from the equator?" })).toHaveAttribute(
      "href",
      "/equator",
    );
    expect(within(intro).getByRole("link", { name: "today's game" })).toHaveAttribute(
      "href",
      "/equator/daily",
    );
    expect(
      within(intro).getByRole("link", { name: /your sense of latitude on Your map/ }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-equator-sun-reader")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-equator-sun-reader-progress")).toHaveTextContent(
      "3 of 6 photos right",
    );
    expect(screen.getByTestId("stamp-equator-navigator-progress")).toHaveTextContent(
      "2 of 40 photos called",
    );
    expect(screen.getByTestId("stamp-equator-navigator")).toHaveTextContent(
      "So far, on the 2 Atlas pinned, you put 1 right, Atlas 2",
    );
  });

  it("shows North or south?'s Line crosser from the longest run, and links to both runs", async () => {
    localStorage.setItem(BEST_HEMISPHERE_KEY, "9");
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "North or south?" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-hemisphere-intro");
    expect(within(intro).getByRole("link", { name: "North or south?" })).toHaveAttribute(
      "href",
      "/north-or-south",
    );
    expect(within(intro).getByRole("link", { name: "today's run" })).toHaveAttribute(
      "href",
      "/north-or-south/daily",
    );
    expect(
      within(intro).getByRole("link", { name: "your sense of the hemispheres on Your map" }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-hemi-pole-star")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-hemi-line-crosser")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-hemi-line-crosser-progress")).toHaveTextContent(
      `9 of ${HEMI_RUN_STAMP} calls in a row`,
    );
  });

  it("shows East or west?'s stamps, Meridian walker from the best run, and links to the game and Your map", async () => {
    localStorage.setItem(BEST_EAST_WEST_KEY, "6");
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "East or west?" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-east-west-intro");
    expect(within(intro).getByRole("link", { name: "East or west?" })).toHaveAttribute(
      "href",
      "/east-or-west",
    );
    expect(
      within(intro).getByRole("link", { name: "your sense of the meridian on Your map" }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-ew-chronometer")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-ew-meridian-walker")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-ew-meridian-walker-progress")).toHaveTextContent(
      `6 of ${EAST_WEST_RUN_STAMP} calls in a row`,
    );
  });

  it("shows Four corners' stamps, Compass rose from the best run, and links to the game and Your map", async () => {
    localStorage.setItem(BEST_FOUR_CORNERS_KEY, "4");
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "Four corners" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-four-corners-intro");
    expect(within(intro).getByRole("link", { name: "Four corners" })).toHaveAttribute(
      "href",
      "/four-corners",
    );
    expect(
      within(intro).getByRole("link", { name: "your sense of the quarters on Your map" }),
    ).toHaveAttribute("href", "/map");
    expect(screen.getByTestId("stamp-fc-astrolabe")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-fc-compass-rose")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-fc-compass-rose-progress")).toHaveTextContent(
      `4 of ${FOUR_CORNERS_RUN_STAMP} calls in a row`,
    );
  });

  it("shows Boxing the compass under the compass games, with a link to them side by side on Your map", async () => {
    render(<Stamps countries={COUNTRIES} deckIds={IDS} now={now} />);
    expect(await screen.findByRole("heading", { name: "The compass games" })).toBeInTheDocument();
    const intro = screen.getByTestId("stamps-compass-intro");
    expect(
      within(intro).getByRole("link", { name: "Your map sets the three side by side" }),
    ).toHaveAttribute("href", "/map#compass-sense-heading");
    expect(screen.getByTestId("stamp-compass-boxing")).toHaveAttribute("data-earned", "false");
    expect(screen.getByTestId("stamp-compass-boxing-progress")).toHaveTextContent(
      "0 of 3 games ahead of Atlas",
    );
  });
});
