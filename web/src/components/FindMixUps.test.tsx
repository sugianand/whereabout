import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { FIND_ROUNDS_KEY } from "@/lib/game/findMixUps";

import FindMixUps from "./FindMixUps";

beforeEach(() => localStorage.clear());

const IBERIA = ["ES", "PT", "FR", "IT"];
const round = (country: string, pick: number, atlas: number | null, countries = IBERIA) => ({
  country,
  countries,
  pick,
  atlas,
});
const keep = (rounds: unknown[]) => localStorage.setItem(FIND_ROUNDS_KEY, JSON.stringify(rounds));

describe("Who you mistake for whom", () => {
  it("shows nothing until a round has been tapped", () => {
    const { container } = render(<FindMixUps />);
    expect(container).toBeEmptyDOMElement();
  });

  it("lists your mistakes beside Atlas's, and how often each country was found", async () => {
    keep([
      round("PT", 0, 0),
      round("PT", 0, 1),
      round("PT", 1, null),
      round("ES", 2, 1),
      round("ES", 0, 1),
    ]);
    render(<FindMixUps />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Who you mistake for whom" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("find-mix-ups-line")).toHaveTextContent(
      "Over 5 rounds you found 2 (40%); Atlas found 1 of the 4 it played (25%).On the 4 rounds you both played you found 1 to Atlas's 1: level with Atlas.",
    );

    const yours = within(screen.getByRole("list", { name: "Your mistakes" })).getAllByRole(
      "listitem",
    );
    expect(yours.map((li) => `${li.dataset.tapped}>${li.dataset.named}`)).toEqual([
      "ES>PT",
      "FR>ES",
    ]);
    expect(yours[0]).toHaveTextContent(
      "Spain for Portugal2 of 3Of 3 rounds asking for Portugal with a photo from Spain, you tapped Spain on 2; Atlas once.",
    );
    const atlas = within(screen.getByRole("list", { name: "Atlas's mistakes" })).getAllByRole(
      "listitem",
    );
    expect(atlas.map((li) => `${li.dataset.tapped}>${li.dataset.named}`)).toEqual([
      "PT>ES",
      "ES>PT",
    ]);
    expect(atlas[0]).toHaveTextContent("Portugal for Spain2 of 2");

    const tallies = screen.getAllByTestId("find-country-tally");
    expect(tallies.map((t) => t.dataset.country)).toEqual(["PT", "ES"]);
    expect(tallies[0]).toHaveTextContent("PortugalYou 1 of 3, Atlas 1 of 2.");
    expect(screen.getByRole("link", { name: "Play Find the country" })).toHaveAttribute(
      "href",
      "/find-country",
    );
  });

  it("says when nobody has tapped wrong, and when Atlas has sat every round out", async () => {
    keep([round("PT", 1, null)]);
    render(<FindMixUps />);
    expect(await screen.findByTestId("find-mix-ups-none-you")).toHaveTextContent(
      "Not one wrong tap yet.",
    );
    expect(screen.getByTestId("find-mix-ups-none-atlas")).toHaveTextContent(
      "Atlas hasn't played a round of yours yet.",
    );
    expect(screen.getByTestId("find-mix-ups-line")).toHaveTextContent(
      "Over 1 round you found 1 (100%); Atlas sat it out.",
    );
  });

  it("shows the hardest eight countries first, and every country on request", async () => {
    const codes = ["AT", "BE", "CH", "DE", "DK", "FR", "NL", "PL", "SE", "NO"];
    keep(
      codes.map((c, i) => round(c, i % 2, null, [c, ...codes.filter((d) => d !== c).slice(0, 3)])),
    );
    render(<FindMixUps />);
    expect(await screen.findAllByTestId("find-country-tally")).toHaveLength(8);
    const more = screen.getByRole("button", { name: "Show all 10 countries" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(screen.getAllByTestId("find-country-tally")).toHaveLength(10);
    expect(screen.getByRole("button", { name: "Show fewer countries" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("ignores junk in storage", () => {
    localStorage.setItem(FIND_ROUNDS_KEY, JSON.stringify({ rounds: 3 }));
    const { container } = render(<FindMixUps />);
    expect(container).toBeEmptyDOMElement();
  });
});
