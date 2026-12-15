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

  it("shows nothing once all three have ended", () => {
    hemi("south");
    eastWest("east");
    corners();
    render(<CompassNext after="four-corners" day={DAY} now={now} />);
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
