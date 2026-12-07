import { beforeEach, describe, expect, it } from "vitest";

import { continentOf } from "@/lib/continents";
import { haversineKm, type LngLat } from "@/lib/geo";

import { bundledById, bundledRecords } from "./bundled";
import { mulberry32 } from "./daily";
import type { GameRecord } from "./deck";
import {
  BEST_NEXT_DOOR_KEY,
  MIN_GAP_KM,
  MIN_NEAR_KM,
  MIN_RATIO,
  NEAR_RANK,
  NEXT_DOOR_CHOICES,
  NEXT_DOOR_ROUNDS,
  atlasNextDoor,
  atlasNextDoorScore,
  dealNextDoor,
  initialNextDoor,
  judgeNextDoor,
  loadBestNextDoor,
  nextDoorReducer,
  nextDoorScore,
  nextDoorSets,
  rememberNextDoor,
  type NextDoorRound,
  type NextDoorState,
} from "./nextDoor";
import type { AtlasGuess } from "./types";

const at = (lat: number, lng: number): LngLat => ({ lat, lng });
const pin = (lat: number, lng: number): AtlasGuess => ({
  lat,
  lng,
  confidence: 0.5,
  topCountries: [],
  clues: [],
});
const where = (id: string): LngLat => {
  const { lat, lng } = bundledById.get(id)!.photo;
  return { lat, lng };
};

describe("nextDoorSets", () => {
  const sets = nextDoorSets(bundledRecords);

  it("makes a set for most of the real catalog, each with one clear neighbour", () => {
    expect(sets.length).toBeGreaterThan(bundledRecords.length / 2);
    for (const { anchor, ids } of sets) {
      expect(ids).toHaveLength(NEXT_DOOR_CHOICES);
      expect([...ids].sort()).toEqual(ids);
      expect(new Set([anchor, ...ids]).size).toBe(NEXT_DOOR_CHOICES + 1);
      const km = ids.map((id) => haversineKm(where(anchor), where(id))).sort((a, b) => a - b);
      expect(km[0]).toBeGreaterThanOrEqual(MIN_NEAR_KM);
      expect(km[1]).toBeGreaterThanOrEqual(km[0] * MIN_RATIO);
      expect(km[1]).toBeGreaterThanOrEqual(km[0] + MIN_GAP_KM);
    }
  });

  it("takes the neighbour from the photo's nearest few", () => {
    for (const { anchor, ids } of sets.slice(0, 60)) {
      const ranked = bundledRecords
        .filter((r) => r.photo.id !== anchor && r.atlas !== null)
        .map((r) => ({ id: r.photo.id, km: haversineKm(where(anchor), where(r.photo.id)) }))
        .filter((o) => o.km >= MIN_NEAR_KM)
        .sort((a, b) => a.km - b.km || a.id.localeCompare(b.id))
        .slice(0, NEAR_RANK)
        .map((o) => o.id);
      const nearest = [...ids].sort(
        (a, b) => haversineKm(where(anchor), where(a)) - haversineKm(where(anchor), where(b)),
      )[0];
      expect(ranked).toContain(nearest);
    }
  });

  it("keeps the far photos on the photo's continent where it has enough", () => {
    const local = sets.filter(({ anchor, ids }) => {
      const continent = continentOf(bundledById.get(anchor)!.photo.country);
      return ids.every((id) => continentOf(bundledById.get(id)!.photo.country) === continent);
    });
    expect(local.length).toBeGreaterThan(sets.length / 2);
  });

  it("makes the same sets every build, and none without a pin or anything far enough", () => {
    expect(nextDoorSets(bundledRecords)).toEqual(sets);
    const record = (id: string, lat: number, lng: number, pinned = true): GameRecord => ({
      photo: { ...bundledRecords[0].photo, id, lat, lng, country: "FR" },
      atlas: pinned ? pin(lat, lng) : null,
    });
    // Three photos within 400 km: nothing is far enough to stand against the neighbour.
    expect(nextDoorSets([record("a", 48, 2), record("b", 49, 2), record("c", 50, 3)])).toEqual([]);
    const spread = [
      record("a", 48, 2),
      record("b", 48.5, 2.5),
      record("c", 40, -4),
      record("d", 52, 13),
      record("e", 41, 12, false),
    ];
    const made = nextDoorSets(spread);
    expect(made.map((s) => s.anchor)).toContain("a");
    expect(made.find((s) => s.anchor === "a")!.ids).toEqual(["b", "c", "d"]);
    expect(made.flatMap((s) => [s.anchor, ...s.ids])).not.toContain("e");
  });
});

