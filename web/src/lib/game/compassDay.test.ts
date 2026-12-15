import { describe, expect, it } from "vitest";

import {
  COMPASS_SINCE,
  compassBrokeWords,
  compassDay,
  compassDayShare,
  compassDayWords,
  compassDone,
  compassNext,
  compassRun,
  compassRunWords,
  compassStart,
  compassTakenWords,
  compassWeek,
  compassWeekDayWords,
  compassWeekWords,
} from "./compassDay";
import {
  TODAY_GAMES,
  type AtlasCall,
  type DayTally,
  type TodayGame,
  type TodayGameId,
  type Versus,
} from "./today";

const DAY = "2026-12-14";

const game = (id: TodayGameId, extra: Partial<TodayGame> = {}): TodayGame => ({
  ...TODAY_GAMES.find((g) => g.id === id)!,
  status: "new",
  line: "Not started",
  atlas: null,
  versus: null,
  ...extra,
});

const ended = (id: TodayGameId, streak: number, atlas: number | null) => {
  const call = atlas === null ? null : streak > atlas ? "you" : streak < atlas ? "atlas" : "level";
  const versus: Versus | null = call && { you: streak, atlas: atlas!, unit: "right", call };
  return game(id, { status: "done", streak, versus });
};

const SET = [
  ended("north-or-south", 6, 3),
  ended("east-or-west", 4, 5),
  ended("four-corners", 2, 1),
];

describe("compassDay", () => {
  it("picks the three compass games out of the day's, in Your map's order", () => {
    const day = [
      game("four-corners"),
      game("equator"),
      game("east-or-west"),
      game("north-or-south"),
    ];
    expect(compassDay(day).map((g) => g.id)).toEqual([
      "north-or-south",
      "east-or-west",
      "four-corners",
    ]);
  });

  it("is empty on a day before all three were dealt", () => {
    expect(compassDay([game("north-or-south"), game("east-or-west")])).toEqual([]);
  });
});

describe("compassDone", () => {
  it("waits for every run to end", () => {
    expect(compassDone(SET)).toBe(true);
    expect(
      compassDone([SET[0], SET[1], game("four-corners", { status: "going", streak: 2 })]),
    ).toBe(false);
    expect(compassDone([])).toBe(false);
  });
});

describe("compassNext", () => {
  const fresh = [game("north-or-south"), game("east-or-west"), game("four-corners")];

  it("goes on through the set in order, round to the start again", () => {
    expect(compassNext(fresh, "north-or-south")?.id).toBe("east-or-west");
    expect(compassNext(fresh, "east-or-west")?.id).toBe("four-corners");
    expect(compassNext(fresh, "four-corners")?.id).toBe("north-or-south");
  });

  it("passes over an ended game but not one still going", () => {
    const going = game("four-corners", { status: "going", streak: 2 });
    expect(compassNext([SET[0], SET[1], going], "north-or-south")).toBe(going);
  });

  it("is null once the others have ended, or with no set", () => {
    expect(compassNext([fresh[0], SET[1], SET[2]], "north-or-south")).toBeNull();
    expect(compassNext([], "four-corners")).toBeNull();
  });
});

describe("compassStart", () => {
  const fresh = [game("north-or-south"), game("east-or-west"), game("four-corners")];

  it("opens with the first still to play, in the set's order", () => {
    expect(compassStart(fresh)?.id).toBe("north-or-south");
    expect(compassStart([SET[0], fresh[1], fresh[2]])?.id).toBe("east-or-west");
  });

  it("carries on a run left part way before starting a new one", () => {
    const going = game("four-corners", { status: "going", streak: 2 });
    expect(compassStart([fresh[0], SET[1], going])).toBe(going);
  });

  it("is null once all three have ended, or with no set", () => {
    expect(compassStart(SET)).toBeNull();
    expect(compassStart([])).toBeNull();
  });
});

describe("compassDayWords", () => {
  it("says who took the set", () => {
    expect(compassDayWords(SET)).toBe("You took the compass from Atlas, 2–1");
    expect(
      compassDayWords([ended("north-or-south", 0, 1), SET[1], ended("four-corners", 1, 1)]),
    ).toBe("Atlas took the compass, 2–0, 1 level");
  });

  it("makes no call where Atlas sat out part of every run", () => {
    expect(compassDayWords([ended("north-or-south", 6, null)])).toBeNull();
  });
});

