import { beforeEach, describe, expect, it } from "vitest";

import { secondRound, type SecondRound } from "./secondOpinion";
import {
  EMPTY_TALLY,
  OVERRULE_KEY,
  addOverrule,
  emptyOverrule,
  loadOverrule,
  overruleBands,
  overruleContinents,
  overruleGain,
  overruleGroupLine,
  overruleLine,
  overrulePaid,
  overruleTotal,
  overruleVerdict,
  parseOverrule,
  recordSecondOverrule,
  yourPoints,
  type OverruleRead,
  type OverruleTally,
} from "./secondOverrule";

/** A photo whose real place is the origin, Atlas's pin `atlasKm` and yours `km` away (or kept). */
function round(atlasKm: number, km: number | "kept"): SecondRound {
  const base = secondRound("x", { lng: 0, lat: 0 }, { lng: 0, lat: 0 }, { lng: 0, lat: 0 }, false);
  const score = (d: number) => Math.max(0, 5000 - Math.round(d)); // stand-in scores, easy to add
  const kept = km === "kept";
  const mine = kept ? atlasKm : km;
  return { ...base, kept, km: mine, score: score(mine), atlasKm, atlasScore: score(atlasKm) };
}

const tally = (over: Partial<OverruleTally>): OverruleTally => ({ ...EMPTY_TALLY, ...over });

beforeEach(() => localStorage.clear());

describe("adding a photo", () => {
  it("counts it in the band of Atlas's sureness and on the photo's continent", () => {
    let read = emptyOverrule();
    read = addOverrule(read, round(1000, 200), "FR", 0.1); // moved, nearer
    read = addOverrule(read, round(300, "kept"), "de", 0.3); // kept
    read = addOverrule(read, round(100, 2100), "JP", 0.9); // moved, further
    read = addOverrule(read, round(500, 500.4), "JP", 0.5); // moved, level within 1 km
    expect(read.bands).toEqual([
      tally({
        photos: 1,
        moved: 1,
        helped: 1,
        keepPoints: 4000,
        movedPoints: 4800,
        movedAtlasPoints: 4000,
      }),
      tally({ photos: 1, keepPoints: 4700 }),
      tally({
        photos: 2,
        moved: 2,
        hurt: 1,
        keepPoints: 9400,
        movedPoints: 2900 + 4500,
        movedAtlasPoints: 9400,
      }),
    ]);
    expect(read.continents).toEqual({
      Europe: tally({
        photos: 2,
        moved: 1,
        helped: 1,
        keepPoints: 8700,
        movedPoints: 4800,
        movedAtlasPoints: 4000,
      }),
      Asia: read.bands[2],
    });
  });

  it("still counts a photo from an unknown country in its band, on no continent", () => {
    const read = addOverrule(emptyOverrule(), round(100, "kept"), "ZZ", 0);
    expect(overruleTotal(read).photos).toBe(1);
    expect(read.continents).toEqual({});
  });
});

