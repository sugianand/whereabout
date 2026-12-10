import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { SEA_CALLS_KEY } from "@/lib/game/seaSense";

import SeaSense from "./SeaSense";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null) => ({ truth, pick, atlas });
const keep = (calls: unknown[]) => localStorage.setItem(SEA_CALLS_KEY, JSON.stringify(calls));

describe("Your sense of the sea", () => {
  it("shows nothing until a call has been made", () => {
    const { container } = render(<SeaSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing for junk storage", () => {
    localStorage.setItem(SEA_CALLS_KEY, JSON.stringify([{ truth: "coast" }, 3]));
    const { container } = render(<SeaSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets each band's calls beside Atlas's, and which way the misses lean", async () => {
    keep([call(0, 0, 0), call(0, 1, 0), call(3, 2, 3), call(3, 3, null)]);
    render(<SeaSense />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Your sense of the sea" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("sea-sense-line")).toHaveTextContent(
      "Over 4 calls you put 2 right (50%); Atlas put 3 of the 3 it pinned right (100%).On the 3 photos Atlas pinned you put 1 right to Atlas's 3: Atlas still reads it better.",
    );
    const bands = within(
      screen.getByRole("list", { name: "By how far the photo was from the sea" }),
    ).getAllByRole("listitem");
    // No photo was near the sea or inland, so those bands aren't shown.
    expect(bands.map((li) => li.dataset.band)).toEqual(["coast", "far"]);
    expect(bands[0]).toHaveTextContent(
      "On the coastunder 10 kmYou 1 of 2 (50%), Atlas 2 of 2 (100%).",
    );
    expect(bands[1]).toHaveTextContent(
      "Far inlandover 500 kmYou 1 of 2 (50%), Atlas 1 of 1 (100%).",
    );
    expect(screen.getByTestId("sea-sense-lean")).toHaveTextContent(
      "Of your 2 misses, 1 called it nearer the coast than it was and 1 further inland: no lean either way.",
    );
    expect(screen.getByRole("link", { name: "Play How far to the sea?" })).toHaveAttribute(
      "href",
      "/to-the-sea",
    );
  });

  it("names the bands in miles, and has no lean line without a miss", async () => {
    localStorage.setItem("whereabout:units", "mi");
    keep([call(1, 1, 1)]);
    render(<SeaSense />);
    expect(await screen.findByTestId("sea-sense-band")).toHaveTextContent("6 to 62 mi");
    expect(screen.queryByTestId("sea-sense-lean")).toBeNull();
  });
});
