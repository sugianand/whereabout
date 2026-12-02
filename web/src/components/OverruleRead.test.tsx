import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { EMPTY_TALLY, OVERRULE_KEY } from "@/lib/game/secondOverrule";

import OverruleRead from "./OverruleRead";

beforeEach(() => localStorage.clear());

const moved = {
  ...EMPTY_TALLY,
  photos: 3,
  moved: 2,
  helped: 1,
  hurt: 1,
  keepPoints: 9000,
  movedPoints: 7000,
  movedAtlasPoints: 6000,
};
const kept = { ...EMPTY_TALLY, photos: 2, keepPoints: 8000 };

describe("When to overrule", () => {
  it("shows nothing until a photo has been answered", () => {
    const { container } = render(<OverruleRead />);
    expect(container).toBeEmptyDOMElement();
  });

  it("weighs moving pins against keeping them, by Atlas's sureness and by continent", async () => {
    localStorage.setItem(
      OVERRULE_KEY,
      JSON.stringify({
        bands: [kept, EMPTY_TALLY, moved],
        continents: { Europe: moved, Asia: kept },
      }),
    );
    render(<OverruleRead />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "When to overrule" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("overrule-line")).toHaveTextContent(
      "Over 5 photos you moved Atlas's pin 2 times and scored 18,000 points; keeping every one of its pins would have scored 17,000.Overruling Atlas has paid: 1,000 points up on keeping.",
    );

    // Only the bands played, least sure first.
    const bands = screen.getAllByTestId("overrule-band");
    expect(bands.map((b) => b.dataset.group)).toEqual(["low", "high"]);
    expect(bands[0]).toHaveTextContent("Low 2 photosunder 25% sureKept all 2.");
    expect(bands[0]).toHaveAttribute("data-paid", "");
    expect(bands[1]).toHaveTextContent(
      "Moved 2 of 3: 1 nearer, 1 further, +1,000 points on keeping.",
    );
    expect(bands[1]).toHaveAttribute("data-paid", "true");

    const continents = screen.getAllByTestId("overrule-continent");
    expect(continents.map((c) => c.dataset.group)).toEqual(["Asia", "Europe"]);
    expect(screen.getByRole("link", { name: "Play Second opinion" })).toHaveAttribute(
      "href",
      "/second-opinion",
    );
  });

  it("leaves out the verdict while every pin was kept", async () => {
    localStorage.setItem(
      OVERRULE_KEY,
      JSON.stringify({ bands: [EMPTY_TALLY, kept, EMPTY_TALLY], continents: {} }),
    );
    render(<OverruleRead />);
    expect(await screen.findByTestId("overrule-line")).toHaveTextContent(
      /^Over 2 photos you kept every one of Atlas's pins: 8,000 points\.$/,
    );
    expect(screen.queryByTestId("overrule-continent")).toBeNull();
  });
});
