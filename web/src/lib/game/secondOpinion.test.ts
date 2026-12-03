import { beforeEach, describe, expect, it } from "vitest";

import { haversineKm, scoreDistance } from "@/lib/geo";

import { bundledRecords, bundledSecondIds } from "./bundled";
import type { GameRecord } from "./deck";
import {
  BEST_SECOND_KEY,
  BEST_SECOND_SHARP_KEY,
  LEVEL_KM,
  SECOND_MAX,
  SECOND_PHOTO_POINTS,
  atlasPick,
  atlasPickLine,
  helped,
  hurt,
  initialSecond,
  loadBestSecond,
  loadBestSecondSharp,
  rememberSecond,
  rememberSecondSharp,
  secondAtlasLine,
  secondIds,
  secondMovedLine,
  secondReducer,
  secondRound,
  secondTotals,
  secondVerdict,
  secondVerdictLine,
  secondYouLine,
  sharpMoves,
  type SecondRound,
  type SecondState,
} from "./secondOpinion";
import type { AtlasGuess } from "./types";

const LONDON = { lng: -0.1276, lat: 51.5072 };
const PARIS = { lng: 2.3522, lat: 48.8566 };
const MADRID = { lng: -3.7038, lat: 40.4168 };
const TOKYO = { lng: 139.6917, lat: 35.6895 };

const guess = (over: Partial<AtlasGuess> = {}): AtlasGuess => ({
  ...PARIS,
  confidence: 0.5,
  topCountries: [],
  clues: [],
  ...over,
});

const rec = (id: string, atlas: AtlasGuess | null): GameRecord =>
  ({ photo: { id, ...LONDON }, atlas }) as unknown as GameRecord;

describe("secondIds", () => {
  it("deals every photo Atlas pinned, in order, and none it sat out", () => {
    expect(secondIds([rec("a", guess()), rec("b", null), rec("c", guess())])).toEqual(["a", "c"]);
  });

  it("deals a game's worth from the real catalog, each one pinned by Atlas", () => {
    expect(bundledSecondIds.length).toBeGreaterThanOrEqual(5);
    const byId = new Map(bundledRecords.map((r) => [r.photo.id, r]));
    for (const id of bundledSecondIds) expect(byId.get(id)?.atlas).toBeTruthy();
  });
});

