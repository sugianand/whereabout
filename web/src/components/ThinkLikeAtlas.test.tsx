import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { seededShuffle } from "@/lib/game/daily";
import type { GameRecord } from "@/lib/game/deck";
import { BEST_THINK_KEY } from "@/lib/game/thinkAtlas";
import { dailyThinkOrder, loadThinkDay } from "@/lib/game/thinkDaily";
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
