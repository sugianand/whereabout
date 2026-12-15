import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HEMI_CALLS_KEY } from "@/lib/game/hemiSense";
import { MERIDIAN_CALLS_KEY } from "@/lib/game/meridianSense";
import { QUARTER_CALLS_KEY } from "@/lib/game/quarterSense";

import CompassSense from "./CompassSense";

beforeEach(() => localStorage.clear());

const call = (truth: number, pick: number, atlas: number | null) => ({ truth, pick, atlas });
const keep = (key: string, calls: unknown[]) => localStorage.setItem(key, JSON.stringify(calls));

describe("The compass games side by side", () => {
  it("shows nothing until two of the games have been played", () => {
    keep(HEMI_CALLS_KEY, [call(0, 0, 0)]);
    const { container } = render(<CompassSense />);
    expect(container).toBeEmptyDOMElement();
  });

  it("sets each game played beside Atlas, and where you stand best and worst", async () => {
    keep(HEMI_CALLS_KEY, [call(0, 0, 0), call(1, 0, 1)]);
    keep(QUARTER_CALLS_KEY, [call(2, 2, 1), call(3, 3, null)]);
    render(<CompassSense />);
    expect(
      await screen.findByRole("heading", { level: 2, name: "The compass games side by side" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("compass-sense-line")).toHaveTextContent(
      "Against Atlas you do best in Four corners (+100 points) and worst in North or south? (−50 points).",
    );
    const games = within(
      screen.getByRole("list", { name: "Each compass game against Atlas" }),
    ).getAllByRole("listitem");
    expect(games.map((li) => li.dataset.game)).toEqual(["north-or-south", "four-corners"]);
    expect(games[0]).toHaveTextContent(
      "North or south?A guess is right 50% of the timeYou 1 of 2 (50%), Atlas 2 of 2 (100%).Your edge over Atlas: −50 points",
    );
    expect(games[1]).toHaveTextContent("A guess is right 25% of the time");
    expect(within(games[1]).getByRole("link", { name: "Four corners" })).toHaveAttribute(
      "href",
      "#quarter-sense-heading",
    );
    // Atlas beats you most in North or south?, so that is the game to practise.
    expect(screen.getByRole("link", { name: "Practise North or south?" })).toHaveAttribute(
      "href",
      "/north-or-south/practice",
    );
    expect(screen.getByText(/Atlas beats you by the most there \(−50 points\)/)).toHaveTextContent(
      "a run weighted to the side you miss.",
    );
  });

  it("leaves out the edge and the line where Atlas pinned nothing", async () => {
    keep(MERIDIAN_CALLS_KEY, [call(0, 0, null)]);
    keep(QUARTER_CALLS_KEY, [call(0, 1, null)]);
    render(<CompassSense />);
    const games = await screen.findAllByTestId("compass-sense-game");
    expect(games.map((li) => li.dataset.game)).toEqual(["east-or-west", "four-corners"]);
    expect(screen.queryByTestId("compass-sense-line")).not.toBeInTheDocument();
    expect(screen.queryByText(/Your edge over Atlas/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("compass-practice")).not.toBeInTheDocument();
  });

  it("offers no practice while you stand level with Atlas or ahead in every game", async () => {
    keep(HEMI_CALLS_KEY, [call(0, 0, 0)]);
    keep(MERIDIAN_CALLS_KEY, [call(1, 1, 0)]);
    render(<CompassSense />);
    expect(await screen.findByTestId("compass-sense-line")).toBeInTheDocument();
    expect(screen.queryByTestId("compass-practice")).not.toBeInTheDocument();
  });

  it("shares the games played as one line of shares and edges", async () => {
    keep(HEMI_CALLS_KEY, [call(0, 0, 0), call(1, 0, 1)]);
    keep(QUARTER_CALLS_KEY, [call(2, 2, 1)]);
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<CompassSense />);
    const button = await screen.findByRole("button", { name: "Share your compass" });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(writeText.mock.calls[0]).toEqual([
      expect.stringContaining("\n🌐 50%, −50 points · ➕ 100%, +100 points\n"),
    ]);
    expect(screen.getByText("Result copied. Paste it anywhere.")).toBeInTheDocument();
  });
});
