import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TodayGame } from "@/lib/game/today";

// How many of the day's games are kept as finished, without playing through each game's storage.
let finished = 0;
vi.mock("@/lib/game/today", async (actual) => {
  const today = await actual<typeof import("@/lib/game/today")>();
  return {
    ...today,
    todayGames: (...args: Parameters<typeof today.todayGames>) =>
      today
        .todayGames(...args)
        .map((g, i): TodayGame => ({ ...g, status: i < finished ? "done" : "new", line: "" })),
  };
});

import TodayLink from "./TodayLink";

beforeEach(() => localStorage.clear());

describe("TodayLink", () => {
  it("is gold and says so once every game of the day is played", async () => {
    finished = 1000;
    render(<TodayLink compact />);
    const card = await screen.findByRole("link", { name: /a full day/ });
    expect(card).toHaveTextContent(/^TodayAll \d+ played, a full day:/);
    expect(card).toHaveAttribute("data-full", "true");
    expect(card).toHaveClass("border-gold", "bg-gold/10");
    expect(screen.queryByTestId("menu-today-pick")).toBeNull();
  });

  it("stays plain while a game is still to play", async () => {
    finished = 2;
    render(<TodayLink compact />);
    const card = await screen.findByRole("link", { name: /^Today2 of \d+ played:/ });
    expect(card).toHaveAttribute("data-full", "false");
    expect(card).toHaveClass("border-gold/40");
    expect(card).not.toHaveClass("bg-gold/10");
  });

  it("marks Today's own card gold on Today too", async () => {
    finished = 1000;
    const { container } = render(<TodayLink compact current />);
    await screen.findByText(/a full day/);
    const card = container.querySelector("[aria-current=page]")!;
    expect(card).toHaveAttribute("data-full", "true");
    expect(card).toHaveClass("border-gold");
  });
});
