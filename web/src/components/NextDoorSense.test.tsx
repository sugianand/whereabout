import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { NEXT_DOOR_ROUNDS_KEY } from "@/lib/game/nextDoorSense";

import NextDoorSense from "./NextDoorSense";

beforeEach(() => localStorage.clear());

const round = (near: number, pick: number, atlas: number | null, away = [false, false, false]) => ({
  near,
  answer: 0,
  away,
  pick,
  atlas,
});
const keep = (rounds: unknown[]) =>
  localStorage.setItem(NEXT_DOOR_ROUNDS_KEY, JSON.stringify(rounds));

describe("Your sense of distance", () => {
  it("shows nothing until a round has been tapped", () => {
    const { container } = render(<NextDoorSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing for junk storage", () => {
    localStorage.setItem(NEXT_DOOR_ROUNDS_KEY, JSON.stringify([{ near: "far" }, 3]));
    const { container } = render(<NextDoorSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets your finds by distance beside Atlas's, and the decoys from elsewhere", async () => {
    keep([
      round(120, 0, 0),
      round(250, 1, 0, [false, true, false]),
      round(1400, 0, 2),
      round(2000, 2, null),
    ]);
    render(<NextDoorSense />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Your sense of distance" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("next-door-sense-line")).toHaveTextContent(
      "Over 4 rounds you found the neighbour 2 times (50%); Atlas found it 2 of the 3 it played (67%).On the 3 rounds you both played you found 2 to Atlas's 2: level with Atlas.",
    );
    const bands = within(
      screen.getByRole("list", { name: "By how far the neighbour was" }),
    ).getAllByRole("listitem");
    // No round had a neighbour 300 to 1,000 km off, so that band isn't shown.
    expect(bands.map((li) => li.dataset.band)).toEqual(["near", "far"]);
    expect(bands[0]).toHaveTextContent("Under 300 kmYou 1 of 2 (50%), Atlas 2 of 2 (100%).");
    expect(bands[1]).toHaveTextContent("Over 1,000 kmYou 1 of 2 (50%), Atlas 0 of 1 (0%).");
    expect(screen.getByTestId("next-door-sense-decoys")).toHaveTextContent(
      "In 1 round with a photo from another continent, it drew your tap once; it never drew Atlas's tap.",
    );
    expect(screen.getByRole("link", { name: "Play Next door" })).toHaveAttribute(
      "href",
      "/next-door",
    );
  });

  it("names the bands in miles for a player who reads miles", async () => {
    localStorage.setItem("whereabout:units", "mi");
    keep([round(500, 0, 0)]);
    render(<NextDoorSense />);
    const band = await screen.findByTestId("next-door-band");
    expect(band).toHaveTextContent("186 to 621 mi");
    expect(screen.queryByTestId("next-door-sense-decoys")).toBeNull();
  });
});
