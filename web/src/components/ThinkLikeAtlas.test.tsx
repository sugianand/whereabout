import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { seededShuffle } from "@/lib/game/daily";
import type { GameRecord } from "@/lib/game/deck";
import { BEST_THINK_KEY } from "@/lib/game/thinkAtlas";
import { dailyThinkOrder, loadThinkDay } from "@/lib/game/thinkDaily";
import { loadThinkRead, thinkReadTotal } from "@/lib/game/thinkRead";
import type { CatalogPhoto } from "@/lib/game/types";
import { haversineKm, scoreDistance } from "@/lib/geo";
import { gameFor } from "@/test/deck";
import { FakeMap, resetFakes } from "@/test/maplibre-mock";

import ThinkLikeAtlas from "./ThinkLikeAtlas";

vi.mock("maplibre-gl", async () => (await import("@/test/maplibre-mock")).maplibreMock);

// Each photo, where it was taken and where Atlas pinned it, thousands of kilometres off.
const PLACES: [string, string, number, number, number, number][] = [
  ["p1", "FR", 2.35, 48.86, -3.7, 40.42],
  ["p2", "JP", 139.69, 35.69, 126.98, 37.57],
  ["p3", "BR", -47.88, -15.79, -58.38, -34.6],
  ["p4", "AU", 151.21, -33.87, 174.76, -36.85],
  ["p5", "EG", 31.24, 30.04, 35.21, 31.77],
  ["p6", "CA", -75.7, 45.42, -99.13, 19.43],
];

function record([id, country, lng, lat, aLng, aLat]: (typeof PLACES)[number]): GameRecord {
  const photo: CatalogPhoto = {
    id,
    imageUrl: `https://upload.wikimedia.org/${id}.jpg`,
    lng,
    lat,
    place: `Somewhere ${id}`,
    country,
    credit: { author: "A. Photographer", license: "CC BY 4.0", sourceUrl: `https://c/${id}` },
  };
  return {
    photo,
    atlas: {
      lng: aLng,
      lat: aLat,
      confidence: 0.6,
      guessedPlace: `Elsewhere ${id}`,
      topCountries: [],
      clues: [],
    },
  };
}

const RECORDS = PLACES.map(record);
const IDS = RECORDS.map((r) => r.photo.id);
const byId = new Map(RECORDS.map((r) => [r.photo.id, r]));
// random() = 0 shuffles with seed 0.
const ORDER = seededShuffle(IDS, 0)
  .slice(0, 5)
  .map((id) => byId.get(id)!);

beforeEach(() => {
  resetFakes();
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia;
});

async function setup() {
  const game = gameFor(RECORDS);
  render(
    <ThinkLikeAtlas deck={game.deck} ids={IDS} loadRecords={game.loadRecords} random={() => 0} />,
  );
  await waitFor(() => expect(FakeMap.instances.length).toBeGreaterThan(0));
  const map = FakeMap.instances.at(-1)!;
  act(() => map.emit("load"));
  await screen.findByRole("button", { name: "Zoom in on the photo" });
  return map;
}

async function onPhoto(i: number) {
  await waitFor(() =>
    expect(document.querySelector("main")).toHaveAttribute("data-photo", ORDER[i]!.photo.id),
  );
}

