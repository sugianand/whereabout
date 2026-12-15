import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { EW_DAILY_KEY } from "@/lib/game/ewDaily";
import { FC_DAILY_KEY } from "@/lib/game/fcDaily";
import { HEMI_DAILY_KEY } from "@/lib/game/hemiDaily";

import CompassNext from "./CompassNext";

const DAY = "2026-12-14";
const now = () => new Date(`${DAY}T18:48:00Z`);

const keep = (key: string, calls: unknown[]) =>
  localStorage.setItem(key, JSON.stringify({ [DAY]: { calls, dealt: 40 } }));
const hemi = (picked: "north" | "south") =>
  keep(HEMI_DAILY_KEY, [{ id: "h0", picked, lat: 48, atlasLat: 40 }]);
const eastWest = (picked: "east" | "west") =>
  keep(EW_DAILY_KEY, [{ id: "w0", picked, lng: -74, atlasLng: -70 }]);
const corners = () =>
  keep(FC_DAILY_KEY, [{ id: "c0", picked: "se", lat: 40.7, lng: -74, atlas: null }]);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("CompassNext", () => {
  it("leads on to the next compass daily still to play", () => {
    hemi("south");
    render(<CompassNext after="north-or-south" day={DAY} now={now} />);
    const link = screen.getByRole("link", { name: "Next: East or west?" });
    expect(link).toHaveAttribute("href", "/east-or-west/daily");
  });

  it("skips a game already ended, and offers to carry on one left part way", () => {
    hemi("north");
    eastWest("east");
    corners();
    render(<CompassNext after="east-or-west" day={DAY} now={now} />);
    const link = screen.getByRole("link", { name: "Carry on: North or south?" });
    expect(link).toHaveAttribute("href", "/north-or-south/daily");
  });

  it("says who took the set once all three have ended, and leads to Today", () => {
    hemi("south");
    eastWest("east");
    corners();
    render(<CompassNext after="four-corners" day={DAY} now={now} />);
    // Atlas had the first two right on the photo you missed, and never pinned the third.
    expect(screen.getByTestId("compass-set-line")).toHaveTextContent(
      "All three compass games played. Atlas took the compass, 2–0.",
    );
    const link = screen.getByRole("link", { name: "See the compass on Today" });
    expect(link).toHaveAttribute("href", "/today");
    expect(screen.queryByTestId("compass-next")).toBeNull();
  });

  it("only says the three are played when none can be called against Atlas", () => {
    keep(HEMI_DAILY_KEY, [{ id: "h0", picked: "south", lat: 48, atlasLat: null }]);
    keep(EW_DAILY_KEY, [{ id: "w0", picked: "east", lng: -74, atlasLng: null }]);
    corners();
    render(<CompassNext after="north-or-south" day={DAY} now={now} />);
    expect(screen.getByTestId("compass-set-line").textContent).toBe(
      "All three compass games played.",
    );
  });

  describe("the run of days with all three finished", () => {
    /** Keep all three games, each ended on its first photo, for every one of `days`. */
    const keepDays = (days: string[]) => {
      const each = (key: string, call: object) =>
        localStorage.setItem(
          key,
          JSON.stringify(Object.fromEntries(days.map((d) => [d, { calls: [call], dealt: 40 }]))),
        );
      each(HEMI_DAILY_KEY, { id: "h0", picked: "south", lat: 48, atlasLat: 40 });
      each(EW_DAILY_KEY, { id: "w0", picked: "east", lng: -74, atlasLng: -70 });
      each(FC_DAILY_KEY, { id: "c0", picked: "se", lat: 40.7, lng: -74, atlas: null });
    };
    const on = (day: string) =>
      render(
        <CompassNext after="four-corners" day={day} now={() => new Date(`${day}T18:48:00Z`)} />,
      );

    it("is told once today's set extends it", () => {
      keepDays(["2026-12-16", "2026-12-15", "2026-12-14"]);
      on("2026-12-16");
      expect(screen.getByTestId("compass-set-run")).toHaveTextContent(
        "All three finished 3 days in a row.",
      );
    });

    it("goes unsaid on a first day, or after a day missed", () => {
      keepDays(["2026-12-16", "2026-12-14"]);
      on("2026-12-16");
      expect(screen.getByTestId("compass-set-line")).toBeInTheDocument();
      expect(screen.queryByTestId("compass-set-run")).toBeNull();
    });

    it("waits for today's set to end", () => {
      keepDays(["2026-12-15", "2026-12-14"]);
      on("2026-12-16");
      expect(screen.getByTestId("compass-next")).toBeInTheDocument();
      expect(screen.queryByTestId("compass-set-run")).toBeNull();
    });
  });

  it("does not tell the set once the day has turned", () => {
    hemi("south");
    eastWest("east");
    corners();
    const late = () => new Date("2026-12-15T00:01:00Z");
    render(<CompassNext after="four-corners" day={DAY} now={late} />);
    expect(screen.queryByTestId("compass-set-line")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows nothing once the day has turned, or on a day before all three were dealt", () => {
    const late = () => new Date("2026-12-15T00:01:00Z");
    render(<CompassNext after="north-or-south" day={DAY} now={late} />);
    const early = () => new Date("2026-12-13T12:00:00Z");
    render(<CompassNext after="north-or-south" day="2026-12-13" now={early} />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
