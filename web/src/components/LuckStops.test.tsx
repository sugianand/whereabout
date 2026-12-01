import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { LUCK_STOPS_KEY } from "@/lib/game/luckStops";

import LuckStops from "./LuckStops";

beforeEach(() => localStorage.clear());

const side = (over: Record<string, number>) => ({
  photos: 0,
  continentRight: 0,
  toCountry: 0,
  countryRight: 0,
  countryPoints: 0,
  toPin: 0,
  pinKept: 0,
  pinPoints: 0,
  ...over,
});

describe("When to stop", () => {
  it("shows nothing until a photo has ended", () => {
    const { container } = render(<LuckStops />);
    expect(container).toBeEmptyDOMElement();
  });

  it("weighs going on against banking at each step, yours beside Atlas's", async () => {
    localStorage.setItem(
      LUCK_STOPS_KEY,
      JSON.stringify({
        you: side({
          photos: 4,
          continentRight: 3,
          toCountry: 2,
          countryRight: 1,
          countryPoints: 3000,
        }),
        atlas: side({
          photos: 4,
          continentRight: 4,
          toCountry: 1,
          countryRight: 1,
          countryPoints: 7000,
          toPin: 1,
          pinKept: 1,
          pinPoints: 7000,
        }),
      }),
    );
    render(<LuckStops />);
    expect(await screen.findByRole("heading", { name: "When to stop" })).toBeInTheDocument();
    expect(screen.getByTestId("luck-stops-line")).toHaveTextContent(
      "Over 4 photos you kept 4,000 points; Atlas kept 10,000 over 4 photos.",
    );
    expect(screen.getByTestId("luck-stops-continents")).toHaveTextContent(
      "You named 3 of 4 continents right (75%); Atlas 4 of 4 continents right (100%).",
    );
    const you = screen.getByTestId("luck-stops-country-you");
    expect(you).toHaveTextContent(
      "Went on 2 of 3 times, right on 1 (50%): 3,000 points where banking would have paid 2,000.",
    );
    expect(you).toHaveAttribute("data-paid", "true");
    expect(screen.getByTestId("luck-stops-country-atlas")).toHaveTextContent(
      "Went on 1 of 4 times, right on 1 (100%): 7,000 points where banking would have paid 1,000.",
    );
    expect(screen.getByTestId("luck-stops-pin-you")).toHaveTextContent("Always banked (1 chance).");
    expect(screen.getByTestId("luck-stops-pin-atlas")).toHaveAttribute("data-paid", "true");
    expect(screen.getByRole("link", { name: "Today's Push your luck" })).toHaveAttribute(
      "href",
      "/push-your-luck/daily",
    );
  });
});