describe("atlasPick", () => {
  it("names the country Atlas gave the most, whatever order it was listed in", () => {
    const g = guess({
      topCountries: [
        { country: "ES", p: 0.2 },
        { country: "FR", p: 0.72 },
      ],
    });
    expect(atlasPick(g)).toEqual({ country: "FR", p: 0.72 });
    expect(atlasPickLine(g)).toBe("Atlas picked France, 72% sure.");
  });

  it("falls back to Atlas's confidence when it listed no country", () => {
    expect(atlasPick(guess({ confidence: 0.4 }))).toEqual({ country: null, p: 0.4 });
    expect(atlasPickLine(guess({ confidence: 0.4 }))).toBe("Atlas was 40% sure of its pin.");
  });

  it("says only where it pinned when it gave nothing at all", () => {
    expect(atlasPick(guess({ confidence: 0 }))).toBeNull();
    expect(atlasPickLine(guess({ confidence: 0 }))).toBe("Atlas pinned it here.");
  });

  it("reads every real photo's pick as a share between 0 and 1", () => {
    for (const r of bundledRecords) {
      if (!r.atlas) continue;
      const pick = atlasPick(r.atlas);
      if (pick) {
        expect(pick.p).toBeGreaterThan(0);
        expect(pick.p).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe("secondRound", () => {
  it("scores a moved pin by its own distance, and Atlas's by its own", () => {
    const r = secondRound("x", LONDON, MADRID, PARIS, false);
    expect(r.km).toBeCloseTo(haversineKm(LONDON, PARIS));
    expect(r.score).toBe(scoreDistance(haversineKm(LONDON, PARIS)));
    expect(r.atlasKm).toBeCloseTo(haversineKm(MADRID, PARIS));
    expect(r.atlasScore).toBe(scoreDistance(haversineKm(MADRID, PARIS)));
    expect(helped(r)).toBe(true);
    expect(hurt(r)).toBe(false);
  });

  it("scores a kept pin exactly as Atlas's, at Atlas's place, never helping or hurting", () => {
    const r = secondRound("x", TOKYO, MADRID, PARIS, true);
    expect(r.at).toEqual(MADRID);
    expect(r.km).toBe(r.atlasKm);
    expect(r.score).toBe(r.atlasScore);
    expect(helped(r)).toBe(false);
    expect(hurt(r)).toBe(false);
  });

  it("counts a moved pin further than Atlas's as hurting", () => {
    const r = secondRound("x", TOKYO, LONDON, PARIS, false);
    expect(hurt(r)).toBe(true);
    expect(helped(r)).toBe(false);
  });

  it("scores a pin right on the place the most a photo can", () => {
    expect(secondRound("x", PARIS, LONDON, PARIS, false).score).toBe(SECOND_PHOTO_POINTS);
    expect(SECOND_MAX).toBe(5 * SECOND_PHOTO_POINTS);
  });
});

describe("secondReducer", () => {
  const order = ["a", "b"];
  const start = () => secondReducer(initialSecond, { type: "start", order });

  it("starts on the first photo with no pin, and needs one to guess", () => {
    const s = start();
    expect(s).toMatchObject({ phase: "guessing", index: 0, pin: null });
    expect(secondReducer(s, { type: "guess", atlas: MADRID, truth: PARIS })).toBe(s);
  });

  it("keeps Atlas's pin with no pin of yours, and over one you dropped", () => {
    const kept = secondReducer(start(), { type: "keep", atlas: MADRID, truth: PARIS });
    expect(kept).toMatchObject({ phase: "answered", round: { id: "a", kept: true, at: MADRID } });

    const pinned = secondReducer(start(), { type: "pinned", pin: TOKYO });
    const over = secondReducer(pinned, { type: "keep", atlas: MADRID, truth: PARIS });
    expect(over).toMatchObject({ phase: "answered", round: { kept: true, at: MADRID } });
  });

  it("guesses with your pin, then moves on and finishes", () => {
    let s: SecondState = secondReducer(start(), { type: "pinned", pin: LONDON });
    s = secondReducer(s, { type: "guess", atlas: MADRID, truth: PARIS });
    expect(s).toMatchObject({ phase: "answered", round: { id: "a", kept: false, at: LONDON } });
    // A pin or a second guess on the answer changes nothing.
    expect(secondReducer(s, { type: "pinned", pin: TOKYO })).toBe(s);
    expect(secondReducer(s, { type: "keep", atlas: MADRID, truth: PARIS })).toBe(s);
    s = secondReducer(s, { type: "next" });
    expect(s).toMatchObject({ phase: "guessing", index: 1, pin: null });
    s = secondReducer(s, { type: "keep", atlas: MADRID, truth: PARIS });
    s = secondReducer(s, { type: "next" });
    expect(s.phase).toBe("finished");
    if (s.phase === "finished") expect(s.results.map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("picks a game up after the photos already played", () => {
    const done = [secondRound("a", LONDON, MADRID, PARIS, false)];
    const s = secondReducer(initialSecond, { type: "start", order, from: done });
    expect(s).toMatchObject({ phase: "guessing", index: 1, results: done });
    const all = [...done, secondRound("b", LONDON, MADRID, PARIS, true)];
    expect(secondReducer(initialSecond, { type: "start", order, from: all }).phase).toBe(
      "finished",
    );
  });
});

describe("the words", () => {
  const nearer = secondRound("a", LONDON, MADRID, PARIS, false);
  const further = secondRound("b", TOKYO, MADRID, PARIS, false);
  const kept = secondRound("c", TOKYO, MADRID, PARIS, true);

  it("says who was nearer on a photo, and by how much", () => {
    const by = Math.round(nearer.atlasKm - nearer.km).toLocaleString("en-US");
    expect(secondVerdict(nearer, "km")).toBe(`Your pin was ${by} km nearer than Atlas's`);
    expect(secondVerdict(further, "km")).toMatch(/^Atlas's pin was [\d,]+ km nearer than yours$/);
    expect(secondVerdict(kept, "km")).toBe("You kept Atlas's pin");
    const level: SecondRound = { ...nearer, km: nearer.atlasKm };
    expect(secondVerdict(level, "km")).toBe("As near as Atlas's pin");
    // Under a kilometre apart is level, never "0 m nearer", and counts neither way.
    const close: SecondRound = { ...nearer, km: nearer.atlasKm + 0.3 };
    expect(secondVerdict(close, "km")).toBe("As near as Atlas's pin");
    expect(helped(close) || hurt(close)).toBe(false);
    expect(helped({ ...nearer, km: nearer.atlasKm - LEVEL_KM })).toBe(true);
  });

  it("gives each side's distance and points", () => {
    expect(secondYouLine(nearer, "km")).toMatch(/^Your pin was [\d,]+ km away: [\d,]+ points\.$/);
    expect(secondYouLine(kept, "km")).toMatch(/^Atlas's pin, which you kept, was [\d,]+ km away/);
    expect(secondAtlasLine(nearer, "mi")).toMatch(/^Atlas's pin was [\d,]+ mi away: [\d,]+ points/);
  });

  it("totals a game and counts the pins moved, nearer and further", () => {
    const results = [nearer, further, kept];
    const totals = secondTotals(results);
    expect(totals).toMatchObject({ moved: 2, helped: 1, hurt: 1 });
    expect(totals.you).toBe(nearer.score + further.score + kept.score);
    expect(totals.atlas).toBe(nearer.atlasScore + further.atlasScore + kept.atlasScore);
    expect(secondMovedLine(results)).toBe(
      "You moved 2 of 3 pins: 1 landed nearer than Atlas's, 1 further.",
    );
    expect(secondMovedLine([kept, kept])).toBe("You kept all 2 of Atlas's pins.");
    expect(secondMovedLine([])).toBeNull();
    const level: SecondRound = { ...nearer, km: nearer.atlasKm };
    expect(secondMovedLine([level])).toBe(
      "You moved 1 of 1 pin: 0 landed nearer than Atlas's, 0 further, 1 level.",
    );
  });

  it("says who won a game", () => {
    expect(secondVerdictLine([kept])).toBe("Level with Atlas.");
    expect(secondVerdictLine([nearer])).toMatch(/^You beat Atlas by [\d,]+\.$/);
    expect(secondVerdictLine([further])).toMatch(/^Atlas wins by [\d,]+\.$/);
  });
});

describe("the best", () => {
  beforeEach(() => localStorage.clear());

  it("keeps a better game and refuses a worse one or junk", () => {
    expect(loadBestSecond()).toBe(0);
    expect(rememberSecond(12000)).toBe(12000);
    expect(rememberSecond(9000)).toBe(12000);
    expect(rememberSecond(SECOND_MAX + 1)).toBe(12000);
    expect(rememberSecond(1.5)).toBe(12000);
    expect(localStorage.getItem(BEST_SECOND_KEY)).toBe("12000");
    localStorage.setItem(BEST_SECOND_KEY, "lots");
    expect(loadBestSecond()).toBe(0);
    localStorage.setItem(BEST_SECOND_KEY, String(SECOND_MAX + 1));
    expect(loadBestSecond()).toBe(0);
  });
});

describe("sharpMoves", () => {
  // The photo was taken in London and Atlas pinned Paris: Madrid is further, a pin in London nearer.
  const kept = secondRound("k", PARIS, PARIS, LONDON, true);
  const nearer = secondRound("n", LONDON, PARIS, LONDON, false);
  const further = secondRound("f", MADRID, PARIS, LONDON, false);
  const level = secondRound("l", PARIS, PARIS, LONDON, false);

  it("counts the moved pins when every one landed nearer, kept pins aside", () => {
    expect(sharpMoves([])).toBe(0);
    expect(sharpMoves([kept, kept])).toBe(0);
    expect(sharpMoves([nearer, kept, nearer, nearer, kept])).toBe(3);
  });

  it("counts none once a moved pin landed further or level", () => {
    expect(sharpMoves([nearer, nearer, nearer, further])).toBe(0);
    expect(sharpMoves([nearer, nearer, nearer, level])).toBe(0);
  });
});

describe("the most pins moved nearer", () => {
  beforeEach(() => localStorage.clear());

  it("keeps a higher count only, up to a game's photos, and refuses junk", () => {
    expect(loadBestSecondSharp()).toBe(0);
    expect(rememberSecondSharp(0)).toBe(0);
    expect(localStorage.getItem(BEST_SECOND_SHARP_KEY)).toBeNull();
    expect(rememberSecondSharp(2)).toBe(2);
    expect(rememberSecondSharp(1)).toBe(2);
    expect(rememberSecondSharp(6)).toBe(2);
    expect(rememberSecondSharp(2.5)).toBe(2);
    expect(rememberSecondSharp(4)).toBe(4);
    expect(loadBestSecondSharp()).toBe(4);
    for (const junk of ["6", "0", "-1", "2.5", '"3"', "{"]) {
      localStorage.setItem(BEST_SECOND_SHARP_KEY, junk);
      expect(loadBestSecondSharp()).toBe(0);
    }
  });
});
