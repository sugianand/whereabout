import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameRecord } from "@/lib/game/deck";
import {
  BEST_EQUATOR_KEY,
  EQUATOR_PHOTOS,
  LAT_BANDS,
  dealEquator,
  judgeEquator,
  latBand,
  type EquatorMap,
  type LatBand,
} from "@/lib/game/equator";
import {
  EQUATOR_DAILY_KEY,
  dailyEquatorOrder,
  equatorCall,
  loadEquatorDay,
} from "@/lib/game/equatorDaily";
import { LAT_CALLS_KEY, loadLatCalls } from "@/lib/game/latSense";
import type { CatalogPhoto } from "@/lib/game/types";
import { stubCanvas } from "@/test/canvas";
import { gameFor } from "@/test/deck";

import Equator, { LatStrip } from "./Equator";

function record(id: string, pinned: boolean): GameRecord {
  const photo: CatalogPhoto = {
    id,
    imageUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/1280px-${id}.jpg`,
    lng: 10,
    lat: 45,
    place: `Place ${id}`,
    country: "IT",
    credit: { author: "A. Photographer", license: "CC BY 4.0", sourceUrl: `https://c/${id}` },
  };
  const atlas = pinned
    ? { lng: 11, lat: 44, confidence: 0.5, topCountries: [{ country: "IT", p: 0.5 }], clues: [] }
    : null;
  return { photo, atlas };
}

// Two photos in each band, north and south; Atlas's pin is right on some, wrong on others, and
// missing on one.
const MAP: EquatorMap = {
  t1: { lat: 5, atlasLat: -8 },
  t2: { lat: -14.2, atlasLat: 40 },
  s1: { lat: 29, atlasLat: 31 },
  s2: { lat: -31.5, atlasLat: null },
  m1: { lat: 48.9, atlasLat: 51 },
  m2: { lat: -41.3, atlasLat: 12 },
  h1: { lat: 64.1, atlasLat: 59.9 },
  h2: { lat: 70, atlasLat: 45 },
};
const RECORDS = Object.keys(MAP).map((id) => record(id, MAP[id].atlasLat !== null));
// random() = 0 deals from seed 0.
const ORDER = dealEquator(MAP, 0);
const truthOf = (n: number) => latBand(MAP[ORDER[n]].lat);
const wrongFor = (b: LatBand): LatBand => (b === "tropics" ? "high" : "tropics");
const keyOf = (b: LatBand) => String(LAT_BANDS.indexOf(b) + 1);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

async function setup(map: EquatorMap = MAP) {
  const game = gameFor(RECORDS);
  const loadRecords = vi.fn(game.loadRecords);
  render(<Equator deck={game.deck} equator={map} loadRecords={loadRecords} random={() => 0} />);
  return { loadRecords };
}

const button = (band: LatBand) => screen.getByTestId(`lat-${keyOf(band)}`);
const photo = () => screen.getByTestId("lat-photo");
const score = () => screen.getByText("Score").nextElementSibling;