describe("dealNextDoor", () => {
  const sets = nextDoorSets(bundledRecords);

  it("deals whole games from the real catalog, never a photo twice", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const rounds = dealNextDoor(sets, mulberry32(seed));
      expect(rounds).toHaveLength(NEXT_DOOR_ROUNDS);
      const ids = rounds.flatMap((r) => [r.anchor, ...r.ids]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const round of rounds) {
        const set = sets.find((s) => s.anchor === round.anchor)!;
        expect([...round.ids].sort()).toEqual(set.ids);
      }
    }
  });

  it("puts the neighbour in every position, and deals the same from the same randomness", () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      for (const { anchor, ids } of dealNextDoor(sets, mulberry32(seed))) {
        const km = ids.map((id) => haversineKm(where(anchor), where(id)));
        seen.add(km.indexOf(Math.min(...km)));
      }
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
    expect(dealNextDoor(sets, mulberry32(7))).toEqual(dealNextDoor(sets, mulberry32(7)));
  });

  it("deals fewer when the sets run out, skipping overlapping and malformed sets", () => {
    const rounds = dealNextDoor(
      [
        { anchor: "a", ids: ["b", "c", "d"] },
        { anchor: "b", ids: ["e", "f", "g"] },
        { anchor: "h", ids: ["i", "j"] },
        { anchor: "k", ids: ["k", "l", "m"] },
        { anchor: "n", ids: ["o", "p", "q"] },
      ],
      mulberry32(3),
    );
    expect(rounds.map((r) => r.anchor).sort()).toEqual(
      rounds.some((r) => r.anchor === "a") ? ["a", "n"] : ["b", "n"],
    );
  });
});

describe("Atlas's tap", () => {
  it("taps the photo it pinned nearest its pin for the first, the first on a tie", () => {
    const anchor = pin(48, 2);
    expect(atlasNextDoor(anchor, [pin(40, -4), pin(49, 2), pin(52, 13)])).toEqual({
      index: 1,
      km: expect.closeTo(haversineKm(anchor, pin(49, 2)), 6),
    });
    expect(atlasNextDoor(anchor, [pin(49, 2), pin(49, 2)])!.index).toBe(0);
  });

  it("sits out when it didn't pin all four", () => {
    expect(atlasNextDoor(null, [pin(1, 1), pin(2, 2), pin(3, 3)])).toBeNull();
    expect(atlasNextDoor(pin(0, 0), [pin(1, 1), null, pin(3, 3)])).toBeNull();
    expect(atlasNextDoor(pin(0, 0), [])).toBeNull();
  });
});

describe("judgeNextDoor", () => {
  const round: NextDoorRound = { anchor: "a", ids: ["b", "c", "d"] };
  const places = [at(40, -4), at(48.9, 2.3), at(52.5, 13.4)];

  it("judges your tap and Atlas's against the photo taken nearest the first", () => {
    const wrong = judgeNextDoor(round, 0, at(48, 2), places, pin(45, 0), [
      pin(46, 1),
      pin(30, 30),
      pin(50, 10),
    ])!;
    expect(wrong).toMatchObject({ answer: 1, pick: 0, correct: false, atlasCorrect: false });
    expect(wrong.atlas!.index).toBe(0);
    expect(wrong.km).toHaveLength(3);
    expect(wrong.km[1]).toBeCloseTo(haversineKm(at(48, 2), places[1]), 6);

    const right = judgeNextDoor(round, 1, at(48, 2), places, null, [])!;
    expect(right).toMatchObject({ answer: 1, correct: true, atlas: null, atlasCorrect: null });
  });

  it("refuses a tap off the board, places that don't fit and a dead heat", () => {
    expect(judgeNextDoor(round, 3, at(48, 2), places, null, [])).toBeNull();
    expect(judgeNextDoor(round, 0.5, at(48, 2), places, null, [])).toBeNull();
    expect(judgeNextDoor(round, 0, at(48, 2), places.slice(0, 2), null, [])).toBeNull();
    expect(
      judgeNextDoor(round, 0, at(0, 0), [at(0, 10), at(0, -10), at(50, 50)], null, []),
    ).toBeNull();
    expect(judgeNextDoor(round, 0, at(NaN, 0), places, null, [])).toBeNull();
  });
});