describe("compassDayShare", () => {
  it("tells the three runs on one line, with who took the set", () => {
    expect(compassDayShare(DAY, SET, "https://example.com/today/?from=x#top")).toBe(
      [
        "Whereabout · The compass · 2026-12-14",
        "🌐 6 · 🧭 4 · ➕ 2 in a row",
        "🤖 You took the compass from Atlas, 2–1",
        "https://example.com/today/",
      ].join("\n"),
    );
  });

  it("leaves Atlas out when no run can be called", () => {
    const set = [
      ended("north-or-south", 0, null),
      ended("east-or-west", 1, null),
      ended("four-corners", 0, null),
    ];
    expect(compassDayShare(DAY, set, "https://example.com/today")).toBe(
      "Whereabout · The compass · 2026-12-14\n🌐 0 · 🧭 1 · ➕ 0 in a row\nhttps://example.com/today",
    );
  });

  it("tells the run of days with all three finished once today makes it two or more", () => {
    const share = (days: number, today = true, orMore = false) =>
      compassDayShare(DAY, SET, "https://example.com/today", { days, orMore, today }).split("\n");
    expect(share(2).slice(2)).toEqual([
      "🤖 You took the compass from Atlas, 2–1",
      "🔥 All three finished 2 days in a row",
      "https://example.com/today",
    ]);
    expect(share(30, true, true)).toContain("🔥 All three finished 30+ days in a row");
    // Today alone is no run, and a run up to yesterday isn't today's to share.
    expect(share(1).join()).not.toContain("🔥");
    expect(share(2, false).join()).not.toContain("🔥");
  });
});

const THREE = ["north-or-south", "east-or-west", "four-corners"] as const;

/** A day's tally with each compass game's call in order: null finished uncalled, "-" unfinished. */
const dayOf = (day: string, ...calls: (AtlasCall | null | "-")[]): DayTally => {
  const finished = THREE.filter((_, i) => i < calls.length && calls[i] !== "-");
  const versus: DayTally["versus"] = {};
  THREE.forEach((id, i) => {
    const call = calls[i];
    if (call && call !== "-") versus[id] = { you: 1, atlas: 1, unit: "right", call };
  });
  return { day, done: finished.length, of: 31, finished, versus };
};

describe("compassWeek", () => {
  it("tells who took each day's set, oldest first", () => {
    const week = compassWeek([
      dayOf("2026-12-24", "you"),
      dayOf("2026-12-23", "you", "you", "atlas"),
      dayOf("2026-12-22", "atlas", "level", null),
      dayOf("2026-12-21"),
      dayOf("2026-12-20", "you", "atlas", "level"),
      dayOf("2026-12-19", null, null, null),
      dayOf("2026-12-18", "you", "-", "you"),
      dayOf("2026-12-17", "you", "you", "you"),
    ]);
    expect(week.map((d) => [d.day.slice(-2), d.call, compassWeekDayWords(d)])).toEqual([
      ["18", null, "2 of 3 finished"],
      ["19", null, "all three finished"],
      ["20", "level", "level with Atlas, 1–1, 1 level"],
      ["21", null, "not played, ended a run of 2 days"],
      ["22", "atlas", "Atlas took the compass, 1–0, 1 level"],
      ["23", "you", "you took the compass, 2–1"],
      ["24", null, "1 of 3 finished"],
    ]);
    expect(compassWeekWords(week)).toBe("You 1, Atlas 1, level 1");
  });

  it("says which run of full sets a missed day ended, reaching back past the week", () => {
    const all = (day: string) => dayOf(day, "you", "you", "you");
    const week = compassWeek([
      // Today's are still to play, so they have ended nothing yet.
      dayOf("2026-12-30"),
      all("2026-12-29"),
      all("2026-12-28"),
      dayOf("2026-12-27", "you", "you"),
      // One full day on its own is no run to lose.
      all("2026-12-26"),
      dayOf("2026-12-25"),
      dayOf("2026-12-24"),
      all("2026-12-23"),
    ]);
    expect(week.every((d) => d.broke === null)).toBe(true);

    const lost = compassWeek([
      dayOf("2026-12-30"),
      dayOf("2026-12-29", "you", "you"),
      all("2026-12-28"),
      all("2026-12-27"),
      dayOf("2026-12-26"),
      dayOf("2026-12-25"),
      dayOf("2026-12-24"),
      all("2026-12-23"),
      all("2026-12-22"),
      all("2026-12-21"),
    ]);
    expect(lost.map((d) => [d.day.slice(-2), compassBrokeWords(d)])).toEqual([
      ["24", "ended a run of 3 days"],
      ["25", null],
      ["26", null],
      ["27", null],
      ["28", null],
      ["29", "ended a run of 2 days"],
      ["30", null],
    ]);
    expect(compassWeekDayWords(lost[0])).toBe("not played, ended a run of 3 days");
    expect(compassWeekDayWords(lost[5])).toBe("2 of 3 finished, ended a run of 2 days");
  });

  it("owns up when the run a day ended reaches the oldest day kept", () => {
    const kept = Array.from({ length: 28 }, (_, i) =>
      dayOf(`2027-03-${String(28 - i).padStart(2, "0")}`, "you", "you", "you"),
    );
    const week = compassWeek([dayOf("2027-03-30"), dayOf("2027-03-29"), ...kept]);
    expect(compassBrokeWords(week[5])).toBe("ended a run of 28+ days");
  });

  it("starts on the first day all three were dealt", () => {
    expect(COMPASS_SINCE).toBe("2026-12-14");
    const early = [dayOf("2026-12-15"), dayOf("2026-12-14"), dayOf("2026-12-13", "you", "you")];
    expect(compassWeek(early).map((d) => d.day)).toEqual(["2026-12-14", "2026-12-15"]);
  });

  it("counts no days before a set can be called, and reads a bare tally as not played", () => {
    const week = compassWeek([{ day: "2026-12-20", done: 4, of: 31 }]);
    expect(week[0]).toMatchObject({ done: 0, call: null });
    expect(compassWeekWords(week)).toBeNull();
  });
});

