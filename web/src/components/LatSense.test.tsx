import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { LAT_CALLS_KEY } from "@/lib/game/latSense";

import LatSense from "./LatSense";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null) => ({ truth, pick, atlas });
const COUNTS = { tropics: 10, subtropics: 8, mid: 5, high: 2 };
const keep = (calls: unknown[]) => localStorage.setItem(LAT_CALLS_KEY, JSON.stringify(calls));

describe("Your sense of latitude", () => {
  it("shows nothing until a call has been made", () => {
    const { container } = render(<LatSense counts={COUNTS} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing for junk storage", () => {
    localStorage.setItem(LAT_CALLS_KEY, JSON.stringify([{ truth: "tropics" }, 3]));
    const { container } = render(<LatSense counts={COUNTS} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets each band's calls beside Atlas's, and which way the misses lean", async () => {
    keep([call(0, 0, 0), call(0, 1, 0), call(3, 2, 3), call(3, 3, null)]);
    render(<LatSense counts={COUNTS} />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "Your sense of latitude" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("lat-sense-line")).toHaveTextContent(
      "Over 4 calls you put 2 right (50%); Atlas put 3 of the 3 it pinned right (100%).On the 3 photos Atlas pinned you put 1 right to Atlas's 3: Atlas still reads it better.",
    );
    const bands = within(
      screen.getByRole("list", { name: "By the photo's band of latitude" }),
    ).getAllByRole("listitem");
    // No photo was in the subtropics or the mid-latitudes, so those bands aren't shown.
    expect(bands.map((li) => li.dataset.band)).toEqual(["tropics", "high"]);
    expect(bands[0]).toHaveTextContent("Tropicsunder 23.4°You 1 of 2 (50%), Atlas 2 of 2 (100%).");
    expect(bands[1]).toHaveTextContent(
      "High latitudesover 55°You 1 of 2 (50%), Atlas 1 of 1 (100%).",
    );
    expect(screen.getByTestId("lat-sense-lean")).toHaveTextContent(
      "Of your 2 misses, 1 called it nearer the equator than it was and 1 nearer the poles: no lean either way.",
    );
    expect(screen.getByRole("link", { name: "Play How far from the equator?" })).toHaveAttribute(
      "href",
      "/equator",
    );
  });

  it("has no lean line without a miss", async () => {
    keep([call(1, 1, 1)]);
    render(<LatSense counts={COUNTS} />);
    expect(await screen.findByTestId("lat-sense-band")).toHaveTextContent("23.4° to 35°");
    expect(screen.queryByTestId("lat-sense-lean")).toBeNull();
  });

  it("offers a practice game of the band you miss most when the deck can deal it", async () => {
    keep([call(1, 0, null), call(1, 0, null), call(3, 2, null)]);
    const { unmount } = render(<LatSense counts={COUNTS} />);
    const link = await screen.findByRole("link", { name: "Practise the band you miss" });
    expect(link).toHaveAttribute("href", "/equator/practice");
    expect(link).toHaveAccessibleDescription(
      "Six photos, three from the subtropics and three from the tropics: the band you miss most and the one you call it instead.",
    );
    unmount();
    // The high latitudes missed most, but only two photos there: no practice link.
    keep([call(3, 2, null), call(3, 2, null), call(1, 0, null)]);
    render(<LatSense counts={COUNTS} />);
    await screen.findByTestId("lat-sense-line");
    expect(screen.queryByRole("link", { name: "Practise the band you miss" })).toBeNull();
  });

  it("has no practice link without a miss", async () => {
    keep([call(2, 2, 2)]);
    render(<LatSense counts={COUNTS} />);
    await screen.findByTestId("lat-sense-line");
    expect(screen.queryByRole("link", { name: "Practise the band you miss" })).toBeNull();
  });
});
