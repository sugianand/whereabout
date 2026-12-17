import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GameRecord } from "@/lib/game/deck";
import {
  BEST_SEA_KEY,
  SEA_BANDS,
  SEA_PHOTOS,
  dealSea,
  seaBand,
  type SeaBand,
  type SeaMap,
} from "@/lib/game/toTheSea";
import type { CatalogPhoto } from "@/lib/game/types";
import { UNITS_KEY } from "@/lib/units";
import { SEA_CALLS_KEY, loadSeaCalls } from "@/lib/game/seaSense";
import { SEA_DAILY_KEY, dailySeaOrder, loadSeaDay, seaCall } from "@/lib/game/seaDaily";
import { stubCanvas } from "@/test/canvas";
import { gameFor } from "@/test/deck";

import ToTheSea from "./ToTheSea";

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

// Two photos in each band; Atlas's pin is right on some, wrong on others, and missing on one.
const SEA: SeaMap = {
  c1: { km: 2, atlasKm: 3.5 },
  c2: { km: 0.4, atlasKm: 640 },
  n1: { km: 42, atlasKm: 1.2 },
  n2: { km: 70, atlasKm: 55 },
  i1: { km: 250, atlasKm: 180 },
  i2: { km: 160, atlasKm: null },
  f1: { km: 1200, atlasKm: 900 },
  f2: { km: 820, atlasKm: 30 },
};
const RECORDS = Object.keys(SEA).map((id) => record(id, SEA[id].atlasKm !== null));
// random() = 0 deals from seed 0.
const ORDER = dealSea(SEA, 0);
const truthOf = (n: number) => seaBand(SEA[ORDER[n]].km);
const wrongFor = (b: SeaBand): SeaBand => (b === "coast" ? "far" : "coast");
const keyOf = (b: SeaBand) => String(SEA_BANDS.indexOf(b) + 1);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

async function setup(sea: SeaMap = SEA, seed = 0) {
  const game = gameFor(RECORDS);
  const loadRecords = vi.fn(game.loadRecords);
  render(
    <ToTheSea deck={game.deck} sea={sea} loadRecords={loadRecords} random={() => seed / 2 ** 32} />,
  );
  await waitFor(() => expect(button("inland")).toBeEnabled());
  return { loadRecords };
}

const button = (band: SeaBand) => screen.getByTestId(`sea-${keyOf(band)}`);
const photo = () => screen.getByTestId("sea-photo");
const score = () => screen.getByText("Score").nextElementSibling;

