import { beforeEach, describe, expect, it } from "vitest";

import { continentOf } from "@/lib/continents";
import { scoreDistance } from "@/lib/geo";

import { bundledDeck, bundledLuckIds, bundledRecords } from "./bundled";
import {
  ATLAS_GO,
  ATLAS_PIN,
  BEST_LUCK_KEY,
  BEST_LUCK_PAID_KEY,
  COUNTRY_POT,
  CONTINENT_POT,
  LUCK_MAX,
  PIN_KM,
  atlasContinents,
  atlasLuck,
  atlasLuckLine,
  banked,
  initialLuck,
  loadBestLuck,
  luckContinents,
  luckHeadline,
  luckPoints,
  luckReducer,
  luckTotals,
  luckVerdict,
  rememberLuck,
  rememberLuckPaid,
  loadBestLuckPaid,
  type AtlasLuck,
  type LuckState,
} from "./pushLuck";
import type { AtlasGuess } from "./types";

beforeEach(() => localStorage.clear());

/** Atlas's read of a photo as its whole belief, pinned at `at`. */
function guess(belief: Record<string, number>, at = { lng: 0, lat: 0 }): AtlasGuess {
  const top = Object.entries(belief)
    .sort((a, b) => b[1] - a[1])
    .map(([country, p]) => ({ country, p }));
  return { ...at, confidence: top[0]?.p ?? 0, topCountries: top, belief, clues: [] };
}

const CONTINENTS = [
  "Africa",
  "Asia",
  "Europe",
  "North America",
  "South America",
  "Oceania",
] as const;
const OPTIONS = ["FR", "DE", "IT", "ES"];
const PARIS = { lng: 2.35, lat: 48.86, country: "FR" };

describe("the points", () => {
  it("pays the pot it stopped at, the pin's points on top, and nothing for a wrong step", () => {
    expect(luckPoints({ went: 1, right: true, km: null })).toBe(CONTINENT_POT);
    expect(luckPoints({ went: 2, right: true, km: null })).toBe(COUNTRY_POT);
    expect(luckPoints({ went: 3, right: true, km: 100 })).toBe(COUNTRY_POT + scoreDistance(100));
    for (const went of [1, 2, 3] as const) {
      expect(luckPoints({ went, right: false, km: went === 3 ? 1500 : null })).toBe(0);
    }
    expect(LUCK_MAX).toBe(40000);
    expect(banked({ went: 2, right: true, km: null })).toBe(true);
    expect(banked({ went: 3, right: true, km: 5 })).toBe(false);
    expect(banked({ went: 1, right: false, km: null })).toBe(false);
  });
});

describe("the photos and the continents", () => {
  it("deals photos Atlas guessed on continents a game deals, and offers just those continents", () => {
    expect(bundledLuckIds.length).toBeGreaterThanOrEqual(5);
    const byId = new Map(bundledRecords.map((r) => [r.photo.id, r]));
    const continents = luckContinents(bundledDeck.regions);
    expect(continents).not.toContain("Antarctica");
    for (const id of bundledLuckIds) {
      const r = byId.get(id)!;
      expect(r.atlas).not.toBeNull();
      expect(continents).toContain(continentOf(r.photo.country));
    }
  });
});

describe("atlasContinents", () => {
  it("sums Atlas's countries by continent, highest first", () => {
    const read = atlasContinents(guess({ FR: 0.3, DE: 0.3, JP: 0.4 }), CONTINENTS);
    expect(read[0]).toEqual({ continent: "Europe", p: 0.6 });
    expect(read[1]!.continent).toBe("Asia");
    expect(read[1]!.p).toBeCloseTo(0.4);
  });
});

