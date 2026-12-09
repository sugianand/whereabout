import { beforeEach, describe, expect, it } from "vitest";

import { bundledSea } from "./bundled";
import { hashSeed } from "./daily";
import {
  SEA_DAILY_KEY,
  dailySeaOrder,
  loadSeaDay,
  loadSeaDays,
  parseSeaDay,
  rememberSeaDay,
  seaCall,
  seaDailyShare,
  seaDayDone,
  seaDayResults,
  seaDaySeed,
  seaResume,
  seaSquare,
  type SeaDayCall,
} from "./seaDaily";
import { BEST_SEA_KEY, dealSea, type SeaMap } from "./toTheSea";

/** Two photos a band, Atlas's pin on the coast for each but the far ones and none for f2. */
const SEA: SeaMap = {
  c1: { km: 2, atlasKm: 3 },
  c2: { km: 5, atlasKm: 1 },
  n1: { km: 40, atlasKm: 4 },
  n2: { km: 60, atlasKm: 6 },
  i1: { km: 200, atlasKm: 5 },
  i2: { km: 300, atlasKm: 2 },
  f1: { km: 900, atlasKm: 1200 },
  f2: { km: 1500, atlasKm: null },
};

const call = (id: string, picked: SeaDayCall["picked"]): SeaDayCall => seaCall(id, picked, SEA[id]);

beforeEach(() => localStorage.clear());

describe("dailySeaOrder", () => {
  it("deals the same six photos to everyone on a day, and others on other days", () => {
    const today = dailySeaOrder(SEA, "2026-12-10");
    expect(today).toHaveLength(6);
    expect(new Set(today).size).toBe(6);
    expect(dailySeaOrder({ ...SEA }, "2026-12-10")).toEqual(today);
    const week = ["11", "12", "13", "14", "15"].map((d) => dailySeaOrder(SEA, `2026-12-${d}`));
    expect(week.some((order) => order.join() !== today.join())).toBe(true);
  });

  it("is the free game's even deal on the day's own seed", () => {
    expect(dailySeaOrder(SEA, "2026-12-10")).toEqual(
      dealSea(SEA, hashSeed("whereabout:to-the-sea:2026-12-10")),
    );
    expect(seaDaySeed("2026-12-10")).not.toBe(hashSeed("whereabout:next-door:2026-12-10"));
    expect(seaDaySeed("2026-12-10")).not.toBe(hashSeed("whereabout:2026-12-10"));
  });

  it("deals six different bundled photos, each with its distance", () => {
    const order = dailySeaOrder(bundledSea, "2026-12-10");
    expect(order).toHaveLength(6);
    expect(new Set(order).size).toBe(6);
    expect(order.every((id) => id in bundledSea)).toBe(true);
  });
});

describe("seaDayResults", () => {
  it("judges each call again from its own distances", () => {
    const results = seaDayResults([call("c1", "coast"), call("i1", "near"), call("f2", "far")]);
    expect(results.map((r) => [r.truth, r.correct, r.atlas])).toEqual([
      ["coast", true, "coast"],
      ["inland", false, "coast"],
      ["far", true, null],
    ]);
  });
});

describe("seaResume", () => {
  const order = ["c1", "n1", "i1", "f1", "c2", "f2"];

  it("picks up the kept calls while they are the day's photos in order", () => {
    const kept = [call("c1", "coast"), call("n1", "far")];
    expect(seaResume(order, kept, SEA)).toEqual(kept);
    expect(seaResume(order, undefined, SEA)).toEqual([]);
    expect(seaResume(order, [], SEA)).toEqual([]);
  });

  it("starts afresh from photos out of turn, too many calls, or distances the page doesn't have", () => {
    expect(seaResume(order, [call("n1", "near")], SEA)).toEqual([]);
    expect(seaResume(order.slice(0, 1), [call("c1", "coast"), call("n1", "near")], SEA)).toEqual(
      [],
    );
    // A forged distance would turn a wrong call right.
    expect(seaResume(order, [{ ...call("c1", "far"), km: 900 }], SEA)).toEqual([]);
    expect(seaResume(order, [{ ...call("c1", "coast"), atlasKm: null }], SEA)).toEqual([]);
    const rest = Object.fromEntries(Object.entries(SEA).filter(([id]) => id !== "c1"));
    expect(seaResume(order, [call("c1", "coast")], rest)).toEqual([]);
    expect(seaResume(["toString"], [{ ...call("c1", "coast"), id: "toString" }], SEA)).toEqual([]);
  });
});