describe("ToTheSea", () => {
  it("deals six photos, with four bands from the coast inland, showing nothing before a call", async () => {
    expect(ORDER).toHaveLength(SEA_PHOTOS);
    const { loadRecords } = await setup();
    const group = screen.getByRole("group", { name: "How far from the sea" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual([
      "On the coast under 10 km",
      "Near the sea 10 to 100 km",
      "Inland 100 to 500 km",
      "Far inland over 500 km",
    ]);
    expect(photo()).toHaveAttribute("data-photo", ORDER[0]);
    expect(screen.getByText("Photo 1 of 6")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Today's game" })).toHaveAttribute(
      "href",
      "/to-the-sea/daily",
    );
    expect(screen.queryByText(/Place /)).toBeNull();
    expect(screen.queryByText(/from the sea:/)).toBeNull();
    // The photo on screen and the next one are all that's fetched.
    expect(loadRecords.mock.calls.flat(2)).toEqual(ORDER.slice(0, 2));
  });

  it("reveals the distance on the band, with your call and Atlas's pin", async () => {
    await setup();
    const truth = truthOf(0);
    const wrong = wrongFor(truth);
    fireEvent.click(button(wrong));
    const card = await screen.findByRole("region");
    expect(within(card).getByRole("heading")).toHaveTextContent("Wrong");
    expect(card).toHaveTextContent("from the sea:");
    expect(card).toHaveTextContent(`Place ${ORDER[0]} · to the nearest coast`);
    const band = within(card).getByTestId("sea-band");
    expect(band.querySelector("[aria-current='location']")).toHaveAttribute("data-band", truth);
    expect(band.querySelector(`[data-band='${wrong}']`)).toHaveTextContent("You");
    const atlasKm = SEA[ORDER[0]].atlasKm;
    if (atlasKm !== null) {
      expect(band.querySelector(`[data-band='${seaBand(atlasKm)}']`)).toHaveTextContent("Atlas");
      expect(card).toHaveTextContent("Atlas's pin is");
    }
    expect(score()).toHaveTextContent("0");
    // The bands are gone until the next photo, and Enter moves on.
    expect(screen.queryByRole("group", { name: "How far from the sea" })).toBeNull();
    expect(within(card).getByRole("button", { name: "Next photo" })).toHaveFocus();
  });

  it("keeps each call once for your sense of the sea on Your map", async () => {
    await setup();
    const truth = truthOf(0);
    fireEvent.click(button(wrongFor(truth)));
    await screen.findByRole("region");
    const atlasKm = SEA[ORDER[0]].atlasKm;
    const index = (b: SeaBand) => SEA_BANDS.indexOf(b);
    expect(loadSeaCalls()).toEqual([
      {
        truth: index(truth),
        pick: index(wrongFor(truth)),
        atlas: atlasKm === null ? null : index(seaBand(atlasKm)),
      },
    ]);
    // A stray key on the answer card makes no second call.
    fireEvent.keyDown(window, { key: "1" });
    expect(loadSeaCalls()).toHaveLength(1);
  });

  it("plays six photos by key, against Atlas, and keeps the best whole game", async () => {
    await setup();
    for (let n = 0; n < SEA_PHOTOS; n++) {
      await waitFor(() => expect(photo()).toHaveAttribute("data-photo", ORDER[n]));
      await waitFor(() => expect(button("inland")).toBeEnabled());
      const pick = n < 4 ? truthOf(n) : wrongFor(truthOf(n));
      fireEvent.keyDown(window, { key: keyOf(pick) });
      const card = await screen.findByRole("region");
      expect(within(card).getByRole("heading")).toHaveTextContent(n < 4 ? "Correct" : "Wrong");
      // No best is kept until the game is whole.
      if (n < SEA_PHOTOS - 1) expect(localStorage.getItem(BEST_SEA_KEY)).toBeNull();
      fireEvent.click(
        within(card).getByRole("button", {
          name: n === SEA_PHOTOS - 1 ? "See the results" : "Next photo",
        }),
      );
    }
    expect(await screen.findByRole("heading", { level: 1, name: "4 of 6" })).toBeInTheDocument();
    expect(screen.getAllByTestId("sea-row")).toHaveLength(SEA_PHOTOS);
    expect(screen.getByText("That's your new best!")).toBeInTheDocument();
    expect(localStorage.getItem(BEST_SEA_KEY)).toBe("4");
    const pinned = ORDER.filter((id) => SEA[id].atlasKm !== null);
    const atlasRight = pinned.filter((id) => seaBand(SEA[id].atlasKm!) === seaBand(SEA[id].km));
    const verdict =
      atlasRight.length > 4
        ? `Atlas wins ${atlasRight.length} to 4.`
        : atlasRight.length < 4
          ? `You beat Atlas 4 to ${atlasRight.length}.`
          : "You and Atlas tie on 4.";
    expect(
      screen.getByText(`${verdict} Atlas pinned ${pinned.length} of the 6 photos.`),
    ).toBeInTheDocument();

    // A worse game keeps the best.
    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    await waitFor(() => expect(button("inland")).toBeEnabled());
    expect(screen.getByText("Best").nextElementSibling).toHaveTextContent("4");
  });

  it("says when Atlas never pinned the photo", async () => {
    let seed = 0;
    while (dealSea(SEA, seed)[0] !== "i2") seed++;
    await setup(SEA, seed);
    fireEvent.click(button("inland"));
    const card = await screen.findByRole("region");
    expect(card).toHaveTextContent("Correct");
    expect(card).toHaveTextContent("160 km from the sea: inland.");
    expect(card).toHaveTextContent("Atlas never pinned this photo: no point for it.");
    expect(card).toHaveTextContent("Atlas this game: 0 of 0.");
  });

  it("gives the bands and distances in miles for a player who reads miles", async () => {
    localStorage.setItem(UNITS_KEY, "mi");
    let seed = 0;
    while (dealSea(SEA, seed)[0] !== "f1") seed++;
    await setup(SEA, seed);
    expect(button("far")).toHaveTextContent("Far inland over 311 mi");
    fireEvent.click(button("far"));
    const card = await screen.findByRole("region");
    expect(card).toHaveTextContent("746 mi from the sea: far inland.");
    expect(card).toHaveTextContent("Atlas's pin is 559 mi from the sea, far inland, and got it.");
  });

  it("says so when there are too few photos to deal", async () => {
    const game = gameFor(RECORDS);
    render(<ToTheSea deck={game.deck} sea={{ c1: SEA.c1 }} loadRecords={game.loadRecords} />);
    expect(await screen.findByText("No photos to play yet")).toBeInTheDocument();
  });
});

describe("today's ToTheSea", () => {
  const DAY = "2026-12-10";
  const now = () => new Date(`${DAY}T15:00:00Z`);
  const DAY_ORDER = dailySeaOrder(SEA, DAY);
  const dayTruth = (n: number) => seaBand(SEA[DAY_ORDER[n]].km);

  async function setupDaily() {
    const game = gameFor(RECORDS);
    const loadRecords = vi.fn(game.loadRecords);
    render(
      <ToTheSea
        deck={game.deck}
        sea={SEA}
        loadRecords={loadRecords}
        daily
        now={now}
        random={() => 0}
      />,
    );
    return { loadRecords };
  }

  it("deals the day's photos, keeps each call as it's made, and picks up after a reload", async () => {
    await setupDaily();
    await waitFor(() => expect(button("inland")).toBeEnabled());
    expect(photo()).toHaveAttribute("data-photo", DAY_ORDER[0]);
    expect(screen.getByText("Today's How far to the sea?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute("href", "/to-the-sea");
    expect(screen.queryByText("Best")).toBeNull();
    fireEvent.click(button(wrongFor(dayTruth(0))));
    expect(loadSeaDay(DAY)).toEqual({
      calls: [seaCall(DAY_ORDER[0], wrongFor(dayTruth(0)), SEA[DAY_ORDER[0]])],
    });
    cleanup();

    // Back again: the first call stands and play goes on at the second photo.
    await setupDaily();
    await waitFor(() => expect(button("inland")).toBeEnabled());
    expect(photo()).toHaveAttribute("data-photo", DAY_ORDER[1]);
    expect(screen.getByText("Photo 2 of 6")).toBeInTheDocument();
    expect(score()).toHaveTextContent("0");
    for (let n = 1; n < SEA_PHOTOS; n++) {
      await waitFor(() => expect(photo()).toHaveAttribute("data-photo", DAY_ORDER[n]));
      await waitFor(() => expect(button("inland")).toBeEnabled());
      fireEvent.keyDown(window, { key: keyOf(dayTruth(n)) });
      fireEvent.click(
        await screen.findByRole("button", {
          name: n === SEA_PHOTOS - 1 ? "See the results" : "Next photo",
        }),
      );
    }
    expect(
      await screen.findByRole("heading", { level: 1, name: `${SEA_PHOTOS - 1} of 6 right` }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/How far to the sea\? · today's game · December 10/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share today's game" })).toHaveFocus();
    expect(screen.getAllByTestId("sea-row")).toHaveLength(SEA_PHOTOS);
    expect(localStorage.getItem(BEST_SEA_KEY)).toBe(null);
    cleanup();

    // A finished day shows its result, naming its places once their records are in.
    await setupDaily();
    expect(
      await screen.findByRole("heading", { level: 1, name: `${SEA_PHOTOS - 1} of 6 right` }),
    ).toBeInTheDocument();
    expect(await screen.findByText(`Place ${DAY_ORDER[0]}`)).toBeInTheDocument();
  });

  it("starts the day afresh when a kept distance isn't the page's", async () => {
    const id = DAY_ORDER[0];
    const forged = { ...seaCall(id, "far", SEA[id]), km: 900 };
    localStorage.setItem(SEA_DAILY_KEY, JSON.stringify({ [DAY]: { calls: [forged] } }));
    await setupDaily();
    await waitFor(() => expect(button("inland")).toBeEnabled());
    expect(photo()).toHaveAttribute("data-photo", id);
    expect(screen.getByText("Photo 1 of 6")).toBeInTheDocument();
  });
});

describe("a friend's How far to the sea? challenge", () => {
  // The friend's six, in their order, with c1, i1 and n2 called right and the rest wrong: 3 of 6.
  const IDS = ["c1", "n1", "i1", "f1", "c2", "n2"];
  const FRIEND = "c1.n1.i1.f1.c2.n2_113342";
  const FRIEND_CALLS: SeaBand[] = ["coast", "coast", "inland", "inland", "far", "near"];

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
    window.history.replaceState(null, "", `/to-the-sea?challenge=${value}&x=1`);
    return setup();
  }

  it("deals the friend's six, shows their band once yours is in, and answers", async () => {
    await linked(FRIEND);
    expect(screen.getByText("A friend's challenge: 3 of 6 to beat.")).toBeVisible();
    const mine: SeaBand[] = [];
    for (let n = 0; n < SEA_PHOTOS; n++) {
      await waitFor(() => expect(photo()).toHaveAttribute("data-photo", IDS[n]));
      await waitFor(() => expect(button("inland")).toBeEnabled());
      // Nothing of the friend's call shows before yours.
      expect(screen.queryByTestId("sea-friend")).toBeNull();
      const truth = seaBand(SEA[IDS[n]].km);
      // Right on the first four, wrong on the last two.
      const pick = n < 4 ? truth : wrongFor(truth);
      mine.push(pick);
      fireEvent.click(button(pick));
      const card = await screen.findByRole("region");
      const theirs = FRIEND_CALLS[n];
      const so = [true, false, true, false, false, true].slice(0, n + 1).filter(Boolean).length;
      expect(within(card).getByTestId("sea-friend")).toHaveTextContent(
        `Your friend called it ${theirs === "coast" ? "on the coast" : theirs === "near" ? "near the sea" : theirs === "far" ? "far inland" : "inland"}${theirs === truth ? ", and got it." : ": wrong."} Your friend so far: ${so} of ${n + 1}.`,
      );
      expect(
        within(card).getByTestId("sea-band").querySelector(`[data-band='${theirs}']`),
      ).toHaveTextContent("Friend");
      fireEvent.click(
        within(card).getByRole("button", {
          name: n === SEA_PHOTOS - 1 ? "See the results" : "Next photo",
        }),
      );
    }
    expect(await screen.findByRole("heading", { level: 1, name: "4 of 6" })).toBeInTheDocument();
    expect(screen.getByTestId("sea-challenge-line")).toHaveTextContent(
      "You beat your friend's 3 of 6 by 1.",
    );
    expect(screen.getAllByTestId("sea-row")[1]).toHaveTextContent("Friend: On the coast ✗");
    expect(screen.getAllByTestId("sea-row")[2]).toHaveTextContent("Friend: Inland ✓");
    // A challenge's photos may have been seen, so it is played for the friend only.
    expect(localStorage.getItem(BEST_SEA_KEY)).toBeNull();

    const box = clipboard();
    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(screen.getByText(/Challenge link copied/)).toBeInTheDocument());
    expect(box.sent.split("\n")).toEqual([
      "Whereabout · How far to the sea?: I called 4 of 6 right. Atlas got 4 of the 6 it pinned.",
      "That beats your 3. Your turn to find the coast.",
      `http://localhost:3000/to-the-sea?challenge=${IDS.join(".")}_${mine.map(keyOf).join("")}`,
    ]);

    // The head to head is drawn photo by photo, with no photo in it.
    const drawn = stubCanvas();
    fireEvent.click(screen.getByRole("button", { name: "Share head to head" }));
    expect(
      await screen.findByText("Head to head saved. Post it with the link, which is copied too."),
    ).toBeInTheDocument();
    expect(drawn.saved).toEqual(["whereabout-how-far-to-the-sea-head-to-head.png"]);
    expect(drawn.words).toEqual(
      expect.arrayContaining(["You won", "4 of 6", "3 of 6", "Photo 2", "✗ On the coast"]),
    );
    const all = drawn.words.join("\n");
    for (const id of IDS) expect(all).not.toContain(id);
    drawn.restore();

    // A fresh game leaves the link behind.
    fireEvent.click(screen.getByRole("button", { name: "Play a fresh game" }));
    await waitFor(() =>
      expect(screen.getByText("How far to the sea? Call the distance.")).toBeVisible(),
    );
    expect(window.location.search).toBe("?x=1");
  });

  it("says when a link is cut short or its photos have gone, and deals a fresh game", async () => {
    await linked("c1.n1.i1_113");
    expect(screen.getByText(/That challenge link was cut short/)).toBeVisible();
    expect(screen.getByText("How far to the sea? Call the distance.")).toBeVisible();
    expect(photo()).toHaveAttribute("data-photo", ORDER[0]);
    expect(window.location.search).toBe("?x=1");
    cleanup();
    await linked("c1.n1.i1.f1.c2.gone_113342");
    expect(screen.getByText(/That challenge's photos aren't in the game any more/)).toBeVisible();
  });

  it("offers a challenge from the end of a whole free game", async () => {
    await setup();
    for (let n = 0; n < SEA_PHOTOS; n++) {
      await waitFor(() => expect(photo()).toHaveAttribute("data-photo", ORDER[n]));
      await waitFor(() => expect(button("inland")).toBeEnabled());
      fireEvent.click(button(truthOf(n)));
      const card = await screen.findByRole("region");
      expect(within(card).queryByTestId("sea-friend")).toBeNull();
      fireEvent.click(
        within(card).getByRole("button", {
          name: n === SEA_PHOTOS - 1 ? "See the results" : "Next photo",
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

describe("ToTheSea practice", () => {
  // Two photos a band isn't enough for a practice game, so this deck has three on the coast and
  // three near the sea.
  const PRACTICE_SEA: SeaMap = {
    ...SEA,
    c3: { km: 5, atlasKm: 6 },
    n3: { km: 30, atlasKm: 2 },
  };
  const PRACTICE_RECORDS = [...RECORDS, record("c3", true), record("n3", true)];

  function practise() {
    const game = gameFor(PRACTICE_RECORDS);
    render(
      <ToTheSea
        deck={game.deck}
        sea={PRACTICE_SEA}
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
    expect(screen.getByRole("link", { name: "Play How far to the sea?" })).toHaveAttribute(
      "href",
      "/to-the-sea",
    );
  });

  it("deals three from the band you miss and three from the one you call it, and keeps no best", async () => {
    // Near the sea, twice called the coast.
    localStorage.setItem(
      SEA_CALLS_KEY,
      JSON.stringify([
        { truth: 1, pick: 0, atlas: null },
        { truth: 1, pick: 0, atlas: 1 },
      ]),
    );
    practise();
    await waitFor(() => expect(button("coast")).toBeEnabled());
    expect(screen.getByText("Practice: near the sea or on the coast?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute("href", "/to-the-sea");
    expect(screen.queryByText("Best")).toBeNull();
    const seen: SeaBand[] = [];
    for (let n = 0; n < SEA_PHOTOS; n++) {
      await waitFor(() => expect(button("coast")).toBeEnabled());
      const id = photo().getAttribute("data-photo")!;
      const truth = seaBand(PRACTICE_SEA[id].km);
      seen.push(truth);
      fireEvent.click(button(truth));
      fireEvent.click(
        await screen.findByRole("button", {
          name: n === SEA_PHOTOS - 1 ? "See the results" : "Next photo",
        }),
      );
    }
    expect(seen.filter((b) => b === "near")).toHaveLength(3);
    expect(seen.filter((b) => b === "coast")).toHaveLength(3);
    expect(await screen.findByRole("heading", { level: 1, name: "6 of 6" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "A practice game of photos near the sea and on the coast: it never counts as a best.",
      ),
    ).toBeInTheDocument();
    expect(localStorage.getItem(BEST_SEA_KEY)).toBeNull();
    expect(screen.queryByRole("button", { name: "Challenge a friend" })).toBeNull();
    // Its calls still count toward your sense of the sea.
    expect(loadSeaCalls()).toHaveLength(2 + SEA_PHOTOS);
  });
});
