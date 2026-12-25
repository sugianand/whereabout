import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TodayGame } from "@/lib/game/today";

// Every game kept as finished, without playing through each game's own storage.
let status: TodayGame["status"] = "done";
vi.mock("@/lib/game/today", async (actual) => {
  const today = await actual<typeof import("@/lib/game/today")>();
  return {
    ...today,
    todayGames: (...args: Parameters<typeof today.todayGames>) =>
      today.todayGames(...args).map((g) => ({ ...g, status, line: g.line ?? "" })),
  };
});

import Today from "./Today";

const at = () => new Date("2026-12-20T12:00:00Z");

beforeEach(() => localStorage.clear());

describe("Today, once every game is played", () => {
  it("offers a quick game's free run in place of a daily game", async () => {
    status = "done";
    render(<Today deckIds={["a", "b"]} now={at} random={() => 0} />);
    const run = await screen.findByRole("link", { name: "Free run: Further North" });
    expect(run).toHaveAttribute("href", "/further-north");
    expect(screen.queryByTestId("today-pick")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Pick another" }));
    expect(screen.getByTestId("today-free-run")).not.toHaveAttribute("href", "/further-north");
    expect(screen.getByTestId("today-standing")).toHaveTextContent(/^All \d+ played/);
    const bar = screen.getByRole("meter", { name: "Today's games finished" });
    expect(bar.firstElementChild).toHaveClass("bg-gold");
    expect(bar.firstElementChild).toHaveStyle({ width: "100%" });
    expect(document.title).toMatch(/^Today · all \d+ played — Whereabout$/);
  });

  it("marks the full day once, on the first visit that finds it so", async () => {
    status = "done";
    const first = render(<Today deckIds={["a", "b"]} now={at} random={() => 0} />);
    const note = await screen.findByTestId("today-full-day");
    expect(note).toHaveTextContent("Full day");
    expect(note).toHaveTextContent("Every game played today.");
    first.unmount();
    render(<Today deckIds={["a", "b"]} now={at} random={() => 0} />);
    await screen.findByTestId("today-free-run");
    expect(screen.queryByTestId("today-full-day")).toBeNull();
  });

  it("offers no free run while a game is still to play", async () => {
    status = "new";
    render(<Today deckIds={["a", "b"]} now={at} random={() => 0} />);
    expect(await screen.findByTestId("today-pick")).toBeInTheDocument();
    expect(screen.queryByTestId("today-free-run")).toBeNull();
    expect(screen.queryByTestId("today-full-day")).toBeNull();
  });
});
