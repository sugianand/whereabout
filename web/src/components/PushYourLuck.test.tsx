import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { continentOf } from "@/lib/continents";
import { bundledById, bundledLuckIds } from "@/lib/game/bundled";
import { seededShuffle } from "@/lib/game/daily";
import { BEST_LUCK_KEY, LUCK_PHOTOS } from "@/lib/game/pushLuck";
import { bundledGame } from "@/test/deck";
import { FakeMap, resetFakes } from "@/test/maplibre-mock";

import PushYourLuck from "./PushYourLuck";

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
  });
});