describe("nextDoorReducer", () => {
  const rounds: NextDoorRound[] = [
    { anchor: "a", ids: ["b", "c", "d"] },
    { anchor: "e", ids: ["f", "g", "h"] },
  ];
  const places = [at(40, -4), at(48.9, 2.3), at(52.5, 13.4)];
  const picked = (pick: number) =>
    ({
      type: "picked",
      pick,
      anchor: at(48, 2),
      places,
      atlasAnchor: pin(48, 2),
      atlas: [pin(40, -4), pin(48.9, 2.3), pin(52.5, 13.4)],
    }) as const;

  it("plays a game through to the end", () => {
    let state: NextDoorState = nextDoorReducer(initialNextDoor, { type: "start", rounds });
    expect(state.phase).toBe("picking");
    state = nextDoorReducer(state, picked(1));
    expect(state.phase).toBe("answered");
    expect(nextDoorReducer(state, picked(0))).toBe(state);
    state = nextDoorReducer(state, { type: "next" });
    expect(state).toMatchObject({ phase: "picking", index: 1 });
    state = nextDoorReducer(state, picked(2));
    state = nextDoorReducer(state, { type: "next" });
    expect(state.phase).toBe("finished");
    if (state.phase !== "finished") return;
    expect(nextDoorScore(state.results)).toBe(1);
    expect(atlasNextDoorScore(state.results)).toEqual({ right: 2, played: 2 });
  });

  it("ignores a tap it can't judge, and finishes at once with nothing dealt", () => {
    const state = nextDoorReducer(initialNextDoor, { type: "start", rounds });
    expect(nextDoorReducer(state, { ...picked(1), places: places.slice(0, 1) })).toBe(state);
    expect(nextDoorReducer(state, { type: "next" })).toBe(state);
    expect(nextDoorReducer(initialNextDoor, { type: "start", rounds: [] }).phase).toBe("finished");
  });

  it("counts Atlas only on the rounds it played", () => {
    let state: NextDoorState = nextDoorReducer(initialNextDoor, { type: "start", rounds });
    state = nextDoorReducer(state, { ...picked(1), atlasAnchor: null });
    state = nextDoorReducer(state, { type: "next" });
    state = nextDoorReducer(state, picked(1));
    if (state.phase !== "answered") throw new Error("not answered");
    expect(atlasNextDoorScore(state.results)).toEqual({ right: 1, played: 1 });
  });
});

describe("the best game", () => {
  beforeEach(() => localStorage.clear());

  it("keeps a whole game's right taps when they beat the best", () => {
    expect(loadBestNextDoor()).toBe(0);
    expect(rememberNextDoor(5, NEXT_DOOR_ROUNDS)).toBe(5);
    expect(rememberNextDoor(3, NEXT_DOOR_ROUNDS)).toBe(5);
    expect(rememberNextDoor(8, 4)).toBe(5);
    expect(rememberNextDoor(7, NEXT_DOOR_ROUNDS)).toBe(7);
    expect(loadBestNextDoor()).toBe(7);
  });

  it("refuses junk", () => {
    for (const junk of ["9", "-1", "2.5", '"6"', "{", "null"]) {
      localStorage.setItem(BEST_NEXT_DOOR_KEY, junk);
      expect(loadBestNextDoor()).toBe(0);
    }
  });
});
