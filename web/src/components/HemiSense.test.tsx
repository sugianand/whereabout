import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { HEMI_CALLS_KEY } from "@/lib/game/hemiSense";

import HemiSense from "./HemiSense";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null) => ({ truth, pick, atlas });
const keep = (calls: unknown[]) => localStorage.setItem(HEMI_CALLS_KEY, JSON.stringify(calls));

describe("Your sense of the hemispheres", () => {
  it("shows nothing until a call has been made", () => {
    const { container } = render(<HemiSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing for junk storage", () => {
    localStorage.setItem(HEMI_CALLS_KEY, JSON.stringify([{ truth: "north" }, 3]));
    const { container } = render(<HemiSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets each side's calls beside Atlas's, and which way the misses lean", async () => {
    keep([call(0, 0, 0), call(0, 0, 0), call(0, 1, 0), call(1, 0, null)]);
    render(<HemiSense />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Your sense of the hemispheres" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("hemi-sense-line")).toHaveTextContent(
      "Over 4 calls you put 2 right (50%); Atlas put 3 of the 3 it pinned right (100%).On the 3 photos Atlas pinned you put 2 right to Atlas's 3: Atlas still tells them apart better.",
    );
    const sides = within(
      screen.getByRole("list", { name: "By the photo's side of the equator" }),
    ).getAllByRole("listitem");
    expect(sides.map((li) => li.dataset.side)).toEqual(["north", "south"]);
    expect(sides[0]).toHaveTextContent(
      "Northnorth of the equatorYou 2 of 3 (67%), Atlas 3 of 3 (100%).",
    );
    expect(sides[1]).toHaveTextContent(
      "Southsouth of the equatorYou 0 of 1 (0%); Atlas sat it out.",
    );
    expect(screen.getByTestId("hemi-sense-lean")).toHaveTextContent(
      "Of your 2 misses, 1 called a southern photo north and 1 a northern photo south: no lean either way.",
    );
    expect(screen.getByRole("link", { name: "Play North or south?" })).toHaveAttribute(
      "href",
      "/north-or-south",
    );
  });

  it("has no lean line without a miss, and leaves out a side with no photos", async () => {
    keep([call(1, 1, 1)]);
    render(<HemiSense />);
    expect(await screen.findByTestId("hemi-sense-side")).toHaveAttribute("data-side", "south");
    expect(screen.getAllByTestId("hemi-sense-side")).toHaveLength(1);
    expect(screen.queryByTestId("hemi-sense-lean")).toBeNull();
  });

  it("offers a practice run of the side you miss most, and none without a miss", async () => {
    keep([call(1, 0, null), call(0, 0, 0)]);
    const { unmount } = render(<HemiSense />);
    const link = await screen.findByRole("link", { name: "Practise the side you miss" });
    expect(link).toHaveAttribute("href", "/north-or-south/practice");
    expect(link).toHaveAccessibleDescription(
      "A run of mostly photos south of the equator: the side you miss most.",
    );
    unmount();
    keep([call(0, 0, 0)]);
    render(<HemiSense />);
    await screen.findByTestId("hemi-sense-line");
    expect(screen.queryByRole("link", { name: "Practise the side you miss" })).toBeNull();
  });
});