describe("kept days", () => {
  it("keeps each call as it is made and reads the day back", () => {
    expect(loadSeaDay("2026-12-10")).toBe(null);
    rememberSeaDay("2026-12-10", [call("c1", "coast")]);
    rememberSeaDay("2026-12-10", [call("c1", "coast"), call("f2", "inland")]);
    expect(loadSeaDay("2026-12-10")).toEqual({
      calls: [
        { id: "c1", picked: "coast", km: 2, atlasKm: 3 },
        { id: "f2", picked: "inland", km: 1500, atlasKm: null },
      ],
    });
    expect(seaDayDone(loadSeaDay("2026-12-10"))).toBe(false);
    rememberSeaDay(
      "2026-12-10",
      ["c1", "c2", "n1", "n2", "i1", "i2"].map((id) => call(id, "coast")),
    );
    expect(seaDayDone(loadSeaDay("2026-12-10"))).toBe(true);
    expect(seaDayDone(null)).toBe(false);
    expect(localStorage.getItem(BEST_SEA_KEY)).toBe(null);
  });

  it("reads back only the shape it writes", () => {
    const good = { id: "c1", picked: "coast", km: 2, atlasKm: null };
    expect(parseSeaDay({ calls: [good] })).toEqual({ calls: [good] });
    for (const bad of [
      null,
      [],
      { calls: "c1" },
      { calls: [{ ...good, picked: "beach" }] },
      { calls: [{ ...good, id: "" }] },
      { calls: [{ ...good, km: -1 }] },
      { calls: [{ ...good, km: "2" }] },
      { calls: [{ ...good, atlasKm: Number.NaN }] },
      { calls: [{ ...good, atlasKm: undefined }] },
      { calls: [good, good] },
      { calls: Array.from({ length: 7 }, (_, i) => ({ ...good, id: `p${i}` })) },
    ]) {
      expect(parseSeaDay(bad)).toBe(null);
    }
  });

  it("skips malformed days and storage that isn't JSON", () => {
    localStorage.setItem(
      SEA_DAILY_KEY,
      JSON.stringify({
        "2026-12-10": { calls: [{ id: "c1", picked: "coast", km: 2, atlasKm: 3 }] },
        "2026-12-11": { calls: [{ id: "c1", picked: "sea" }] },
        "not-a-day": { calls: [] },
      }),
    );
    expect(Object.keys(loadSeaDays())).toEqual(["2026-12-10"]);
    localStorage.setItem(SEA_DAILY_KEY, "{");
    expect(loadSeaDays()).toEqual({});
  });
});

describe("seaDailyShare", () => {
  it("shares a square a photo for you and Atlas, naming no place or distance", () => {
    const results = seaDayResults([
      call("c1", "coast"),
      call("n1", "inland"),
      call("i1", "coast"),
      call("f1", "far"),
      call("c2", "coast"),
      call("f2", "near"),
    ]);
    const text = seaDailyShare("2026-12-10", results, "https://x.test/to-the-sea/daily/?a=1#b");
    expect(text).toBe(
      [
        "Whereabout · How far to the sea? · 2026-12-10",
        "🌊 3 of 6",
        "🟩🟨🟥🟩🟩🟥",
        "🟩🟨🟥🟩🟩⬜",
        "Atlas: 3 of 5 (no pin on 1)",
        "https://x.test/to-the-sea/daily/",
      ].join("\n"),
    );
    expect(text).not.toMatch(/km|mi\b|coast|inland/i);
  });

  it("leaves Atlas's rows out when it pinned none", () => {
    const results = seaDayResults([{ ...call("c1", "coast"), atlasKm: null }]);
    expect(seaDailyShare("2026-12-10", results, "https://x.test/")).toBe(
      ["Whereabout · How far to the sea? · 2026-12-10", "🌊 1 of 1", "🟩", "https://x.test/"].join(
        "\n",
      ),
    );
  });

  it("marks a call by how many bands off it was", () => {
    expect(seaSquare("near", "near")).toBe("🟩");
    expect(seaSquare("inland", "near")).toBe("🟨");
    expect(seaSquare("coast", "inland")).toBe("🟥");
    expect(seaSquare(null, "far")).toBe("⬜");
  });
});
