import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { DAY_LEDGER_KEY } from "@/lib/game/dayLedger";

import AtlasMonths from "./AtlasMonths";

beforeEach(() => {
  window.localStorage.clear();
});

describe("AtlasMonths", () => {
  it("shows nothing until a day kept can be called against Atlas", () => {
    const { container } = render(<AtlasMonths />);
    expect(container).toBeEmptyDOMElement();
    window.localStorage.setItem(
      DAY_LEDGER_KEY,
      JSON.stringify({ "2026-12-01": { done: 2, of: 5, calls: {} } }),
    );
    const again = render(<AtlasMonths />);
    expect(again.container).toBeEmptyDOMElement();
  });

  it("lists the months kept, newest first, a month you won marked in gold", async () => {
    window.localStorage.setItem(
      DAY_LEDGER_KEY,
      JSON.stringify({
        "2026-11-03": { done: 5, of: 5, calls: { "further-north": "you" } },
        "2026-12-01": { done: 5, of: 5, calls: { "further-north": "atlas" } },
        "2026-12-02": { done: 3, of: 5, calls: { "which-way": "level" } },
        "2027-01-01": { done: 4, of: 5, calls: { "further-north": "you" } },
      }),
    );
    render(<AtlasMonths />);
    const list = await screen.findByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      "Won: January 2027: you took 1 day, Atlas took 0.",
      "December 2026: you took 0 days, Atlas took 1, 1 level.",
      "Won: November 2026: you took 1 day, Atlas took 0.",
    ]);
    expect(items.map((li) => li.dataset.won === "true")).toEqual([true, false, true]);
    expect(items[0].className).toContain("text-gold");
    expect(screen.getByRole("heading", { name: "Your months against Atlas" })).toBeInTheDocument();
    // Two months won by one day each: the newer one is named.
    expect(screen.getByTestId("atlas-best-month")).toHaveTextContent(
      "Your best month against Atlas: January 2027, 1 day to 0.",
    );
  });

  it("names no best month until a month was won", async () => {
    window.localStorage.setItem(
      DAY_LEDGER_KEY,
      JSON.stringify({ "2026-12-01": { done: 5, of: 5, calls: { "further-north": "atlas" } } }),
    );
    render(<AtlasMonths />);
    await screen.findByRole("list");
    expect(screen.queryByTestId("atlas-best-month")).not.toBeInTheDocument();
  });

  it("shows nothing when storage holds a broken ledger", () => {
    window.localStorage.setItem(DAY_LEDGER_KEY, "{not json");
    const { container } = render(<AtlasMonths />);
    expect(container).toBeEmptyDOMElement();
  });
});
