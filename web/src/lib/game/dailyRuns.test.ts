import { describe, expect, it } from "vitest";

import { nextRunClock, untilNextRun } from "./dailyRuns";

// Intl may put a narrow no-break space before AM/PM; compare with plain spaces.
const plain = (s: string) => s.replace(/\s/g, " ");

describe("nextRunClock", () => {
  const evening = new Date("2026-12-24T18:52:00Z");

  it("names the next UTC midnight on the player's own clock", () => {
    expect(plain(nextRunClock(evening, "en-US", "America/Detroit"))).toBe("7:00 PM");
    expect(plain(nextRunClock(evening, "en-US", "Asia/Kolkata"))).toBe("5:30 AM");
    expect(nextRunClock(evening, "en-GB", "Europe/Paris")).toBe("01:00");
    expect(plain(nextRunClock(evening, "en-US", "UTC"))).toBe("12:00 AM");
  });

  it("follows the UTC day, not the local one, near midnight", () => {
    // 11:30 PM on the 24th in Detroit is already the 25th in UTC: the next deal is the 26th's.
    const late = new Date("2026-12-25T04:30:00Z");
    expect(untilNextRun(late)).toBe("19h 30m");
    expect(plain(nextRunClock(late, "en-US", "America/Detroit"))).toBe("7:00 PM");
  });

  it("moves with daylight saving time", () => {
    const summer = new Date("2026-07-04T12:00:00Z");
    expect(plain(nextRunClock(summer, "en-US", "America/Detroit"))).toBe("8:00 PM");
  });
});