describe("Think like Atlas", () => {
  it("asks where Atlas guessed, and needs a pin before a guess", async () => {
    await setup();
    expect(screen.getByText("Think like Atlas: photo 1 of 5")).toBeInTheDocument();
    expect(screen.getByText("Atlas got this one wrong. Where did it guess?")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tap the globe where Atlas guessed" }),
    ).toBeDisabled();
    fireEvent.keyDown(window, { key: "g" });
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("scores a pin on Atlas's guess 5,000 and shows what the right answer scores", async () => {
    const map = await setup();
    await onPhoto(0);
    const { atlas, photo } = ORDER[0]!;
    act(() => map.click(atlas!.lng, atlas!.lat));
    fireEvent.click(screen.getByRole("button", { name: "Guess: Atlas pinned it here" }));
    const card = await screen.findByRole("region");
    expect(within(card).getByRole("heading", { level: 2 })).toHaveTextContent("5,000 points");
    expect(within(card).getByTestId("think-verdict")).toHaveTextContent(
      "Nearer Atlas's guess than the right answer",
    );
    expect(card).toHaveTextContent(`Atlas guessed Elsewhere ${photo.id}. It was ${photo.place}.`);
    const answer = scoreDistance(haversineKm(photo, atlas!));
    expect(within(card).getByTestId("think-answer-line")).toHaveTextContent(
      `a pin on the right place scores ${answer.toLocaleString("en-US")}.`,
    );
    expect(screen.getByTestId("think-score")).toHaveTextContent("5,000");
    expect(screen.getByTestId("think-answer-score")).toHaveTextContent(
      answer.toLocaleString("en-US"),
    );
    expect(within(card).getByRole("button", { name: "Next photo" })).toHaveFocus();
  });

  it("scores a pin on the real place as the right answer would, and says so", async () => {
    const map = await setup();
    await onPhoto(0);
    const { photo } = ORDER[0]!;
    act(() => map.click(photo.lng, photo.lat));
    fireEvent.keyDown(window, { key: "g" });
    const card = await screen.findByRole("region");
    expect(within(card).getByTestId("think-verdict")).toHaveTextContent(
      "As near Atlas's guess as the right answer",
    );
  });

  it("plays five photos and keeps the best, then deals a fresh game", async () => {
    localStorage.setItem(BEST_THINK_KEY, "9000");
    const map = await setup();
    let answer = 0;
    for (let i = 0; i < 5; i++) {
      await onPhoto(i);
      const { atlas, photo } = ORDER[i]!;
      // Right on Atlas's pin for the first four; on the real place for the last.
      const at = i < 4 ? atlas! : photo;
      act(() => map.click(at.lng, at.lat));
      fireEvent.keyDown(window, { key: "g" });
      answer += scoreDistance(haversineKm(photo, atlas!));
      const card = await screen.findByRole("region");
      fireEvent.click(within(card).getByRole("button", { name: /Next photo|See your score/ }));
    }
    const total = 20000 + scoreDistance(haversineKm(ORDER[4]!.photo, ORDER[4]!.atlas!));
    const fmt = (n: number) => n.toLocaleString("en-US");
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      `${fmt(total)} points`,
    );
    expect(screen.getByText(/That's your new best!/)).toBeInTheDocument();
    expect(screen.getByTestId("think-final")).toHaveTextContent(
      `Pins on the right places would have scored ${fmt(answer)}.`,
    );
    expect(screen.getByTestId("think-final")).toHaveTextContent(
      "nearer Atlas's guess than the right answer on 4 of 5 photos",
    );
    expect(screen.getAllByTestId("think-row")).toHaveLength(5);
    expect(localStorage.getItem(BEST_THINK_KEY)).toBe(String(total));
    // Every guess counted once toward how you read Atlas, four of them nearer than the truth.
    expect(thinkReadTotal(loadThinkRead())).toMatchObject({ photos: 5, nearer: 4 });

    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    expect(await screen.findByText("Think like Atlas: photo 1 of 5")).toBeInTheDocument();
    expect(screen.getByText(fmt(total), { selector: "dd" })).toBeInTheDocument();
  });
});

function useClipboard() {
  const sent = { text: "" };
  Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async (t: string) => void (sent.text = t) },
    configurable: true,
  });
  return sent;
}

