import { describe, expect, it } from "vitest";

import {
  COMPASS_GAMES,
  compassEdge,
  compassLine,
  compassRows,
  compassShare,
  compassWeakest,
  edgeWords,
} from "./compassSense";
import { latSenseTotals, type LatCallLog } from "./latSense";
import { TODAY_GAMES } from "./today";

const call = (truth: number, pick: number, atlas: number | null): LatCallLog => ({
  truth,
  pick,
  atlas,
});

const none = { "north-or-south": [], "east-or-west": [], "four-corners": [] };

describe("your edge over Atlas", () => {
  it("is your share minus Atlas's on the photos it pinned, in whole points", () => {
    // Atlas pinned 3: you got 2 of them, it got 1; your call on the unpinned photo doesn't count.
    const t = latSenseTotals([call(0, 0, 0), call(1, 1, 0), call(0, 1, 1), call(1, 1, null)]);
    expect(compassEdge(t)).toBe(33);
  });

  it("is negative when Atlas does better, and null when it pinned nothing", () => {
    expect(compassEdge(latSenseTotals([call(0, 1, 0), call(1, 1, 1)]))).toBe(-50);
    expect(compassEdge(latSenseTotals([call(0, 0, null)]))).toBeNull();
  });

  it("reads as points with a sign, or level", () => {
    expect(edgeWords(12)).toBe("+12 points");
    expect(edgeWords(-8)).toBe("−8 points");
    expect(edgeWords(1)).toBe("+1 point");
    expect(edgeWords(0)).toBe("level");
  });
});

describe("the games side by side", () => {
  it("lists only the games played, in map order, with each one's chance", () => {
    const rows = compassRows({
      ...none,
      "four-corners": [call(2, 2, 3)],
      "north-or-south": [call(0, 0, 0), call(1, 0, null)],
    });
    expect(rows.map((r) => [r.game, r.tally.calls, r.tally.right, r.edge, r.chance])).toEqual([
      ["north-or-south", 2, 1, 0, 0.5],
      ["four-corners", 1, 1, 100, 0.25],
    ]);
  });

  it("lists nothing before any call", () => {
    expect(compassRows(none)).toEqual([]);
  });

  it("names the game you do best and worst in against Atlas", () => {
    const rows = compassRows({
      "north-or-south": [call(0, 0, 0), call(1, 1, 1)],
      "east-or-west": [call(0, 0, 1), call(1, 1, 1)],
      "four-corners": [call(0, 1, 0), call(3, 3, 3)],
    });
    expect(compassLine(rows)).toBe(
      "Against Atlas you do best in East or west? (+50 points) and worst in Four corners (−50 points).",
    );
  });

  it("says so when every game stands the same", () => {
    const rows = compassRows({
      ...none,
      "north-or-south": [call(0, 0, 0)],
      "east-or-west": [call(1, 1, 1)],
    });
    expect(compassLine(rows)).toBe("Against Atlas you stand the same in every game: level.");
  });

  it("has no line until two games have photos Atlas pinned", () => {
    expect(compassLine(compassRows({ ...none, "north-or-south": [call(0, 0, 0)] }))).toBeNull();
    const rows = compassRows({
      ...none,
      "north-or-south": [call(0, 0, 0)],
      "east-or-west": [call(1, 1, null)],
    });
    expect(rows).toHaveLength(2);
    expect(compassLine(rows)).toBeNull();
  });
});

describe("the game to practise", () => {
  it("is the one where Atlas beats you by the most, ties to the earlier game", () => {
    const rows = compassRows({
      "north-or-south": [call(0, 1, 0)],
      "east-or-west": [call(0, 0, 0)],
      "four-corners": [call(1, 2, 1)],
    });
    expect(compassWeakest(rows)?.game).toBe("north-or-south");
    expect(
      compassWeakest(compassRows({ ...none, "four-corners": [call(1, 2, 1), call(0, 0, 0)] }))
        ?.edge,
    ).toBe(-50);
  });

  it("is none while you stand level with Atlas or ahead, or it pinned nothing", () => {
    const rows = compassRows({
      ...none,
      "north-or-south": [call(0, 0, 0), call(1, 1, null)],
      "east-or-west": [call(0, 0, 1)],
    });
    expect(compassWeakest(rows)).toBeNull();
    expect(compassWeakest(compassRows({ ...none, "east-or-west": [call(0, 1, null)] }))).toBeNull();
  });
});

describe("the share", () => {
  it("is one line of shares and edges, with Four corners to play", () => {
    const rows = compassRows({
      "north-or-south": [call(0, 0, 0), call(1, 1, 0), call(0, 1, 0)],
      "east-or-west": [call(0, 0, null), call(1, 0, null)],
      "four-corners": [call(1, 2, 1)],
    });
    expect(compassShare(rows, "https://example.com/whereabout/map/?x=1#compass")).toBe(
      [
        "Whereabout · The compass games",
        "🌐 67%, level · 🧭 50% · ➕ 0%, −100 points",
        "My share of right calls, and my edge over Atlas",
        "https://example.com/whereabout/four-corners/",
      ].join("\n"),
    );
  });

  it("leaves Atlas out when it pinned none of the photos", () => {
    const rows = compassRows({
      ...none,
      "north-or-south": [call(0, 0, null)],
      "east-or-west": [call(1, 1, null)],
    });
    expect(compassShare(rows, "https://example.com/map")).toBe(
      "Whereabout · The compass games\n🌐 100% · 🧭 100%\nMy share of right calls\nhttps://example.com/four-corners",
    );
  });

  it("marks each game as Today does", () => {
    for (const { game, icon, name } of COMPASS_GAMES) {
      expect(TODAY_GAMES.find((g) => g.id === game)).toMatchObject({ icon, name });
    }
  });
});