describe("the totals", () => {
  const t = tally({
    photos: 4,
    moved: 3,
    helped: 2,
    hurt: 1,
    keepPoints: 12000,
    movedPoints: 11000,
    movedAtlasPoints: 9000,
  });

  it("works your points out from keeping and the moved photos", () => {
    expect(yourPoints(t)).toBe(14000);
    expect(overruleGain(t)).toBe(2000);
    expect(overrulePaid(t)).toBe(true);
    expect(
      overrulePaid(
        tally({ photos: 2, moved: 1, movedPoints: 10, movedAtlasPoints: 30, keepPoints: 30 }),
      ),
    ).toBe(false);
    expect(overrulePaid(tally({ photos: 2, keepPoints: 30 }))).toBeNull();
  });

  it("says it in words", () => {
    expect(overruleLine(t)).toBe(
      "Over 4 photos you moved Atlas's pin 3 times and scored 14,000 points; keeping every one of its pins would have scored 12,000.",
    );
    expect(overruleVerdict(t)).toBe("Overruling Atlas has paid: 2,000 points up on keeping.");
    expect(overruleGroupLine(t)).toBe(
      "Moved 3 of 4: 2 nearer, 1 further, +2,000 points on keeping.",
    );

    const lost = tally({
      photos: 1,
      moved: 1,
      hurt: 1,
      keepPoints: 4000,
      movedPoints: 1500,
      movedAtlasPoints: 4000,
    });
    expect(overruleLine(lost)).toBe(
      "Over 1 photo you moved Atlas's pin once and scored 1,500 points; keeping every one of its pins would have scored 4,000.",
    );
    expect(overruleVerdict(lost)).toBe(
      "Overruling Atlas has cost you 2,500 points against keeping.",
    );
    expect(overruleGroupLine(lost)).toBe(
      "Moved 1 of 1: 0 nearer, 1 further, −2,500 points on keeping.",
    );

    const level = tally({
      photos: 2,
      moved: 1,
      keepPoints: 6000,
      movedPoints: 3000,
      movedAtlasPoints: 3000,
    });
    expect(overruleVerdict(level)).toBe("Overruling Atlas has come out level with keeping.");
    expect(overruleGroupLine(level)).toBe(
      "Moved 1 of 2: 0 nearer, 0 further, 1 level, ±0 points on keeping.",
    );

    const kept = tally({ photos: 3, keepPoints: 9000 });
    expect(overruleLine(kept)).toBe(
      "Over 3 photos you kept every one of Atlas's pins: 9,000 points.",
    );
    expect(overruleVerdict(kept)).toBeNull();
    expect(overruleGroupLine(kept)).toBe("Kept all 3.");
    expect(overruleGroupLine(tally({ photos: 1, keepPoints: 10 }))).toBe("Kept it.");
  });

  it("lists only the bands and continents played, in order", () => {
    let read = emptyOverrule();
    read = addOverrule(read, round(100, "kept"), "BR", 0.9);
    read = addOverrule(read, round(100, "kept"), "KE", 0.05);
    expect(overruleBands(read).map(({ band }) => band.key)).toEqual(["low", "high"]);
    expect(overruleContinents(read).map(({ continent }) => continent)).toEqual([
      "Africa",
      "South America",
    ]);
  });
});

describe("keeping it", () => {
  it("records each photo once and reads it back", () => {
    recordSecondOverrule(round(1000, 200), "FR", 0.6);
    recordSecondOverrule(round(400, "kept"), "IT", 0.2);
    const read = loadOverrule();
    expect(overruleTotal(read)).toMatchObject({ photos: 2, moved: 1, helped: 1 });
    expect(read.continents.Europe?.photos).toBe(2);
    expect(parseOverrule(JSON.parse(localStorage.getItem(OVERRULE_KEY)!))).toEqual(read);
  });

  it("reads junk and impossible counts as nothing", () => {
    const good: OverruleRead = addOverrule(emptyOverrule(), round(1000, 200), "FR", 0.6);
    const broken = (over: Partial<OverruleTally>) => ({
      ...good,
      bands: [EMPTY_TALLY, EMPTY_TALLY, { ...good.bands[2], ...over }],
    });
    for (const junk of [
      null,
      "x",
      [],
      { bands: [] },
      { bands: [EMPTY_TALLY, EMPTY_TALLY] },
      broken({ moved: 2 }), // more moved than photos
      broken({ helped: 1, hurt: 1 }), // more nearer and further than moved
      broken({ keepPoints: 5001 }), // more than a perfect pin
      broken({ movedAtlasPoints: 4000, keepPoints: 3000 }), // moved photos outscoring every photo
      broken({ photos: 1.5 }),
      broken({ photos: -1 }),
      // A continent with more photos than every band holds.
      { ...good, continents: { Europe: { ...good.bands[2], photos: 3, moved: 1 } } },
    ]) {
      expect(parseOverrule(junk)).toEqual(emptyOverrule());
    }
    localStorage.setItem(OVERRULE_KEY, "{not json");
    expect(loadOverrule()).toEqual(emptyOverrule());
  });

  it("drops a broken continent but keeps the rest", () => {
    const good = addOverrule(emptyOverrule(), round(1000, 200), "FR", 0.6);
    const read = parseOverrule({
      ...good,
      continents: { ...good.continents, Asia: { photos: "1" } },
    });
    expect(read).toEqual(good);
  });
});
