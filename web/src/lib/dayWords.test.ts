import { afterEach, describe, expect, it, vi } from "vitest";

import { dayWords, shortDay } from "./dayWords";

describe("a puzzle day in words", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is the month and the day, long or short", () => {
    expect(dayWords("2026-12-17")).toBe("December 17");
    expect(shortDay("2026-12-07")).toBe("Dec 7");
  });

  it("gives the parts it is asked for", () => {
    expect(dayWords("2026-12-17", { weekday: "long" })).toBe("Thursday");
  });

  it.each(["Pacific/Honolulu", "America/Detroit", "Pacific/Kiritimati"])(
    "is the same UTC day for a player in %s",
    (zone) => {
      vi.stubEnv("TZ", zone);
      expect(dayWords("2027-01-01")).toBe("January 1");
    },
  );
});