describe("compassTakenWords", () => {
  it("counts every set kept by who took it, past the last seven days", () => {
    const mine = Array.from({ length: 8 }, (_, i) =>
      dayOf(`2026-12-${30 - i}`, "you", "you", null),
    );
    const rest = [
      dayOf("2026-12-22", "atlas", "level", null),
      dayOf("2026-12-21", "you", "atlas", "level"),
      // Neither a set left unfinished nor one Atlas sat out is anyone's.
      dayOf("2026-12-20", "you", "you"),
      dayOf("2026-12-19", null, null, null),
    ];
    expect(compassTakenWords([...mine, ...rest])).toBe(
      "The daily sets of the last 30 days: you took 8, Atlas took 1, 1 level.",
    );
  });

  it("leaves out level sets when there are none, and days before the set was dealt", () => {
    const early = dayOf("2026-12-13", "you", "you", "you");
    expect(compassTakenWords([dayOf("2026-12-14", "atlas", "you", "atlas"), early])).toBe(
      "The daily sets of the last 30 days: you took 0, Atlas took 1.",
    );
    expect(compassTakenWords([early])).toBeNull();
    expect(compassTakenWords([])).toBeNull();
  });
});

describe("compassRun", () => {
  const all = (day: string) => dayOf(day, "you", null, "atlas");

  it("counts today once it is finished", () => {
    const run = compassRun([all("2026-12-20"), all("2026-12-19"), dayOf("2026-12-18", "you")]);
    expect(run).toEqual({ days: 2, orMore: false, today: true });
    expect(compassRunWords(run)).toBe("All three finished 2 days in a row.");
  });

  it("isn't broken by today's still to play, and says what they would make it", () => {
    const before = [all("2026-12-19"), all("2026-12-18"), all("2026-12-17"), dayOf("2026-12-16")];
    const run = compassRun([dayOf("2026-12-20", "you", "you"), ...before]);
    expect(run).toEqual({ days: 3, orMore: false, today: false });
    expect(compassRunWords(run)).toBe(
      "All three finished 3 days in a row. Finish today's to make it 4.",
    );
    expect(compassRunWords(compassRun([dayOf("2026-12-20"), all("2026-12-19")]))).toBe(
      "All three finished yesterday. Finish today's to make it 2 days in a row.",
    );
  });

  it("says nothing of a missed yesterday, or of today alone", () => {
    const missed = [dayOf("2026-12-20"), dayOf("2026-12-19"), all("2026-12-18")];
    expect(compassRunWords(compassRun(missed))).toBeNull();
    expect(compassRunWords(compassRun([all("2026-12-20"), dayOf("2026-12-19")]))).toBeNull();
    expect(compassRunWords(compassRun([]))).toBeNull();
  });

  it("owns up when the run reaches the oldest day kept", () => {
    const kept = Array.from({ length: 30 }, (_, i) => all(`2027-03-${30 - i}`));
    expect(compassRunWords(compassRun(kept))).toBe("All three finished 30+ days in a row.");
    const toPlay = compassRun([dayOf("2027-03-31"), ...kept.slice(1)]);
    expect(compassRunWords(toPlay)).toBe("All three finished 29+ days in a row.");
  });
});
