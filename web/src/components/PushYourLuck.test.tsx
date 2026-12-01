import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { continentOf } from "@/lib/continents";
import { bundledById, bundledLuckIds } from "@/lib/game/bundled";
import { seededShuffle } from "@/lib/game/daily";
import { encodeLuckChallenge } from "@/lib/game/luckChallenge";
import { loadLuckStops } from "@/lib/game/luckStops";
import { dailyLuckOrder, loadLuckDay } from "@/lib/game/luckDaily";
import { BEST_LUCK_KEY, BEST_LUCK_PAID_KEY, LUCK_PHOTOS } from "@/lib/game/pushLuck";
import { bundledGame } from "@/test/deck";
import { FakeMap, resetFakes } from "@/test/maplibre-mock";

import PushYourLuck, { LUCK_CHALLENGE_NOTICE, luckOptions } from "./PushYourLuck";

vi.mock("maplibre-gl", async () => (await import("@/test/maplibre-mock")).maplibreMock);

// random() = 0 deals with seed 0.
const ORDER = seededShuffle([...bundledLuckIds], 0)
  .slice(0, LUCK_PHOTOS)
  .map((id) => bundledById.get(id)!);

beforeEach(() => {
  resetFakes();
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia;
});

async function setup() {
  const { container } = render(
    <PushYourLuck
      deck={bundledGame.deck}
      ids={bundledLuckIds}
      loadRecords={bundledGame.loadRecords}
      random={() => 0}
    />,
  );
  const main = () => container.querySelector("main")!;
  return { main };
}

/** Wait for photo `i`'s continents. */
async function onPhoto(i: number) {
  await waitFor(() =>
    expect(document.querySelector("main")).toHaveAttribute("data-photo", ORDER[i]!.photo.id),
  );
  await waitFor(() => expect(screen.getByTestId("luck-continent-1")).toBeEnabled());
}

const continentButton = (i: number) =>
  document.querySelector<HTMLButtonElement>(
    `[data-continent="${continentOf(ORDER[i]!.photo.country)}"]`,
  )!;
const countryButton = (i: number) =>
  document.querySelector<HTMLButtonElement>(`[data-country="${ORDER[i]!.photo.country}"]`)!;

