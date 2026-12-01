import { beforeEach, describe, expect, it } from "vitest";

import { scoreDistance } from "@/lib/geo";

import {
  EMPTY_STOPS,
  LUCK_STOPS_KEY,
  addLuckStop,
  bankedTotal,
  loadLuckStops,
  luckStepLine,
  luckSteps,
  luckStopsLine,
  parseLuckStops,
  recordLuckStop,
  wentOnPaid,
  type LuckStops,
} from "./luckStops";
import { luckPoints, type AtlasLuck, type LuckPlay, type LuckResult } from "./pushLuck";

beforeEach(() => localStorage.clear());

const atlasPlay = (play: LuckPlay): AtlasLuck => ({
  ...play,
  continent: "Europe",
  country: play.went > 1 ? "FR" : null,
  at: play.went === 3 ? { lng: 0, lat: 0 } : null,
});

const photo = (play: LuckPlay, atlas: LuckPlay | null = null): LuckResult => ({
  id: "x",
  play,
  points: luckPoints(play),
  at: play.went === 3 ? { lng: 0, lat: 0 } : null,
  atlas: atlas && atlasPlay(atlas),
});

const PIN = 3000 + scoreDistance(100);
// You: a wrong continent, a banked continent, a wrong country, a banked country, a pin that paid.
// Atlas: banks every continent, and sits the last photo out.
const GAME = [
  photo({ went: 1, right: false, km: null }, { went: 1, right: true, km: null }),
  photo({ went: 1, right: true, km: null }, { went: 1, right: true, km: null }),
  photo({ went: 2, right: false, km: null }, { went: 1, right: true, km: null }),
  photo({ went: 2, right: true, km: null }, { went: 1, right: true, km: null }),
  photo({ went: 3, right: true, km: 100 }),
];
const STOPS = GAME.reduce(addLuckStop, EMPTY_STOPS);

describe("addLuckStop", () => {
  it("counts each step reached, the right answers and the points photos ended with", () => {
    expect(STOPS.you).toEqual({
      photos: 5,
      continentRight: 4,
      toCountry: 3,
      countryRight: 2,
      countryPoints: 3000 + PIN,
      toPin: 1,
      pinKept: 1,
      pinPoints: PIN,
    });
    expect(STOPS.atlas).toMatchObject({ photos: 4, continentRight: 4, toCountry: 0 });
  });
});

describe("the kept tally", () => {
  it("is kept once a photo and read back as written", () => {
    for (const r of GAME) recordLuckStop(r);
    expect(loadLuckStops()).toEqual(STOPS);
  });

  it("reads anything not in the shape it writes as nothing", () => {
    const bad: unknown[] = [
      null,
      [],
      { you: STOPS.you },
      { you: { ...STOPS.you, photos: -1 }, atlas: STOPS.atlas },
      { you: { ...STOPS.you, continentRight: 6 }, atlas: STOPS.atlas },
      { you: { ...STOPS.you, toPin: 3 }, atlas: STOPS.atlas },
      { you: { ...STOPS.you, pinKept: 2 }, atlas: STOPS.atlas },
      { you: { ...STOPS.you, pinPoints: STOPS.you.countryPoints + 1 }, atlas: STOPS.atlas },
      { you: { ...STOPS.you, countryPoints: 99999 }, atlas: STOPS.atlas },
      { you: STOPS.you, atlas: { ...STOPS.atlas, photos: 6, continentRight: 0 } },
      { you: { ...STOPS.you, toCountry: 1.5 }, atlas: STOPS.atlas },
    ];
    for (const value of bad) expect(parseLuckStops(value)).toEqual(EMPTY_STOPS);
    localStorage.setItem(LUCK_STOPS_KEY, "{oops");
    expect(loadLuckStops()).toEqual(EMPTY_STOPS);
  });
});

describe("the summary", () => {
  it("weighs going on at each step against banking", () => {
    const you = luckSteps(STOPS.you);
    expect(you.country).toEqual({
      could: 4,
      went: 3,
      right: 2,
      points: 3000 + PIN,
      banking: 3000,
    });
    expect(you.pin).toEqual({ could: 2, went: 1, right: 1, points: PIN, banking: 3000 });
    expect(wentOnPaid(you.country)).toBe(true);
    expect(wentOnPaid(luckSteps(STOPS.atlas).country)).toBeNull();
    expect(wentOnPaid({ could: 1, went: 1, right: 0, points: 0, banking: 1000 })).toBe(false);
  });

  it("adds up what each side kept", () => {
    expect(bankedTotal(STOPS.you)).toBe(1000 + 3000 + PIN);
    expect(bankedTotal(STOPS.atlas)).toBe(4000);
  });

  it("says it in words", () => {
    const fmt = (n: number) => n.toLocaleString("en-US");
    expect(luckStopsLine(STOPS)).toBe(
      `Over 5 photos you kept ${fmt(4000 + PIN)} points; Atlas kept 4,000 over 4 photos.`,
    );
    const alone: LuckStops = { you: STOPS.you, atlas: EMPTY_STOPS.atlas };
    expect(luckStopsLine(alone)).toMatch(/; Atlas sat every one of them out\.$/);
    expect(luckStepLine(luckSteps(STOPS.you).country)).toBe(
      `Went on 3 of 4 times, right on 2 (67%): ${fmt(3000 + PIN)} points where banking would have paid 3,000.`,
    );
    expect(luckStepLine(luckSteps(STOPS.atlas).country)).toBe("Always banked (4 chances).");
    expect(luckStepLine(luckSteps(STOPS.atlas).pin)).toBeNull();
  });
});
