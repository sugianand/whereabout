import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { PBP_CALLS_KEY } from "@/lib/game/pbpCalls";

import PbpCalls from "./PbpCalls";

beforeEach(() => localStorage.clear());

describe("How early you call it", () => {
  it("shows nothing until a country has been named", () => {
    const { container } = render(<PbpCalls />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets your calls beside Atlas's by photos out, overall and by continent", async () => {
    localStorage.setItem(
      PBP_CALLS_KEY,
      JSON.stringify({
        Europe: {
          you: { calls: [2, 1, 0, 0], right: [1, 1, 0, 0] },
          atlas: { calls: [1, 1, 0, 1], right: [1, 1, 0, 1] },
        },
        Asia: {
          you: { calls: [0, 0, 1, 0], right: [0, 0, 1, 0] },
          atlas: { calls: [0, 0, 0, 0], right: [0, 0, 0, 0] },
        },
      }),
    );
    render(<PbpCalls />);
    expect(
      await screen.findByRole("heading", { name: "How early you call it" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("pbp-calls-line")).toHaveTextContent(
      "Over 4 countries you named them after 1.8 photos on average and were right on 3 (75%); Atlas, pooling its reads, named 3 after 2.3 photos and was right on 3 (100%).",
    );
    // You: 4 + 3 + 2 over 4 countries; Atlas: 4 + 3 + 1 over 3.
    expect(screen.getByTestId("pbp-calls-line")).toHaveTextContent(
      "Atlas's pooled calls score more a country than yours.",
    );
    const rows = screen.getAllByTestId("pbp-calls-row");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent("1 photo1 of 2 right (50%)1 of 1 right (100%)");
    expect(rows[2]).toHaveTextContent("3 photos1 of 1 right (100%)–");
    expect(rows[3]).toHaveTextContent("4 photos–1 of 1 right (100%)");

    const cards = screen.getAllByTestId("pbp-calls-continent");
    expect(cards.map((c) => c.dataset.continent)).toEqual(["Asia", "Europe"]);
    expect(within(cards[0]!).getByText("none played")).toBeInTheDocument();
    expect(cards[1]).toHaveTextContent("You: 3 named after 1.3 photos, 67% right");
    expect(screen.getByRole("link", { name: "Today's Photo by photo" })).toHaveAttribute(
      "href",
      "/photo-by-photo/daily",
    );
  });
});
