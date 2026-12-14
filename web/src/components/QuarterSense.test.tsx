import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { QUARTER_CALLS_KEY } from "@/lib/game/quarterSense";

import QuarterSense from "./QuarterSense";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null) => ({ truth, pick, atlas });
const keep = (calls: unknown[]) => localStorage.setItem(QUARTER_CALLS_KEY, JSON.stringify(calls));

describe("Your sense of the quarters", () => {
  it("shows nothing until a call has been made", () => {
    const { container } = render(<QuarterSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing for junk storage", () => {
    localStorage.setItem(QUARTER_CALLS_KEY, JSON.stringify([{ truth: "ne" }, 3]));
    const { container } = render(<QuarterSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets each quarter's calls beside Atlas's, and which line the misses cross most", async () => {
    // Two north-east photos right, one called south-east; a south-west photo called south-east.
    keep([call(1, 1, 1), call(1, 1, 0), call(1, 3, 1), call(2, 3, null)]);
    render(<QuarterSense />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Your sense of the quarters" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("quarter-sense-line")).toHaveTextContent(
      "Over 4 calls you put 2 right (50%); Atlas put 2 of the 3 it pinned right (67%).On the 3 photos Atlas pinned you put 2 right to Atlas's 2: level with Atlas.",
    );
    const quarters = within(
      screen.getByRole("list", { name: "By the photo's quarter" }),
    ).getAllByRole("listitem");
    expect(quarters.map((li) => li.dataset.corner)).toEqual(["ne", "sw"]);
    expect(quarters[0]).toHaveTextContent(
      "North-eastnorth of the equator, east of GreenwichYou 2 of 3 (67%), Atlas 2 of 3 (67%).",
    );
    expect(quarters[1]).toHaveTextContent(
      "South-westsouth of the equator, west of GreenwichYou 0 of 1 (0%); Atlas sat it out.",
    );
    expect(screen.getByTestId("quarter-sense-misses")).toHaveTextContent(
      "Of your 2 misses, 1 crossed the equator and 1 the meridian: neither line more than the other.",
    );
    expect(screen.getByRole("link", { name: "Play Four corners" })).toHaveAttribute(
      "href",
      "/four-corners",
    );
  });

  it("has no misses line without a miss", async () => {
    keep([call(3, 3, 3)]);
    render(<QuarterSense />);
    expect(await screen.findByTestId("quarter-sense-quarter")).toHaveAttribute("data-corner", "se");
    expect(screen.getAllByTestId("quarter-sense-quarter")).toHaveLength(1);
    expect(screen.queryByTestId("quarter-sense-misses")).toBeNull();
  });

  it("offers a practice run of the quarter you miss most, and none without a miss", async () => {
    keep([call(3, 1, null), call(0, 0, 0)]);
    const { unmount } = render(<QuarterSense />);
    const link = await screen.findByRole("link", { name: "Practise the quarter you miss" });
    expect(link).toHaveAttribute("href", "/four-corners/practice");
    expect(link).toHaveAccessibleDescription(
      "A run of mostly photos from the south-east: the quarter you miss most.",
    );
    unmount();
    keep([call(0, 0, 0)]);
    render(<QuarterSense />);
    await screen.findByRole("heading", { level: 2, name: "Your sense of the quarters" });
    expect(screen.queryByRole("link", { name: "Practise the quarter you miss" })).toBeNull();
  });
});
