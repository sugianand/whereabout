import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { THINK_READ_KEY } from "@/lib/game/thinkRead";

import ThinkRead from "./ThinkRead";

beforeEach(() => localStorage.clear());

describe("How you read Atlas", () => {
  it("shows nothing until a photo has been guessed", () => {
    const { container } = render(<ThinkRead />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets your pins' distance from Atlas's beside Atlas's miss, overall and by continent", async () => {
    localStorage.setItem(
      THINK_READ_KEY,
      JSON.stringify({
        Europe: { photos: 3, youKm: 1500, missKm: 4500, nearer: 2 },
        Asia: { photos: 1, youKm: 4000, missKm: 1000, nearer: 0 },
      }),
    );
    render(<ThinkRead />);
    expect(await screen.findByRole("heading", { name: "How you read Atlas" })).toBeInTheDocument();
    expect(screen.getByTestId("think-read-line")).toHaveTextContent(
      "Over 4 photos your pins landed 1,375 km from Atlas's on average; Atlas's were 1,375 km from the real places. You read it nearer than the truth on 2.",
    );
    expect(screen.getByTestId("think-read-line")).toHaveTextContent(
      "Your pins and the right answer sit as near Atlas's guesses.",
    );
    const cards = screen.getAllByTestId("think-read-continent");
    expect(cards).toHaveLength(2);
    const europe = cards.find((c) => c.dataset.continent === "Europe")!;
    expect(europe).toHaveTextContent("3 photos, 2 read nearer");
    expect(within(europe).getByTestId("think-read-you")).toHaveTextContent("500 km");
    expect(within(europe).getByTestId("think-read-atlas")).toHaveTextContent("1,500 km");
    const asia = cards.find((c) => c.dataset.continent === "Asia")!;
    expect(asia).toHaveTextContent("1 photo, 0 read nearer");
    expect(within(asia).getByTestId("think-read-you")).toHaveTextContent("4,000 km");
    expect(screen.getByRole("link", { name: "Play Think like Atlas" })).toHaveAttribute(
      "href",
      "/think-like-atlas",
    );
    expect(screen.getByRole("link", { name: "Today's Think like Atlas" })).toHaveAttribute(
      "href",
      "/think-like-atlas/daily",
    );
  });
});
