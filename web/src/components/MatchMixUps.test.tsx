import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { keepMatchBoard } from "@/lib/game/matchMixUps";

import MatchMixUps from "./MatchMixUps";

beforeEach(() => window.localStorage.clear());

const POOL = { se: "SE", no: "NO", fi: "FI", dk: "DK", is: "IS" };
const IDS = Object.keys(POOL);
const RIGHT = Object.fromEntries(IDS.map((id) => [id, id]));
/** Sweden and Norway given each other's place. */
const SWAP = { ...RIGHT, se: "no", no: "se" };

describe("MatchMixUps", () => {
  it("shows nothing until a board has been locked", () => {
    const { container } = render(<MatchMixUps />);
    expect(container).toBeEmptyDOMElement();
  });

  it("says so when every pair so far was right", async () => {
    keepMatchBoard({ ids: IDS, pairs: RIGHT, atlas: SWAP }, POOL);
    render(<MatchMixUps />);
    expect(await screen.findByTestId("match-mix-ups-line")).toHaveTextContent(
      "Over 1 board you paired 5 of 5 right; Atlas's pins, 3.Not one pair wrong yet, so nothing to mix up.",
    );
    expect(screen.queryByTestId("match-mix-up")).toBeNull();
  });

  it("lists the countries you mixed up beside Atlas's pins on the same boards", async () => {
    keepMatchBoard({ ids: IDS, pairs: SWAP, atlas: RIGHT }, POOL);
    keepMatchBoard({ ids: IDS, pairs: SWAP, atlas: SWAP }, POOL);
    keepMatchBoard({ ids: IDS, pairs: { ...RIGHT, fi: "dk", dk: "fi" }, atlas: RIGHT }, POOL);
    render(<MatchMixUps />);
    const section = await screen.findByTestId("match-mix-ups");
    expect(within(section).getByRole("heading", { name: "Places you mix up" })).toBeVisible();
    expect(screen.getByTestId("match-mix-ups-line")).toHaveTextContent(
      "Over 3 boards you paired 9 of 15 right; Atlas's pins, 13.",
    );
    const list = within(section).getByRole("list", { name: "Places you mix up" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.dataset.pair)).toEqual(["NO|SE", "DK|FI"]);
    expect(items[0]).toHaveTextContent("Norway and Sweden2 of 3");
    expect(items[0]).toHaveTextContent(
      "You mixed them up on 2 of 3 boards they were both on; Atlas's pins did on 1.",
    );
    expect(items[1]).toHaveTextContent("Atlas's pins never did.");
    expect(within(section).getByRole("link", { name: "Play Match up" })).toHaveAttribute(
      "href",
      "/match-up",
    );
  });
});
