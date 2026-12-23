import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { rememberNorthDay } from "@/lib/game/northDaily";
import { rememberOddDay } from "@/lib/game/oddDaily";

import { DailyRunResult, ShareDay } from "./DailyRunShare";
import DayNext from "./DayNext";

// Seven games are dealt on this day (see Today.test.tsx).
const DAY = "2026-11-03";
const now = () => new Date(`${DAY}T12:00:00Z`);
const ended = { streak: 4, atlasRight: 2, atlasPlayed: 3, ended: "miss" } as const;
const going = { streak: 2, atlasRight: 2, atlasPlayed: 2, ended: null } as const;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("DayNext", () => {
  it("leads on to a game not started yet, never the one just ended", async () => {
    rememberNorthDay(DAY, ended);
    render(<DayNext day={DAY} now={now} random={() => 0} />);
    const link = await screen.findByRole("link", { name: "Next: Daily Five" });
    expect(link).toHaveAttribute("href", "/?daily");
  });

  it("puts a game not started before a run left part way", async () => {
    rememberNorthDay(DAY, ended);
    rememberOddDay(DAY, going);
    // A roll near 1 picks the last of the games not started; none is a run under way.
    render(<DayNext day={DAY} now={now} random={() => 0.99} />);
    const link = await screen.findByTestId("day-next");
    expect(link.textContent).toMatch(/^Next: /);
    expect(link).not.toHaveAttribute("href", "/odd-one-out/daily");
    expect(link).not.toHaveAttribute("href", "/further-north/daily");
  });

  it("shows nothing once midnight UTC has passed since the run was dealt", () => {
    rememberNorthDay(DAY, ended);
    const { container } = render(
      <DayNext day={DAY} now={() => new Date("2026-11-04T00:05:00Z")} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("is on every daily result screen that names no way on of its own", async () => {
    rememberNorthDay(DAY, ended);
    render(
      <DailyRunResult
        game="Further North"
        day={DAY}
        headline="4 in a row"
        summary="That's today's run played."
        shareText={() => ""}
        freeHref="/further-north"
        now={now}
      />,
    );
    expect(await screen.findByTestId("day-next")).toHaveTextContent(/^Next: /);
  });

  it("is on a daily run's screen at the miss, never on a free run's", async () => {
    rememberNorthDay(DAY, ended);
    const daily = render(
      <ShareDay shareText={() => ""} freeHref="/further-north" day={DAY} now={now} />,
    );
    expect(await screen.findByTestId("day-next")).toHaveTextContent(/^Next: /);
    daily.unmount();
    render(<ShareDay shareText={() => ""} freeHref="/further-north" />);
    expect(screen.queryByTestId("day-next")).toBeNull();
  });
});
