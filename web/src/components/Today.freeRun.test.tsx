import { render, screen } from "@testing-library/react";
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
  it("offers a quick game's free run in place of Pick one for me", async () => {
    status = "done";
    render(<Today deckIds={["a", "b"]} now={at} random={() => 0} />);
    const run = await screen.findByRole("link", { name: "Free run: Further North" });
    expect(run).toHaveAttribute("href", "/further-north");
    expect(screen.queryByRole("link", { name: "Pick one for me" })).toBeNull();
    expect(screen.getByTestId("today-standing")).toHaveTextContent(/^All \d+ played/);
  });

  it("offers no free run while a game is still to play", async () => {
    status = "new";
    render(<Today deckIds={["a", "b"]} now={at} random={() => 0} />);
    expect(await screen.findByRole("link", { name: "Pick one for me" })).toBeInTheDocument();
    expect(screen.queryByTestId("today-free-run")).toBeNull();
  });
});
