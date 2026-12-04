import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { BORDERS_KEY, EMPTY_BORDERS } from "@/lib/game/sameBorders";

import BordersRead from "./BordersRead";

beforeEach(() => localStorage.clear());

const same = { pairs: 4, right: 3, atlasPlayed: 4, atlasRight: 4, rightWhereAtlas: 3 };
const different = { pairs: 4, right: 4, atlasPlayed: 3, atlasRight: 1, rightWhereAtlas: 3 };

describe("Where borders blur", () => {
  it("shows nothing until a pair has been called", () => {
    const { container } = render(<BordersRead />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets you beside Atlas, by kind of pair and by continent", async () => {
    localStorage.setItem(
      BORDERS_KEY,
      JSON.stringify({
        same,
        different,
        continents: { Europe: same, Asia: different },
      }),
    );
    render(<BordersRead />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Where borders blur" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("borders-line")).toHaveTextContent(
      "Over 8 pairs you called 7 right (88%); Atlas called 5 of the 7 it played right (71%).On the 7 pairs you both played you called 6 right to Atlas's 5: you see borders Atlas misses.",
    );

    const kinds = screen.getAllByTestId("borders-kind");
    expect(kinds.map((k) => k.dataset.group)).toEqual(["same", "different"]);
    expect(kinds[0]).toHaveTextContent(
      "One country 4 pairsboth photos from the same countryYou 3 of 4 right, Atlas 4 of 4.Took one country for two: you once, Atlas never.",
    );
    expect(kinds[0]).toHaveAttribute("data-lead", "atlas");
    expect(kinds[1]).toHaveTextContent(
      "Took two neighbours for one country: you never, Atlas 2 times.",
    );
    expect(kinds[1]).toHaveAttribute("data-lead", "you");

    const continents = screen.getAllByTestId("borders-continent");
    expect(continents.map((c) => c.dataset.group)).toEqual(["Asia", "Europe"]);
    expect(screen.getByRole("link", { name: "Play Same country?" })).toHaveAttribute(
      "href",
      "/same-country",
    );
  });

  it("leaves out a kind not played, and the verdict while Atlas sat every pair out", async () => {
    localStorage.setItem(
      BORDERS_KEY,
      JSON.stringify({
        same: { ...EMPTY_BORDERS, pairs: 2, right: 1 },
        different: EMPTY_BORDERS,
        continents: {},
      }),
    );
    render(<BordersRead />);
    expect(await screen.findByTestId("borders-line")).toHaveTextContent(
      /^Over 2 pairs you called 1 right \(50%\); Atlas sat them all out\.$/,
    );
    expect(screen.getAllByTestId("borders-kind")).toHaveLength(1);
    expect(screen.queryByTestId("borders-continent")).toBeNull();
  });
});