describe("PushYourLuck", () => {
  it("offers the continents, then the country with a bank, and banks the pot", async () => {
    const { main } = await setup();
    await onPhoto(0);
    const offered = screen
      .getAllByTestId(/^luck-continent-/)
      .map((b) => b.getAttribute("data-continent"));
    expect(offered).toEqual([
      "Africa",
      "Asia",
      "Europe",
      "North America",
      "South America",
      "Oceania",
    ]);
    expect(screen.queryByRole("button", { name: /^Bank/ })).toBeNull();
    expect(screen.getByTestId("luck-pot")).toHaveTextContent("0");

    fireEvent.click(continentButton(0));
    expect(main()).toHaveAttribute("data-step", "2");
    expect(screen.getByTestId("luck-pot")).toHaveTextContent("1,000");
    const names = screen.getAllByTestId(/^luck-option-/).map((b) => b.getAttribute("data-country"));
    expect(names).toHaveLength(4);
    expect(names).toContain(ORDER[0]!.photo.country);

    fireEvent.click(screen.getByRole("button", { name: "Bank 1,000" }));
    const card = await screen.findByRole("region");
    expect(within(card).getByRole("heading", { level: 2 })).toHaveTextContent("Banked 1,000");
    expect(within(card).getByText(`It was ${ORDER[0]!.photo.place}.`)).toBeInTheDocument();
    expect(screen.getByTestId("luck-atlas")).toHaveTextContent(/^Atlas said /);
    expect(screen.getByTestId("luck-score")).toHaveTextContent("1,000");
    expect(within(card).getByRole("button", { name: "Next photo" })).toHaveFocus();
  });

  it("loses the pot on a wrong continent", async () => {
    await setup();
    await onPhoto(0);
    const wrong = screen.getAllByTestId(/^luck-continent-/).find((b) => b !== continentButton(0))!;
    fireEvent.click(wrong);
    expect(await screen.findByRole("heading", { level: 2 })).toHaveTextContent(
      "Lost the pot: wrong continent",
    );
    expect(screen.getByTestId("luck-score")).toHaveTextContent("0");
  });

  it("goes all the way to a pin on the real place for the whole pot and the pin's points", async () => {
    const { main } = await setup();
    await onPhoto(0);
    fireEvent.click(continentButton(0));
    fireEvent.click(countryButton(0));
    expect(main()).toHaveAttribute("data-step", "3");
    expect(screen.getByTestId("luck-pot")).toHaveTextContent("3,000");
    await waitFor(() => expect(FakeMap.instances.length).toBeGreaterThan(0));
    const map = FakeMap.instances.at(-1)!;
    act(() => map.emit("load"));
    const { lng, lat } = ORDER[0]!.photo;
    act(() => map.click(lng, lat));
    fireEvent.keyDown(window, { key: "g" });
    expect(await screen.findByRole("heading", { level: 2 })).toHaveTextContent(
      "+8,000: your pin was 0 m away",
    );
    expect(screen.getByTestId("luck-score")).toHaveTextContent("8,000");
  });

  it("keeps a whole game that pinned every photo's real place as five paid all the way", async () => {
    await setup();
    for (let i = 0; i < LUCK_PHOTOS; i++) {
      await onPhoto(i);
      fireEvent.click(continentButton(i));
      fireEvent.click(countryButton(i));
      await waitFor(() => expect(FakeMap.instances.length).toBeGreaterThan(0));
      const map = FakeMap.instances.at(-1)!;
      act(() => map.emit("load"));
      const { lng, lat } = ORDER[i]!.photo;
      act(() => map.click(lng, lat));
      fireEvent.keyDown(window, { key: "g" });
      const card = await screen.findByRole("region");
      expect(within(card).getByRole("heading", { level: 2 })).toHaveTextContent(/^\+8,000/);
      fireEvent.click(
        within(card).getByRole("button", { name: i === 4 ? "See the result" : "Next photo" }),
      );
    }
    expect(
      await screen.findByRole("heading", { level: 1, name: "40,000 points" }),
    ).toBeInTheDocument();
    expect(localStorage.getItem(BEST_LUCK_PAID_KEY)).toBe("5");
  });

  it("plays five photos by keyboard, banking each country, to an end and a best", async () => {
    await setup();
    for (let i = 0; i < LUCK_PHOTOS; i++) {
      await onPhoto(i);
      const c = Number(continentButton(i).getAttribute("aria-keyshortcuts"));
      act(() => {
        fireEvent.keyDown(window, { key: String(c) });
      });
      const n = Number(countryButton(i).getAttribute("aria-keyshortcuts"));
      act(() => {
        fireEvent.keyDown(window, { key: String(n) });
      });
      await waitFor(() => expect(FakeMap.instances.length).toBeGreaterThan(0));
      act(() => {
        fireEvent.keyDown(window, { key: "b" });
      });
      const card = await screen.findByRole("region");
      expect(within(card).getByRole("heading", { level: 2 })).toHaveTextContent("Banked 3,000");
      fireEvent.click(
        within(card).getByRole("button", { name: i === 4 ? "See the result" : "Next photo" }),
      );
    }
    expect(
      await screen.findByRole("heading", { level: 1, name: "15,000 points" }),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId("luck-row")).toHaveLength(5);
    expect(screen.getByTestId("luck-final")).toHaveTextContent("That's your new best!");
    expect(localStorage.getItem(BEST_LUCK_KEY)).toBe("15000");
    // Banked every time, so no photo went all the way.
    expect(localStorage.getItem(BEST_LUCK_PAID_KEY)).toBeNull();
    // Every photo counted once toward when to stop on Your map, each taken on to the country.
    expect(loadLuckStops().you).toMatchObject({
      photos: 5,
      toCountry: 5,
      countryRight: 5,
      toPin: 0,
    });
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

describe("today's Push your luck", () => {
  const DAY = "2026-12-03";
  const now = () => new Date(`${DAY}T12:00:00Z`);
  const today = dailyLuckOrder(bundledLuckIds, DAY).map((id) => bundledById.get(id)!);

  function setupDay() {
    render(
      <PushYourLuck
        deck={bundledGame.deck}
        ids={bundledLuckIds}
        loadRecords={bundledGame.loadRecords}
        daily
        now={now}
      />,
    );
  }

  async function onDay(i: number) {
    await waitFor(() =>
      expect(document.querySelector("main")).toHaveAttribute("data-photo", today[i]!.photo.id),
    );
    await waitFor(() => expect(screen.getByTestId("luck-continent-1")).toBeEnabled());
  }

  const bankContinent = (i: number) => {
    fireEvent.click(
      document.querySelector(`[data-continent="${continentOf(today[i]!.photo.country)}"]`)!,
    );
    fireEvent.click(screen.getByRole("button", { name: "Bank 1,000" }));
  };

  it("deals the day's photos and picks up after a reload at the next one", async () => {
    setupDay();
    await onDay(0);
    expect(screen.getByText("Push your luck, today: photo 1 of 5")).toBeInTheDocument();
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute(
      "href",
      "/push-your-luck",
    );
    bankContinent(0);
    await screen.findByRole("region");
    expect(loadLuckDay(DAY)?.results).toMatchObject([
      { id: today[0]!.photo.id, play: { went: 1, right: true }, points: 1000 },
    ]);

    cleanup();
    setupDay();
    await onDay(1);
    expect(screen.getByText("Push your luck, today: photo 2 of 5")).toBeInTheDocument();
    expect(screen.getByTestId("luck-score")).toHaveTextContent("1,000");
  });

  it("ends in the day's result with a share of squares, never dealt again, the free best untouched", async () => {
    const sent = useClipboard();
    setupDay();
    for (let i = 0; i < LUCK_PHOTOS; i++) {
      await onDay(i);
      bankContinent(i);
      const card = await screen.findByRole("region");
      fireEvent.click(
        within(card).getByRole("button", { name: i === 4 ? "See the result" : "Next photo" }),
      );
    }
    expect(
      await screen.findByRole("heading", { level: 1, name: "5,000 points" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/You took 0 of 5 all the way\. The next game is dealt/),
    ).toBeInTheDocument();
    const share = screen.getByRole("button", { name: "Share today's game" });
    expect(share).toHaveFocus();
    expect(screen.getAllByTestId("luck-row")).toHaveLength(5);
    expect(localStorage.getItem(BEST_LUCK_KEY)).toBeNull();

    fireEvent.click(share);
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[0]).toBe(`Whereabout · Push your luck · ${DAY}`);
    expect(lines[1]).toMatch(/^🎰 5,000 of 40,000 · Atlas [\d,]+$/);
    expect(lines.slice(2, 4)).toEqual(["All the way on 0 of 5", "🟧🟧🟧🟧🟧"]);
    for (const { photo } of today) expect(sent.text).not.toContain(photo.place);

    cleanup();
    setupDay();
    expect(
      await screen.findByRole("heading", { level: 1, name: "5,000 points" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("luck-continent-1")).toBeNull();
  });
});

describe("a Push your luck challenge", () => {
  const FRIEND_SEED = 987654321;
  const LINKED = seededShuffle([...bundledLuckIds], 7)
    .slice(0, LUCK_PHOTOS)
    .map((id) => bundledById.get(id)!);
  // The friend banked the continent on every photo but the last, where they lost the pot.
  const VALUE = encodeLuckChallenge({
    seed: FRIEND_SEED,
    ids: LINKED.map((r) => r.photo.id),
    plays: [1, 1, 1, 1, 0].map((r) => ({ went: 1 as const, right: r === 1, km: null })),
  });

  afterEach(() => window.history.replaceState(null, "", "/"));

  it("deals the friend's photos and names, shows their run once you've finished, and sends yours back", async () => {
    const sent = useClipboard();
    window.history.replaceState(null, "", `/push-your-luck?challenge=${VALUE}`);
    await setup();
    for (const [i, record] of LINKED.entries()) {
      await waitFor(() =>
        expect(document.querySelector("main")).toHaveAttribute("data-photo", record.photo.id),
      );
      await waitFor(() => expect(screen.getByTestId("luck-continent-1")).toBeEnabled());
      if (i === 0) {
        expect(screen.getByTestId("luck-challenge")).toHaveTextContent(
          "A friend's challenge: 4,000 to beat",
        );
        expect(screen.queryByText("Best")).toBeNull();
      }
      fireEvent.click(
        document.querySelector(`[data-continent="${continentOf(record.photo.country)}"]`)!,
      );
      // The same four names the friend saw, from their seed.
      expect(
        screen.getAllByTestId(/^luck-option-/).map((b) => b.getAttribute("data-country")),
      ).toEqual(
        luckOptions(
          record.photo.country,
          bundledGame.deck.countryPool,
          FRIEND_SEED,
          record.photo.id,
        ),
      );
      expect(screen.queryByTestId("luck-friend")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Bank 1,000" }));
      expect(await screen.findByTestId("luck-friend")).toHaveTextContent(
        i === 4 ? "Friend: lost the pot at the continent." : "Friend: banked 1,000.",
      );
      fireEvent.click(
        screen.getByRole("button", { name: i === 4 ? "See the result" : "Next photo" }),
      );
    }
    expect(await screen.findByTestId("luck-challenge-line")).toHaveTextContent(
      "You beat your friend's 4,000 by 1,000.",
    );
    expect(screen.queryByText("That's your new best!")).toBeNull();
    expect(localStorage.getItem(BEST_LUCK_KEY)).toBeNull();
    expect(screen.getByRole("button", { name: "Share head to head" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[1]).toBe("That beats your 4,000. Your turn to push it.");
    expect(lines[2]).toBe(
      `http://localhost:3000/push-your-luck?challenge=${VALUE.replace("1r.1r.1r.1r.1w", "1r.1r.1r.1r.1r")}`,
    );
  });

  it("sets a broken link aside for a fresh game, saying why", async () => {
    window.history.replaceState(null, "", "/push-your-luck?challenge=nope");
    await setup();
    expect(await screen.findByText(LUCK_CHALLENGE_NOTICE.malformed)).toBeInTheDocument();
    expect(screen.queryByTestId("luck-challenge")).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("offers a challenge from a whole free game", async () => {
    const sent = useClipboard();
    await setup();
    for (let i = 0; i < LUCK_PHOTOS; i++) {
      await onPhoto(i);
      fireEvent.click(continentButton(i));
      fireEvent.click(screen.getByRole("button", { name: "Bank 1,000" }));
      fireEvent.click(
        await screen.findByRole("button", { name: i === 4 ? "See the result" : "Next photo" }),
      );
    }
    fireEvent.click(await screen.findByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    expect(sent.text).toContain(
      `?challenge=0_${ORDER.map((r) => r.photo.id).join(".")}_1r.1r.1r.1r.1r`,
    );
  });
});