describe("today's Think like Atlas", () => {
  const DAY = "2026-12-01";
  const now = () => new Date(`${DAY}T12:00:00Z`);
  const today = dailyThinkOrder(IDS, DAY).map((id) => byId.get(id)!);
  const shownId = () => document.querySelector("main")!.getAttribute("data-photo");

  async function setupDay(remount = false) {
    const game = gameFor(RECORDS);
    const seen = FakeMap.instances.length;
    render(
      <ThinkLikeAtlas deck={game.deck} ids={IDS} loadRecords={game.loadRecords} daily now={now} />,
    );
    if (remount) await waitFor(() => expect(FakeMap.instances.length).toBeGreaterThan(seen));
    else await waitFor(() => expect(FakeMap.instances.length).toBeGreaterThan(0));
    const map = FakeMap.instances.at(-1)!;
    act(() => map.emit("load"));
    await screen.findByRole("button", { name: "Zoom in on the photo" });
    return map;
  }

  it("deals the day's photos and picks up after a reload at the next photo", async () => {
    const map = await setupDay();
    await waitFor(() => expect(shownId()).toBe(today[0]!.photo.id));
    expect(screen.getByText("Think like Atlas, today: photo 1 of 5")).toBeInTheDocument();
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute(
      "href",
      "/think-like-atlas",
    );
    // Kept the moment the guess is made, before its answer is read.
    const { atlas } = today[0]!;
    act(() => map.click(atlas!.lng, atlas!.lat));
    fireEvent.keyDown(window, { key: "g" });
    await screen.findByRole("region");
    expect(loadThinkDay(DAY)?.results).toMatchObject([{ id: today[0]!.photo.id, score: 5000 }]);

    cleanup();
    await setupDay(true);
    await waitFor(() => expect(shownId()).toBe(today[1]!.photo.id));
    expect(screen.getByText("Think like Atlas, today: photo 2 of 5")).toBeInTheDocument();
    expect(screen.getByTestId("think-score")).toHaveTextContent("5,000");
    // A reload doesn't count the kept guess again toward how you read Atlas.
    expect(thinkReadTotal(loadThinkRead()).photos).toBe(1);
  });

  it("ends in the day's result with a share of squares, never dealt again, the free best untouched", async () => {
    const sent = useClipboard();
    window.history.replaceState(null, "", "/think-like-atlas/daily");
    const map = await setupDay();
    for (const [i, { photo, atlas }] of today.entries()) {
      await waitFor(() => expect(shownId()).toBe(photo.id));
      act(() => map.click(atlas!.lng, atlas!.lat));
      fireEvent.keyDown(window, { key: "g" });
      const card = await screen.findByRole("region");
      fireEvent.click(
        within(card).getByRole("button", { name: i === 4 ? "See your score" : "Next photo" }),
      );
    }
    expect(
      await screen.findByRole("heading", { level: 1, name: "25,000 points" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/on 5 of 5 photos\. The next game is dealt/)).toBeInTheDocument();
    const share = screen.getByRole("button", { name: "Share today's game" });
    expect(share).toHaveFocus();
    expect(screen.getAllByTestId("think-row")).toHaveLength(5);
    expect(localStorage.getItem(BEST_THINK_KEY)).toBeNull();

    fireEvent.click(share);
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines.slice(0, 3)).toEqual([
      `Whereabout · Think like Atlas · ${DAY}`,
      "🧠 25,000 of 25,000 · read Atlas on 5 of 5",
      "🟩🟩🟩🟩🟩",
    ]);
    for (const { photo, atlas } of today) {
      expect(sent.text).not.toContain(photo.place);
      expect(sent.text).not.toContain(atlas!.guessedPlace!);
    }

    cleanup();
    const game = gameFor(RECORDS);
    render(
      <ThinkLikeAtlas deck={game.deck} ids={IDS} loadRecords={game.loadRecords} daily now={now} />,
    );
    expect(await screen.findByRole("heading", { name: "25,000 points" })).toBeInTheDocument();
    expect(screen.queryByRole("application")).toBeNull();
  });
});

