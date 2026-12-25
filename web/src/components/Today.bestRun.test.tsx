import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ARCHIVE_DAYS, daysBefore } from "@/lib/game/dailyArchive";

// Each day's count set by hand, newest first, without finishing every game in its own storage.
let done: number[] = [];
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
        versus: {},
      })),
  };
});

import Today from "./Today";

const at = () => new Date("2026-11-03T12:00:00Z");

beforeEach(() => localStorage.clear());

describe("Today's full days", () => {
  it("names the best run kept while the run now is shorter", async () => {
    done = [3, 7, 0, 7, 7, 7];
    render(<Today deckIds={["a"]} now={at} />);
    expect(await screen.findByTestId("full-day-streak")).toHaveTextContent(
      /^1 full day in a row\./,
    );
    expect(screen.getByTestId("full-day-best")).toHaveTextContent("Best run: 3 full days.");
  });

  it("says nothing more while the run now is the best", async () => {
    done = [7, 7, 0, 7];
    render(<Today deckIds={["a"]} now={at} />);
    await screen.findByTestId("full-day-streak");
    expect(screen.queryByTestId("full-day-best")).toBeNull();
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