describe("atlasLuck", () => {
  it("stops at a wrong continent", () => {
    expect(atlasLuck(guess({ JP: 0.9 }), CONTINENTS, OPTIONS, PARIS)).toMatchObject({
      continent: "Asia",
      went: 1,
      right: false,
      country: null,
    });
  });

  it("banks the continent when it isn't sure enough of the country", () => {
    const run = atlasLuck(guess({ FR: 0.3, DE: 0.3, IT: 0.3 }), CONTINENTS, OPTIONS, PARIS);
    expect(run).toMatchObject({ continent: "Europe", went: 1, right: true });
    expect(0.3 / 0.9).toBeLessThan(ATLAS_GO);
  });

  it("names the country, and banks it when not sure enough to pin", () => {
    const run = atlasLuck(guess({ FR: 0.4, JP: 0.05 }), CONTINENTS, OPTIONS, PARIS);
    expect(run).toMatchObject({ country: "FR", went: 2, right: true });
    expect(0.4).toBeLessThan(ATLAS_PIN);
    expect(atlasLuck(guess({ DE: 0.9 }), CONTINENTS, OPTIONS, PARIS)).toMatchObject({
      country: "DE",
      went: 2,
      right: false,
    });
  });

  it("pins when sure, keeping the pot within 1,000 km", () => {
    const near = atlasLuck(
      guess({ FR: 0.8 }, { lng: 4.83, lat: 45.76 }),
      CONTINENTS,
      OPTIONS,
      PARIS,
    );
    expect(near).toMatchObject({ went: 3, right: true, at: { lng: 4.83, lat: 45.76 } });
    expect(near.km).toBeLessThan(PIN_KM);
    const far = atlasLuck(guess({ FR: 0.8 }, { lng: 30, lat: 60 }), CONTINENTS, OPTIONS, PARIS);
    expect(far).toMatchObject({ went: 3, right: false });
    expect(far.km).toBeGreaterThan(PIN_KM);
  });

  it("plays every real photo without the answer, from its own belief", () => {
    const byId = new Map(bundledRecords.map((r) => [r.photo.id, r]));
    const continents = luckContinents(bundledDeck.regions);
    for (const id of bundledLuckIds) {
      const r = byId.get(id)!;
      const run = atlasLuck(r.atlas!, continents, OPTIONS, r.photo);
      expect(continents).toContain(run.continent);
      expect(luckPoints(run)).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("luckReducer", () => {
  const order = ["a", "b"];
  const atlas: AtlasLuck = {
    continent: "Europe",
    country: "FR",
    at: null,
    went: 2,
    right: true,
    km: null,
  };

  it("runs a photo to a pin, a second to a bank, and finishes", () => {
    let s: LuckState = luckReducer(initialLuck, { type: "start", order });
    expect(s).toMatchObject({ phase: "playing", index: 0, step: 1 });
    // Banking needs a pot; a pin needs the third step.
    expect(luckReducer(s, { type: "bank", atlas })).toBe(s);
    expect(luckReducer(s, { type: "pinned", pin: PARIS })).toBe(s);
    s = luckReducer(s, { type: "continent", picked: "Europe", truth: "Europe", atlas });
    expect(s).toMatchObject({ step: 2 });
    expect(
      luckReducer(s, { type: "country", picked: "JP", options: OPTIONS, truth: "FR", atlas }),
    ).toBe(s);
    s = luckReducer(s, { type: "country", picked: "FR", options: OPTIONS, truth: "FR", atlas });
    expect(s).toMatchObject({ step: 3, pin: null });
    expect(luckReducer(s, { type: "guess", truth: PARIS, atlas })).toBe(s);
    s = luckReducer(s, { type: "pinned", pin: { lng: 2.35, lat: 48.86 } });
    s = luckReducer(s, { type: "guess", truth: PARIS, atlas });
    expect(s).toMatchObject({
      phase: "answered",
      result: {
        id: "a",
        play: { went: 3, right: true, km: 0 },
        points: 8000,
        at: { lng: 2.35, lat: 48.86 },
      },
    });

    s = luckReducer(s, { type: "next" });
    s = luckReducer(s, { type: "continent", picked: "Europe", truth: "Europe", atlas });
    s = luckReducer(s, { type: "bank", atlas });
    expect(s).toMatchObject({
      phase: "answered",
      result: { id: "b", play: { went: 1, right: true }, points: 1000, at: null },
    });
    s = luckReducer(s, { type: "next" });
    expect(s.phase).toBe("finished");
    if (s.phase !== "finished") return;
    expect(luckTotals(s.results)).toEqual({
      you: 9000,
      atlas: 6000,
      allTheWay: 1,
      atlasAllTheWay: 0,
    });
  });

  it("loses the pot on a wrong continent, country or far pin", () => {
    const start = luckReducer(initialLuck, { type: "start", order });
    const wrongContinent = luckReducer(start, {
      type: "continent",
      picked: "Asia",
      truth: "Europe",
      atlas,
    });
    expect(wrongContinent).toMatchObject({
      result: { play: { went: 1, right: false }, points: 0 },
    });
    let s = luckReducer(start, { type: "continent", picked: "Europe", truth: "Europe", atlas });
    const wrongCountry = luckReducer(s, {
      type: "country",
      picked: "DE",
      options: OPTIONS,
      truth: "FR",
      atlas,
    });
    expect(wrongCountry).toMatchObject({ result: { play: { went: 2, right: false }, points: 0 } });
    s = luckReducer(s, { type: "country", picked: "FR", options: OPTIONS, truth: "FR", atlas });
    s = luckReducer(s, { type: "pinned", pin: { lng: 30, lat: 60 } });
    s = luckReducer(s, { type: "guess", truth: PARIS, atlas });
    expect(s).toMatchObject({ result: { play: { went: 3, right: false }, points: 0 } });
  });

  it("deals nothing from no photos, and picks a game up after photos played", () => {
    expect(luckReducer(initialLuck, { type: "start", order: [] })).toEqual({ phase: "none" });
    const played = {
      id: "a",
      play: { went: 1, right: true, km: null },
      points: 1000,
      at: null,
      atlas: null,
    } as const;
    expect(luckReducer(initialLuck, { type: "start", order, from: [played] })).toMatchObject({
      phase: "playing",
      index: 1,
      step: 1,
    });
  });
});

describe("words", () => {
  it("heads each answer and says Atlas's run", () => {
    expect(luckHeadline({ went: 2, right: true, km: null }, "km")).toBe("Banked 3,000");
    expect(luckHeadline({ went: 2, right: false, km: null }, "km")).toBe(
      "Lost the pot: wrong country",
    );
    expect(luckHeadline({ went: 1, right: false, km: null }, "km")).toBe(
      "Lost the pot: wrong continent",
    );
    expect(luckHeadline({ went: 3, right: true, km: 12 }, "km")).toBe(
      `+${(3000 + scoreDistance(12)).toLocaleString("en-US")}: your pin was 12 km away`,
    );
    expect(luckHeadline({ went: 3, right: false, km: 1500 }, "km")).toMatch(
      /^Lost the pot: your pin was 1,500 km away$/,
    );
    expect(atlasLuckLine(null, "km")).toBe("Atlas sat this one out.");
    expect(
      atlasLuckLine(
        { continent: "Asia", country: null, at: null, went: 1, right: false, km: null },
        "km",
      ),
    ).toBe("Atlas said Asia: wrong, 0.");
    expect(
      atlasLuckLine(
        { continent: "Europe", country: null, at: null, went: 1, right: true, km: null },
        "km",
      ),
    ).toBe("Atlas said Europe and banked 1,000.");
    expect(
      atlasLuckLine(
        { continent: "Europe", country: "FR", at: PARIS, went: 3, right: true, km: 12 },
        "km",
      ),
    ).toBe(
      `Atlas said Europe, then France, then pinned 12 km away: +${(3000 + scoreDistance(12)).toLocaleString("en-US")}.`,
    );
    expect(luckVerdict(2, 1)).toBe("You beat Atlas");
    expect(luckVerdict(1, 2)).toBe("Atlas wins this one");
    expect(luckVerdict(1, 1)).toBe("Level with Atlas");
  });
});

describe("the best game", () => {
  it("keeps a better game only, and refuses junk", () => {
    expect(loadBestLuck()).toBe(0);
    expect(rememberLuck(12000)).toBe(12000);
    expect(rememberLuck(9000)).toBe(12000);
    expect(loadBestLuck()).toBe(12000);
    for (const junk of ["40001", "-1", "1.5", '"x"', "{"]) {
      localStorage.setItem(BEST_LUCK_KEY, junk);
      expect(loadBestLuck()).toBe(0);
    }
  });
});

describe("the most photos paid all the way", () => {
  it("keeps a higher count only, up to a game's photos, and refuses junk", () => {
    expect(loadBestLuckPaid()).toBe(0);
    expect(rememberLuckPaid(0)).toBe(0);
    expect(localStorage.getItem(BEST_LUCK_PAID_KEY)).toBeNull();
    expect(rememberLuckPaid(3)).toBe(3);
    expect(rememberLuckPaid(2)).toBe(3);
    expect(rememberLuckPaid(6)).toBe(3);
    expect(rememberLuckPaid(5)).toBe(5);
    expect(loadBestLuckPaid()).toBe(5);
    for (const junk of ["6", "-1", "2.5", '"x"', "{"]) {
      localStorage.setItem(BEST_LUCK_PAID_KEY, junk);
      expect(loadBestLuckPaid()).toBe(0);
    }
  });
});
