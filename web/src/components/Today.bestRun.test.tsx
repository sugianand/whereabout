import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ARCHIVE_DAYS, daysBefore } from "@/lib/game/dailyArchive";

// Each day's count set by hand, newest first, without finishing every game in its own storage.
let done: number[] = [];
// And who each day's called games went to, by the same index; none unless a test sets them.
let calls: Record<number, ("you" | "atlas" | "level")[]> = {};
const GAME_IDS = ["further-north", "odd-one-out", "which-way", "how-far"] as const;
vi.mock("@/lib/game/today", async (actual) => {
  const today = await actual<typeof import("@/lib/game/today")>();
  return {
    ...today,
    dayTallies: (day: string) =>
      Array.from({ length: ARCHIVE_DAYS }, (_, i) => ({
        day: daysBefore(day, i),
        done: done[i] ?? 0,
        of: 7,
        finished: [],
        versus: Object.fromEntries(
          (calls[i] ?? []).map((call, g) => [GAME_IDS[g], { you: 0, atlas: 0, unit: "", call }]),
        ),
      })),
  };
});

import Today from "./Today";

const at = () => new Date("2026-11-03T12:00:00Z");

beforeEach(() => {
  localStorage.clear();
  calls = {};
});

describe("Today's full days", () => {
  it("names the best run kept while the run now is shorter", async () => {
    done = [3, 7, 0, 7, 7, 7];
    render(<Today deckIds={["a"]} now={at} />);
    expect(await screen.findByTestId("full-day-streak")).toHaveTextContent(
      /^1 full day in a row\./,
    );
    expect(screen.getByTestId("full-day-best")).toHaveTextContent("Best run: 3 full days.");
  });

  it("draws a gold line under each day of the best run, and a tap says the day is in it", async () => {
    done = [3, 7, 0, 7, 7, 7];
    render(<Today deckIds={["a"]} now={at} />);
    await screen.findByTestId("full-day-best");
    const marked = ["2026-10-31", "2026-10-30", "2026-10-29"];
    for (const day of marked) {
      expect(screen.getByTestId(`day-${day}`)).toHaveAttribute("data-best", "true");
      expect(
        within(screen.getByTestId(`day-${day}`)).getByTestId("best-run-line"),
      ).toBeInTheDocument();
    }
    // Yesterday's run of one isn't the best, so it has no line.
    expect(screen.getByTestId("day-2026-11-02")).not.toHaveAttribute("data-best");
    expect(screen.getAllByTestId("best-run-line")).toHaveLength(3);
    fireEvent.click(screen.getByTestId("day-2026-10-30"));
    expect(screen.getByTestId("full-day-picked")).toHaveTextContent(
      "October 30: every game finished, in your best run",
    );
    fireEvent.click(screen.getByTestId("day-2026-11-02"));
    expect(screen.getByTestId("full-day-picked")).toHaveTextContent(
      /^November 2: every game finished$/,
    );
  });

  it("says in gold that a past day both full and taken from Atlas went as well as a day can", async () => {
    done = [7, 7, 7, 3];
    calls = { 0: ["you", "you"], 1: ["you", "atlas", "you"], 2: ["atlas"], 3: ["you"] };
    render(<Today deckIds={["a"]} now={at} />);
    await screen.findByTestId("full-day-streak");
    fireEvent.click(screen.getByTestId("day-2026-11-02"));
    expect(screen.getByTestId("full-day-crowned")).toHaveTextContent(
      "A full day, and taken from Atlas.",
    );
    // Full but lost to Atlas, taken but not full, or today while it lasts: no gold line.
    for (const day of ["2026-11-01", "2026-10-31", "2026-11-03"]) {
      fireEvent.click(screen.getByTestId(`day-${day}`));
      expect(screen.queryByTestId("full-day-crowned")).toBeNull();
    }
  });

  it("puts a tapped day's words away on Escape, or a tap outside the calendar", async () => {
    done = [3, 7, 0, 7];
    render(<Today deckIds={["a"]} now={at} />);
    await screen.findByTestId("full-day-streak");
    const words = screen.getByTestId("full-day-picked");
    fireEvent.click(screen.getByTestId("day-2026-11-02"));
    expect(words).toHaveTextContent("November 2: every game finished");
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(words).toBeEmptyDOMElement();
    expect(screen.getByTestId("day-2026-11-02")).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(screen.getByTestId("day-2026-10-31"));
    // A tap on the words themselves, or another key, leaves them.
    fireEvent.pointerDown(words);
    fireEvent.keyDown(document.body, { key: "a" });
    expect(words).toHaveTextContent("October 31: every game finished");
    fireEvent.pointerDown(screen.getByTestId("full-day-streak"));
    expect(words).toBeEmptyDOMElement();
  });

  it("offers a missed past day's Daily Five from the archive, and says the score of one played later", async () => {
    done = [0, 3, 2];
    localStorage.setItem("whereabout:daily-scores", JSON.stringify({ "2026-11-01": 18240 }));
    render(<Today deckIds={["a"]} now={at} />);
    await screen.findByTestId("full-day-streak");
    fireEvent.click(screen.getByTestId("day-2026-11-02"));
    const link = screen.getByTestId("full-day-make-up");
    expect(link).toHaveTextContent("Play November 2's Daily Five");
    expect(link).toHaveAttribute("href", "/?daily=2026-11-02");
    // Tapping the link is a tap inside the calendar, so it isn't put away first.
    fireEvent.pointerDown(link);
    expect(screen.getByTestId("full-day-make-up")).toBeInTheDocument();
    expect(screen.queryByTestId("full-day-played-later")).toBeNull();
    // Already played from the archive: its score instead of the button.
    fireEvent.click(screen.getByTestId("day-2026-11-01"));
    expect(screen.queryByTestId("full-day-make-up")).toBeNull();
    expect(screen.getByTestId("full-day-played-later")).toHaveTextContent(
      "Daily Five, played later: 18,240",
    );
    // Today's is played from its own card.
    fireEvent.click(screen.getByTestId("day-2026-11-03"));
    expect(screen.queryByTestId("full-day-make-up")).toBeNull();
    expect(screen.queryByTestId("full-day-played-later")).toBeNull();
  });

  it("opens the day named in the address already tapped, as an archived game leads back", async () => {
    done = [0, 3, 2];
    localStorage.setItem("whereabout:daily-scores", JSON.stringify({ "2026-11-01": 18240 }));
    window.history.replaceState(null, "", "/today?day=2026-11-01");
    try {
      render(<Today deckIds={["a"]} now={at} />);
      expect(await screen.findByTestId("full-day-played-later")).toHaveTextContent(
        "Daily Five, played later: 18,240",
      );
      expect(screen.getByTestId("day-2026-11-01")).toHaveAttribute("aria-pressed", "true");
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });

  it("ignores a day in the address that the calendar doesn't show", async () => {
    done = [0, 3, 2];
    window.history.replaceState(null, "", "/today?day=2020-01-01");
    try {
      render(<Today deckIds={["a"]} now={at} />);
      await screen.findByTestId("full-day-streak");
      expect(screen.getByTestId("full-day-picked")).toBeEmptyDOMElement();
    } finally {
      window.history.replaceState(null, "", "/");
    }
  });

  it("says nothing more while the run now is the best", async () => {
    done = [7, 7, 0, 7];
    render(<Today deckIds={["a"]} now={at} />);
    await screen.findByTestId("full-day-streak");
    expect(screen.queryByTestId("full-day-best")).toBeNull();
    expect(screen.queryAllByTestId("best-run-line")).toHaveLength(0);
  });

  it("says how yesterday went under the run", async () => {
    done = [0, 4];
    render(<Today deckIds={["a"]} now={at} />);
    expect(await screen.findByTestId("full-day-yesterday")).toHaveTextContent(
      "Yesterday: 4 of 7 played.",
    );
  });

  it("calls a finished yesterday a full day", async () => {
    done = [0, 7];
    render(<Today deckIds={["a"]} now={at} />);
    expect(await screen.findByTestId("full-day-yesterday")).toHaveTextContent(
      "Yesterday: a full day.",
    );
  });
});
