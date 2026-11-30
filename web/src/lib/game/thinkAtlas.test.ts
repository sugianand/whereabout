import { beforeEach, describe, expect, it } from "vitest";

import { bundledRecords, bundledThinkIds } from "./bundled";
import type { GameRecord } from "./deck";
import {
  BEST_THINK_KEY,
  THINK_MAX,
  THINK_MISS_KM,
  THINK_PHOTO_POINTS,
  initialThink,
  loadBestThink,
  rememberThink,
  thinkAnswerLine,
  thinkAnswerTotalLine,
  thinkIds,
  thinkReads,
  thinkReducer,
  thinkRound,
  thinkTotals,
  thinkVerdict,
  thinkYouLine,
  type ThinkState,
} from "./thinkAtlas";
import { haversineKm, scoreDistance } from "@/lib/geo";

const LONDON = { lng: -0.1276, lat: 51.5072 };
const PARIS = { lng: 2.3522, lat: 48.8566 };
const MADRID = { lng: -3.7038, lat: 40.4168 };
const TOKYO = { lng: 139.6917, lat: 35.6895 };

/** A record whose photo was taken at `at` and that Atlas pinned at `atlas` (or never did). */
const rec = (id: string, at: { lng: number; lat: number }, atlas: typeof at | null): GameRecord =>
  ({
    photo: { id, ...at },
    atlas: atlas ? { ...atlas, confidence: 0.5, topCountries: [], clues: [] } : null,
  }) as unknown as GameRecord;

describe("thinkIds", () => {
  it("keeps only photos Atlas pinned at least the miss bar away", () => {
    const records = [
      rec("near", LONDON, PARIS), // about 340 km: too near to deal
      rec("far", LONDON, MADRID), // about 1,260 km
      rec("none", LONDON, null),
      rec("way-off", TOKYO, LONDON),
    ];
    expect(thinkIds(records)).toEqual(["far", "way-off"]);
  });

  it("deals from the real catalog only photos Atlas missed by the bar or more", () => {
    expect(bundledThinkIds.length).toBeGreaterThanOrEqual(5);
    const byId = new Map(bundledRecords.map((r) => [r.photo.id, r]));
    for (const id of bundledThinkIds) {
      const r = byId.get(id)!;
      expect(haversineKm(r.atlas!, r.photo)).toBeGreaterThanOrEqual(THINK_MISS_KM);
    }
  });
});

describe("thinkRound", () => {
  it("scores the pin by its distance to Atlas's, and the right answer by Atlas's miss", () => {
    const r = thinkRound("a", PARIS, MADRID, LONDON);
    expect(r.km).toBeCloseTo(haversineKm(PARIS, MADRID));
    expect(r.score).toBe(scoreDistance(r.km));
    expect(r.missKm).toBeCloseTo(haversineKm(LONDON, MADRID));
    expect(r.answerScore).toBe(scoreDistance(r.missKm));
    // Paris is nearer Madrid than London is, so the pin read Atlas better than the answer.
    expect(r.score).toBeGreaterThan(r.answerScore);
    expect(thinkVerdict(r)).toBe("Nearer Atlas's guess than the right answer");
  });

  it("pays the most for a pin right on Atlas's", () => {
    const r = thinkRound("a", MADRID, MADRID, LONDON);
    expect(r.km).toBe(0);
    expect(r.score).toBe(THINK_PHOTO_POINTS);
    expect(THINK_PHOTO_POINTS).toBe(5000);
    expect(THINK_MAX).toBe(25000);
  });

  it("says when the right answer was nearer Atlas, or as near", () => {
    expect(thinkVerdict(thinkRound("a", TOKYO, MADRID, LONDON))).toBe(
      "The right answer was nearer Atlas's guess",
    );
    expect(thinkVerdict(thinkRound("a", LONDON, MADRID, LONDON))).toBe(
      "As near Atlas's guess as the right answer",
    );
  });

  it("words both lines in the player's units", () => {
    const r = { ...thinkRound("a", PARIS, MADRID, LONDON), km: 320, score: 4040 };
    expect(thinkYouLine(r, "km")).toBe("Your pin was 320 km from Atlas's: 4,040 points.");
    const miss = { ...r, missKm: 2140, answerScore: 1200 };
    expect(thinkAnswerLine(miss, "km")).toBe(
      "Atlas missed by 2,140 km, so a pin on the right place scores 1,200.",
    );
    expect(thinkAnswerLine(miss, "mi")).toMatch(/^Atlas missed by 1,33\d mi/);
  });
});