describe("a Think like Atlas challenge", () => {
  // The friend played p6, p1, p2, p3 and p4 in that order, right on Atlas's pin on the first four
  // and 100 km from it on the last.
  const LINKED = ["p6", "p1", "p2", "p3", "p4"].map((id) => byId.get(id)!);
  const FRIEND = "p6.p1.p2.p3.p4_0.0.0.0.1000";
  const THEIRS = 20000 + scoreDistance(100);
  const fmt = (n: number) => n.toLocaleString("en-US");

  afterEach(() => window.history.replaceState(null, "", "/"));

  const shownId = () => document.querySelector("main")!.getAttribute("data-photo");

  it("deals the friend's five, shows their pin once you've guessed, and sends yours back", async () => {
    const sent = useClipboard();
    window.history.replaceState(null, "", `/think-like-atlas?challenge=${FRIEND}`);
    const map = await setup();
    expect(screen.getByTestId("think-challenge")).toHaveTextContent(
      `A friend's challenge: ${fmt(THEIRS)} to beat`,
    );
    expect(screen.queryByText("Best")).toBeNull();
    for (const [i, { photo, atlas }] of LINKED.entries()) {
      await waitFor(() => expect(shownId()).toBe(photo.id));
      expect(screen.getByTestId("think-friend-score")).toHaveTextContent(
        ["0", "5,000", "10,000", "15,000", "20,000"][i]!,
      );
      act(() => map.click(atlas!.lng, atlas!.lat));
      fireEvent.keyDown(window, { key: "g" });
      const card = await screen.findByRole("region");
      expect(within(card).getByTestId("think-friend")).toHaveTextContent(
        i < 4
          ? "Friend: 0 m from Atlas's pin, 5,000 points."
          : `Friend: 100 km from Atlas's pin, ${fmt(scoreDistance(100))} points.`,
      );
      fireEvent.click(within(card).getByRole("button", { name: /Next photo|See your score/ }));
    }
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("25,000 points");
    expect(screen.getByTestId("think-challenge-line")).toHaveTextContent(
      `You beat your friend's ${fmt(THEIRS)} by ${fmt(25000 - THEIRS)}.`,
    );
    expect(screen.getAllByTestId("think-row")[4]).toHaveTextContent(
      "Friend: 100 km from Atlas's pin",
    );
    // A challenge's photos were picked by someone who had seen them: never a best.
    expect(localStorage.getItem(BEST_THINK_KEY)).toBeNull();
    expect(screen.queryByText(/new best/)).toBeNull();
    expect(screen.getByRole("button", { name: "Share head to head" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    expect(sent.text.split("\n")).toEqual([
      "Whereabout · Think like Atlas: 25,000 points reading where Atlas went wrong.",
      `That beats your ${fmt(THEIRS)}. Your turn to read it.`,
      "http://localhost:3000/think-like-atlas?challenge=p6.p1.p2.p3.p4_0.0.0.0.0",
    ]);
    for (const { photo, atlas } of LINKED) {
      expect(sent.text).not.toContain(photo.place);
      expect(sent.text).not.toContain(atlas!.guessedPlace!);
    }

    fireEvent.click(screen.getByRole("button", { name: "Play a fresh game" }));
    await waitFor(() => expect(screen.queryByTestId("think-challenge")).toBeNull());
    expect(window.location.search).toBe("");
  });

  it.each([
    ["p6.p1.p2.p3_1.2.3.4", "That challenge link was cut short, so here's a fresh game instead."],
    [
      "p6.p1.p2.p3.zz_1.2.3.4.5",
      "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
    ],
  ])("sets the link %s aside for a fresh game", async (value, notice) => {
    window.history.replaceState(null, "", `/think-like-atlas?challenge=${value}`);
    await setup();
    expect(await screen.findByText(notice)).toBeInTheDocument();
    expect(screen.queryByTestId("think-challenge")).toBeNull();
    expect(window.location.search).toBe("");
    await waitFor(() => expect(shownId()).toBe(ORDER[0]!.photo.id));
  });

  it("offers a whole free game to a friend", async () => {
    const sent = useClipboard();
    const map = await setup();
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(shownId()).toBe(ORDER[i]!.photo.id));
      const { atlas } = ORDER[i]!;
      act(() => map.click(atlas!.lng, atlas!.lat));
      fireEvent.keyDown(window, { key: "g" });
      const card = await screen.findByRole("region");
      expect(within(card).queryByTestId("think-friend")).toBeNull();
      fireEvent.click(within(card).getByRole("button", { name: /Next photo|See your score/ }));
    }
    fireEvent.click(await screen.findByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    expect(sent.text).toContain(`?challenge=${ORDER.map((r) => r.photo.id).join(".")}_0.0.0.0.0`);
    expect(screen.queryByRole("button", { name: "Share head to head" })).toBeNull();
  });
});
