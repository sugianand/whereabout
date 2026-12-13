import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { MERIDIAN_CALLS_KEY } from "@/lib/game/meridianSense";

import MeridianSense from "./MeridianSense";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null) => ({ truth, pick, atlas });
const keep = (calls: unknown[]) => localStorage.setItem(MERIDIAN_CALLS_KEY, JSON.stringify(calls));

describe("Your sense of the meridian", () => {
  it("shows nothing until a call has been made", () => {
    const { container } = render(<MeridianSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing for junk storage", () => {
    localStorage.setItem(MERIDIAN_CALLS_KEY, JSON.stringify([{ truth: "west" }, 3]));
    const { container } = render(<MeridianSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets each side's calls beside Atlas's, and which way the misses lean", async () => {
    keep([call(0, 0, 0), call(0, 0, 0), call(0, 1, 0), call(1, 0, null)]);
    render(<MeridianSense />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Your sense of the meridian" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("meridian-sense-line")).toHaveTextContent(
      "Over 4 calls you put 2 right (50%); Atlas put 3 of the 3 it pinned right (100%).On the 3 photos Atlas pinned you put 2 right to Atlas's 3: Atlas still tells them apart better.",
    );
    const sides = within(
      screen.getByRole("list", { name: "By the photo's side of Greenwich" }),
    ).getAllByRole("listitem");
    expect(sides.map((li) => li.dataset.side)).toEqual(["west", "east"]);
    expect(sides[0]).toHaveTextContent(
      "Westwest of GreenwichYou 2 of 3 (67%), Atlas 3 of 3 (100%).",
    );
    expect(sides[1]).toHaveTextContent("Easteast of GreenwichYou 0 of 1 (0%); Atlas sat it out.");
    expect(screen.getByTestId("meridian-sense-lean")).toHaveTextContent(
      "Of your 2 misses, 1 called an eastern photo west and 1 a western photo east: no lean either way.",
    );
    expect(screen.getByRole("link", { name: "Play East or west?" })).toHaveAttribute(
      "href",
      "/east-or-west",
    );
  });

  it("has no lean line without a miss, and leaves out a side with no photos", async () => {
    keep([call(1, 1, 1)]);
    render(<MeridianSense />);
    expect(await screen.findByTestId("meridian-sense-side")).toHaveAttribute("data-side", "east");
    expect(screen.getAllByTestId("meridian-sense-side")).toHaveLength(1);
    expect(screen.queryByTestId("meridian-sense-lean")).toBeNull();
  });

  it("offers a practice run of the side you miss most, and none without a miss", async () => {
    keep([call(1, 0, null), call(0, 0, 0)]);
    const { unmount } = render(<MeridianSense />);
    const link = await screen.findByRole("link", { name: "Practise the side you miss" });
    expect(link).toHaveAttribute("href", "/east-or-west/practice");
    expect(link).toHaveAccessibleDescription(
      "A run of mostly photos east of Greenwich: the side you miss most.",
    );
    unmount();
    keep([call(0, 0, 0)]);
    render(<MeridianSense />);
    await screen.findByRole("heading", { level: 2, name: "Your sense of the meridian" });
    expect(screen.queryByRole("link", { name: "Practise the side you miss" })).toBeNull();
  });
});