describe("thinkReducer", () => {
  const order = ["a", "b"];
  const started = thinkReducer(initialThink, { type: "start", order });

  it("starts on the first photo with no pin, and won't guess until one is placed", () => {
    expect(started).toMatchObject({ phase: "guessing", index: 0, pin: null, results: [] });
    expect(thinkReducer(started, { type: "guess", atlas: MADRID, truth: LONDON })).toBe(started);
  });

  it("plays a whole game: pin, guess, next, and finishes after the last photo", () => {
    let s: ThinkState = thinkReducer(started, { type: "pinned", pin: PARIS });
    s = thinkReducer(s, { type: "guess", atlas: MADRID, truth: LONDON });
    expect(s.phase).toBe("answered");
    if (s.phase !== "answered") throw new Error("not answered");
    expect(s.round.id).toBe("a");
    // A pin moved after the answer changes nothing.
    expect(thinkReducer(s, { type: "pinned", pin: TOKYO })).toBe(s);
    s = thinkReducer(s, { type: "next" });
    expect(s).toMatchObject({ phase: "guessing", index: 1, pin: null });
    s = thinkReducer(thinkReducer(s, { type: "pinned", pin: TOKYO }), {
      type: "guess",
      atlas: TOKYO,
      truth: LONDON,
    });
    s = thinkReducer(s, { type: "next" });
    expect(s.phase).toBe("finished");
    if (s.phase !== "finished") throw new Error("not finished");
    expect(s.results.map((r) => r.id)).toEqual(["a", "b"]);
    expect(thinkTotals(s.results).total).toBe(s.results[0]!.score + 5000);
    expect(thinkReads(s.results)).toBe(2);
  });

  it("picks a game back up at the first photo not guessed", () => {
    const done = [thinkRound("a", PARIS, MADRID, LONDON)];
    expect(thinkReducer(initialThink, { type: "start", order, from: done })).toMatchObject({
      phase: "guessing",
      index: 1,
    });
    const all = [...done, thinkRound("b", PARIS, MADRID, LONDON)];
    expect(thinkReducer(initialThink, { type: "start", order, from: all }).phase).toBe("finished");
  });
});

describe("thinkAnswerTotalLine", () => {
  it("says nothing for no photos", () => {
    expect(thinkAnswerTotalLine([])).toBeNull();
  });

  it("sets your total against the right answer's, and counts the photos read", () => {
    const ahead = [thinkRound("a", MADRID, MADRID, LONDON), thinkRound("b", TOKYO, MADRID, LONDON)];
    const { total, answer } = thinkTotals(ahead);
    expect(total).toBeGreaterThan(answer);
    expect(thinkAnswerTotalLine(ahead)).toBe(
      `Pins on the right places would have scored ${answer.toLocaleString("en-US")}. You read Atlas better by ${(total - answer).toLocaleString("en-US")}. You were nearer Atlas's guess than the right answer on 1 of 2 photos.`,
    );
    const behind = [thinkRound("a", TOKYO, MADRID, LONDON)];
    expect(thinkAnswerTotalLine(behind)).toMatch(
      /That's [\d,]+ ahead of you\. .* on 0 of 1 photos\.$/,
    );
    const level = [thinkRound("a", LONDON, MADRID, LONDON)];
    expect(thinkAnswerTotalLine(level)).toMatch(/ Level with you\. /);
  });
});

describe("the best game", () => {
  beforeEach(() => localStorage.clear());

  it("is 0 when none is kept or what's kept can't be a game", () => {
    expect(loadBestThink()).toBe(0);
    for (const junk of ["-5", "1.5", "abc", String(THINK_MAX + 1)]) {
      localStorage.setItem(BEST_THINK_KEY, junk);
      expect(loadBestThink()).toBe(0);
    }
  });

  it("keeps only a better whole game", () => {
    expect(rememberThink(12000)).toBe(12000);
    expect(rememberThink(9000)).toBe(12000);
    expect(rememberThink(THINK_MAX + 1)).toBe(12000);
    expect(rememberThink(18450)).toBe(18450);
    expect(loadBestThink()).toBe(18450);
  });
});