describe("Equator", () => {
  it("deals six photos, with four bands from the equator outward, showing nothing before a call", async () => {
    expect(ORDER).toHaveLength(EQUATOR_PHOTOS);
    await setup();
    await waitFor(() => expect(button("mid")).toBeEnabled());
    const group = screen.getByRole("group", { name: "How far from the equator" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual([
      "Tropics under 23.4°",
      "Subtropics 23.4° to 35°",
      "Mid-latitudes 35° to 55°",
      "High latitudes over 55°",
    ]);
    expect(photo()).toHaveAttribute("data-photo", ORDER[0]);
    expect(screen.getByText("Photo 1 of 6")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });

  it("answers each call with the latitude, the band lit and Atlas's pin, then keeps a whole game's best", async () => {
    await setup();
    for (let n = 0; n < EQUATOR_PHOTOS; n++) {
      await waitFor(() => expect(photo()).toHaveAttribute("data-photo", ORDER[n]));
      await waitFor(() => expect(button("mid")).toBeEnabled());
      const truth = truthOf(n);
      // The first three right by tap, the fourth right by key, the last two wrong.
      if (n === 3) fireEvent.keyDown(window, { key: keyOf(truth) });
      else fireEvent.click(button(n < 4 ? truth : wrongFor(truth)));
      const card = screen.getByRole("region");
      expect(within(card).getByRole("heading")).toHaveTextContent(n < 4 ? "Correct" : "Wrong");
      const entry = MAP[ORDER[n]];
      expect(card).toHaveTextContent(
        `${Math.abs(entry.lat).toFixed(1)}° ${entry.lat > 0 ? "N" : "S"}`,
      );
      expect(
        within(card).getByTestId("lat-band").querySelector("[aria-current='location']"),
      ).toHaveAttribute("data-band", truth);
      expect(card).toHaveTextContent(
        entry.atlasLat === null ? "Atlas never pinned" : "Atlas's pin is at",
      );
      fireEvent.click(
        within(card).getByRole("button", { name: n === 5 ? "See the results" : "Next photo" }),
      );
    }
    expect(screen.getByRole("heading", { level: 1, name: "4 of 6" })).toBeInTheDocument();
    expect(screen.getAllByTestId("lat-row")).toHaveLength(6);
    expect(screen.getByText("That's your new best!")).toBeInTheDocument();
    expect(localStorage.getItem(BEST_EQUATOR_KEY)).toBe("4");

    // Another game starts with the best kept beside the score.
    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    await waitFor(() => expect(button("mid")).toBeEnabled());
    expect(score()).toHaveTextContent("0");
    expect(screen.getByText("Best").nextElementSibling).toHaveTextContent("4");
  });

  it("keeps each call once for your sense of latitude on Your map", async () => {
    await setup();
    await waitFor(() => expect(button("mid")).toBeEnabled());
    const truth = truthOf(0);
    fireEvent.click(button(wrongFor(truth)));
    await screen.findByRole("region");
    const atlasLat = MAP[ORDER[0]].atlasLat;
    const index = (b: LatBand) => LAT_BANDS.indexOf(b);
    expect(loadLatCalls()).toEqual([
      {
        truth: index(truth),
        pick: index(wrongFor(truth)),
        atlas: atlasLat === null ? null : index(latBand(atlasLat)),
      },
    ]);
    // A stray key on the answer card makes no second call.
    fireEvent.keyDown(window, { key: "1" });
    expect(loadLatCalls()).toHaveLength(1);
  });

  it("says so when the photos can't fill a game from two bands", async () => {
    await setup({ t1: MAP.t1, t2: MAP.t2 });
    expect(
      await screen.findByRole("heading", { level: 1, name: "No photos to play yet" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Play again" })).toBeNull();
  });

  describe("today's game", () => {
    const DAY = "2026-12-11";
    const now = () => new Date(`${DAY}T12:00:00Z`);
    const DAY_ORDER = dailyEquatorOrder(MAP, DAY);

    async function setupDaily() {
      const game = gameFor(RECORDS);
      render(
        <Equator deck={game.deck} equator={MAP} loadRecords={game.loadRecords} daily now={now} />,
      );
      await waitFor(() => expect(button("mid")).toBeEnabled());
    }

    it("deals the day's photos, keeps each call as it is made, and never touches the best", async () => {
      await setupDaily();
      expect(screen.getByText("Today's How far from the equator?")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute("href", "/equator");
      expect(screen.queryByText("Best")).toBeNull();
      expect(photo()).toHaveAttribute("data-photo", DAY_ORDER[0]);
      fireEvent.click(button(latBand(MAP[DAY_ORDER[0]].lat)));
      expect(loadEquatorDay(DAY)?.calls).toEqual([
        equatorCall(DAY_ORDER[0], latBand(MAP[DAY_ORDER[0]].lat), MAP[DAY_ORDER[0]]),
      ]);
      expect(localStorage.getItem(BEST_EQUATOR_KEY)).toBeNull();
    });

    it("picks up at the next photo after a reload, and shows a finished day's result", async () => {
      const calls = DAY_ORDER.slice(0, 2).map((id) => equatorCall(id, "high", MAP[id]));
      localStorage.setItem(EQUATOR_DAILY_KEY, JSON.stringify({ [DAY]: { calls } }));
      await setupDaily();
      expect(photo()).toHaveAttribute("data-photo", DAY_ORDER[2]);
      expect(screen.getByText("Photo 3 of 6")).toBeInTheDocument();
      cleanup();

      const all = DAY_ORDER.map((id) => equatorCall(id, latBand(MAP[id].lat), MAP[id]));
      localStorage.setItem(EQUATOR_DAILY_KEY, JSON.stringify({ [DAY]: { calls: all } }));
      const game = gameFor(RECORDS);
      render(
        <Equator deck={game.deck} equator={MAP} loadRecords={game.loadRecords} daily now={now} />,
      );
      expect(
        await screen.findByRole("heading", { level: 1, name: "6 of 6 right" }),
      ).toBeInTheDocument();
      expect(screen.getAllByTestId("lat-row")).toHaveLength(6);
    });

    it("starts the day afresh when the kept calls aren't the day's", async () => {
      const forged = [equatorCall(DAY_ORDER[1], "high", MAP[DAY_ORDER[1]])];
      localStorage.setItem(EQUATOR_DAILY_KEY, JSON.stringify({ [DAY]: { calls: forged } }));
      await setupDaily();
      expect(photo()).toHaveAttribute("data-photo", DAY_ORDER[0]);
      expect(screen.getByText("Photo 1 of 6")).toBeInTheDocument();
    });
  });
});

describe("LatStrip", () => {
  afterEach(cleanup);

  it("lights the spot's band both sides of the equator and puts the photo and Atlas's pin where they lie", () => {
    // 40.0° N is mid-latitudes; Atlas's pin at 12.0° S is in the tropics.
    render(<LatStrip result={judgeEquator("p", "subtropics", { lat: 40, atlasLat: -12 })} />);
    const strip = screen.getByTestId("lat-strip");
    expect(strip).toHaveAttribute("aria-hidden", "true");
    const lit = [...strip.querySelectorAll("[data-band]")].filter((el) =>
      el.className.includes("bg-gold"),
    );
    expect(lit.map((el) => el.getAttribute("data-band"))).toEqual(["mid", "mid"]);
    // South Pole at 0%, equator at 50%: 40° N sits at 72.2%, 12° S at 43.3%.
    expect(parseFloat(screen.getByTestId("lat-strip-photo").style.left)).toBeCloseTo(72.22, 1);
    expect(parseFloat(screen.getByTestId("lat-strip-atlas").style.left)).toBeCloseTo(43.33, 1);
  });

  it("draws no Atlas mark when it never pinned the photo, and keeps a polar mark on the card", () => {
    render(<LatStrip result={judgeEquator("p", "high", { lat: -89, atlasLat: null })} />);
    expect(screen.queryByTestId("lat-strip-atlas")).toBeNull();
    expect(screen.getByTestId("lat-strip-photo").style.left).toBe("6%");
  });
});

describe("a friend's How far from the equator? challenge", () => {
  // The friend's six, in their order, with t1, m1 and s2 called right and the rest wrong: 3 of 6.
  const IDS = ["t1", "s1", "m1", "h1", "t2", "s2"];
  const FRIEND = "t1.s1.m1.h1.t2.s2_113342";
  const FRIEND_CALLS: LatBand[] = ["tropics", "tropics", "mid", "mid", "high", "subtropics"];
  const WORDS: Record<LatBand, string> = {
    tropics: "the tropics",
    subtropics: "the subtropics",
    mid: "the mid-latitudes",
    high: "the high latitudes",
  };

  afterEach(() => window.history.replaceState(null, "", "/"));

  function clipboard() {
    const box = { sent: "" };
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (t: string) => void (box.sent = t) },
      configurable: true,
    });
    return box;
  }

  async function linked(value: string) {
    window.history.replaceState(null, "", `/equator?challenge=${value}&x=1`);
    return setup();
  }

  it("deals the friend's six, shows their band once yours is in, and answers", async () => {
    await linked(FRIEND);
    expect(await screen.findByText("A friend's challenge: 3 of 6 to beat.")).toBeVisible();
    const mine: LatBand[] = [];
    for (let n = 0; n < EQUATOR_PHOTOS; n++) {
      await waitFor(() => expect(photo()).toHaveAttribute("data-photo", IDS[n]));
      await waitFor(() => expect(button("mid")).toBeEnabled());
      // Nothing of the friend's call shows before yours.
      expect(screen.queryByTestId("lat-friend")).toBeNull();
      const truth = latBand(MAP[IDS[n]].lat);
      // Right on the first four, wrong on the last two.
      const pick = n < 4 ? truth : wrongFor(truth);
      mine.push(pick);
      fireEvent.click(button(pick));
      const card = await screen.findByRole("region");
      const theirs = FRIEND_CALLS[n];
      const so = [true, false, true, false, false, true].slice(0, n + 1).filter(Boolean).length;
      expect(within(card).getByTestId("lat-friend")).toHaveTextContent(
        `Your friend called it ${WORDS[theirs]}${theirs === truth ? ", and got it." : ": wrong."} Your friend so far: ${so} of ${n + 1}.`,
      );
      expect(
        within(card).getByTestId("lat-band").querySelector(`[data-band='${theirs}']`),
      ).toHaveTextContent("Friend");
      fireEvent.click(
        within(card).getByRole("button", {
          name: n === EQUATOR_PHOTOS - 1 ? "See the results" : "Next photo",
        }),
      );
    }
    expect(await screen.findByRole("heading", { level: 1, name: "4 of 6" })).toBeInTheDocument();
    expect(screen.getByTestId("lat-challenge-line")).toHaveTextContent(
      "You beat your friend's 3 of 6 by 1.",
    );
    expect(screen.getAllByTestId("lat-row")[1]).toHaveTextContent("Friend: Tropics ✗");
    expect(screen.getAllByTestId("lat-row")[2]).toHaveTextContent("Friend: Mid-latitudes ✓");
    // A challenge's photos may have been seen, so it is played for the friend only.
    expect(localStorage.getItem(BEST_EQUATOR_KEY)).toBeNull();

    const box = clipboard();
    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(screen.getByText(/Challenge link copied/)).toBeInTheDocument());
    expect(box.sent.split("\n")).toEqual([
      "Whereabout · How far from the equator?: I called 4 of 6 right. Atlas got 4 of the 5 it pinned.",
      "That beats your 3. Your turn to read the sun.",
      `http://localhost:3000/equator?challenge=${IDS.join(".")}_${mine.map(keyOf).join("")}`,
    ]);

    // The head to head is drawn photo by photo, with no photo in it.
    const drawn = stubCanvas();
    fireEvent.click(screen.getByRole("button", { name: "Share head to head" }));
    expect(
      await screen.findByText("Head to head saved. Post it with the link, which is copied too."),
    ).toBeInTheDocument();
    expect(drawn.saved).toEqual(["whereabout-how-far-from-the-equator-head-to-head.png"]);
    expect(drawn.words).toEqual(
      expect.arrayContaining(["You won", "4 of 6", "3 of 6", "Photo 2", "✗ Tropics"]),
    );
    const all = drawn.words.join("\n");
    for (const id of IDS) expect(all).not.toContain(id);
    drawn.restore();

    // A fresh game leaves the link behind.
    fireEvent.click(screen.getByRole("button", { name: "Play a fresh game" }));
    await waitFor(() =>
      expect(screen.getByText("How far from the equator? Call the latitude.")).toBeVisible(),
    );
    expect(window.location.search).toBe("?x=1");
  });

  it("says when a link is cut short or its photos have gone, and deals a fresh game", async () => {
    await linked("t1.s1.m1_113");
    expect(await screen.findByText(/That challenge link was cut short/)).toBeVisible();
    expect(screen.getByText("How far from the equator? Call the latitude.")).toBeVisible();
    await waitFor(() => expect(photo()).toHaveAttribute("data-photo", ORDER[0]));
    expect(window.location.search).toBe("?x=1");
    cleanup();
    await linked("t1.s1.m1.h1.t2.gone_113342");
    expect(
      await screen.findByText(/That challenge's photos aren't in the game any more/),
    ).toBeVisible();
  });

  it("offers a challenge from the end of a whole free game", async () => {
    await setup();
    for (let n = 0; n < EQUATOR_PHOTOS; n++) {
      await waitFor(() => expect(photo()).toHaveAttribute("data-photo", ORDER[n]));
      await waitFor(() => expect(button("mid")).toBeEnabled());
      fireEvent.click(button(truthOf(n)));
      const card = await screen.findByRole("region");
      expect(within(card).queryByTestId("lat-friend")).toBeNull();
      fireEvent.click(
        within(card).getByRole("button", {
          name: n === EQUATOR_PHOTOS - 1 ? "See the results" : "Next photo",
        }),
      );
    }
    await screen.findByRole("heading", { level: 1, name: "6 of 6" });
    expect(screen.queryByRole("button", { name: "Share head to head" })).toBeNull();
    const box = clipboard();
    fireEvent.click(screen.getByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(box.sent).not.toBe(""));
    expect(box.sent.split("\n")[2]).toBe(
      `http://localhost:3000/?challenge=${ORDER.join(".")}_${ORDER.map((_, n) => keyOf(truthOf(n))).join("")}`,
    );
  });
});

describe("Equator practice", () => {
  // Two photos a band isn't enough for a practice game, so this deck has three in the tropics and
  // three in the subtropics.
  const PRACTICE_MAP: EquatorMap = {
    ...MAP,
    t3: { lat: 12, atlasLat: 14 },
    s3: { lat: -27, atlasLat: 2 },
  };
  const PRACTICE_RECORDS = [...RECORDS, record("t3", true), record("s3", true)];

  function practise() {
    const game = gameFor(PRACTICE_RECORDS);
    render(
      <Equator
        deck={game.deck}
        equator={PRACTICE_MAP}
        loadRecords={game.loadRecords}
        random={() => 0}
        practice
      />,
    );
  }

  it("says there's nothing to practise before a miss, with a way to play", async () => {
    practise();
    expect(
      await screen.findByRole("heading", { level: 1, name: "Nothing to practise yet" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Play How far from the equator?" })).toHaveAttribute(
      "href",
      "/equator",
    );
  });

  it("deals three from the band you miss and three from the one you call it, and keeps no best", async () => {
    // The subtropics, twice called the tropics.
    localStorage.setItem(
      LAT_CALLS_KEY,
      JSON.stringify([
        { truth: 1, pick: 0, atlas: null },
        { truth: 1, pick: 0, atlas: 1 },
      ]),
    );
    practise();
    await waitFor(() => expect(button("tropics")).toBeEnabled());
    expect(screen.getByText("Practice: the subtropics or the tropics?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute("href", "/equator");
    expect(screen.queryByText("Best")).toBeNull();
    const seen: LatBand[] = [];
    for (let n = 0; n < EQUATOR_PHOTOS; n++) {
      await waitFor(() => expect(button("tropics")).toBeEnabled());
      const id = photo().getAttribute("data-photo")!;
      const truth = latBand(PRACTICE_MAP[id].lat);
      seen.push(truth);
      fireEvent.click(button(truth));
      fireEvent.click(
        await screen.findByRole("button", {
          name: n === EQUATOR_PHOTOS - 1 ? "See the results" : "Next photo",
        }),
      );
    }
    expect(seen.filter((b) => b === "subtropics")).toHaveLength(3);
    expect(seen.filter((b) => b === "tropics")).toHaveLength(3);
    expect(await screen.findByRole("heading", { level: 1, name: "6 of 6" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "A practice game of photos from the subtropics and the tropics: it never counts as a best.",
      ),
    ).toBeInTheDocument();
    expect(localStorage.getItem(BEST_EQUATOR_KEY)).toBeNull();
    expect(screen.queryByRole("button", { name: "Challenge a friend" })).toBeNull();
    // Its calls still count toward your sense of latitude.
    expect(loadLatCalls()).toHaveLength(2 + EQUATOR_PHOTOS);
  });
});
