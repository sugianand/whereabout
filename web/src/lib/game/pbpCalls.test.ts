import { beforeEach, describe, expect, it } from "vitest";

import {
  PBP_CALLS_KEY,
  addPbpCall,
  loadPbpCalls,
  parsePbpCalls,
  pbpCallsLine,
  pbpCallsRows,
  pbpCallsTotal,
  pbpCallsVerdict,
  percent,
  recordPbpCall,
  sideAveragePhotos,
  sideCalls,
  sidePoints,
  sideRight,
  type PbpCalls,
} from "./pbpCalls";
import { pbpPoints, type PbpResult } from "./photoByPhoto";

beforeEach(() => localStorage.clear());

/** A country you named `picked` after `shown`, Atlas `atlasPicked` after `atlasShown`. */
function named(
  country: string,
  picked: string,
  shown: number,
  atlas: [string, number] | null = null,
): PbpResult {
  return {
    country,
    picked,
    shown,
    points: pbpPoints(shown, picked === country),
    atlas: atlas && {
      picked: atlas[0],
      shown: atlas[1],
      p: 0.7,
      correct: atlas[0] === country,
      points: pbpPoints(atlas[1], atlas[0] === country),
    },
  };
}

describe("addPbpCall", () => {
  it("counts each side's name at the photos out, by the country's continent", () => {
    let calls: PbpCalls = {};
    calls = addPbpCall(calls, named("FR", "FR", 1, ["FR", 2]));
    calls = addPbpCall(calls, named("DE", "AT", 3, ["DE", 1]));
    calls = addPbpCall(calls, named("PE", "PE", 2, null));
    expect(calls.Europe).toEqual({
      you: { calls: [1, 0, 1, 0], right: [1, 0, 0, 0] },
      atlas: { calls: [1, 1, 0, 0], right: [1, 1, 0, 0] },
    });
    // Atlas sat the last one out.
    expect(calls["South America"]).toEqual({
      you: { calls: [0, 1, 0, 0], right: [0, 1, 0, 0] },
      atlas: { calls: [0, 0, 0, 0], right: [0, 0, 0, 0] },
    });
    // A country on no continent the game knows changes nothing.
    expect(addPbpCall(calls, named("ZZ", "ZZ", 1))).toBe(calls);
  });
});

describe("the kept tally", () => {
  it("is kept once a country and read back as written", () => {
    recordPbpCall(named("FR", "FR", 1, ["FR", 2]));
    recordPbpCall(named("FR", "FR", 4, ["DE", 4]));
    expect(loadPbpCalls()).toEqual({
      Europe: {
        you: { calls: [1, 0, 0, 1], right: [1, 0, 0, 1] },
        atlas: { calls: [0, 1, 0, 1], right: [0, 1, 0, 0] },
      },
    });
  });

  it("drops a continent not in the shape it writes, and reads junk as nothing", () => {
    const good = {
      you: { calls: [1, 0, 0, 0], right: [1, 0, 0, 0] },
      atlas: { calls: [1, 0, 0, 0], right: [0, 0, 0, 0] },
    };
    const bad = [
      { ...good, you: { calls: [1, 0, 0], right: [1, 0, 0] } },
      { ...good, you: { calls: [1, 0, 0, 0], right: [2, 0, 0, 0] } },
      { ...good, you: { calls: [-1, 0, 0, 0], right: [0, 0, 0, 0] } },
      { ...good, you: { calls: [0.5, 0, 0, 0], right: [0, 0, 0, 0] } },
      { ...good, atlas: { calls: [2, 0, 0, 0], right: [0, 0, 0, 0] } },
      { ...good, you: { calls: [0, 0, 0, 0], right: [0, 0, 0, 0] } },
      { you: good.you },
      "x",
    ];
    for (const tally of bad)
      expect(parsePbpCalls({ Europe: tally, Asia: good })).toEqual({ Asia: good });
    expect(parsePbpCalls([good])).toEqual({});
    expect(parsePbpCalls(null)).toEqual({});
    localStorage.setItem(PBP_CALLS_KEY, "{not json");
    expect(loadPbpCalls()).toEqual({});
  });
});

describe("the summary", () => {
  let calls: PbpCalls = {};
  for (const r of [
    named("FR", "FR", 1, ["FR", 1]),
    named("DE", "DE", 2, ["DE", 3]),
    named("IT", "ES", 1, ["IT", 4]),
    named("JP", "JP", 3, ["CN", 2]),
    named("KR", "KR", 1, null),
  ]) {
    calls = addPbpCall(calls, r);
  }
  const total = pbpCallsTotal(calls);

  it("adds the continents up, and lists them in the game's order", () => {
    expect(total.you).toEqual({ calls: [3, 1, 1, 0], right: [2, 1, 1, 0] });
    expect(total.atlas).toEqual({ calls: [1, 1, 1, 1], right: [1, 0, 1, 1] });
    expect(pbpCallsRows(calls).map((r) => r.continent)).toEqual(["Asia", "Europe"]);
  });

  it("works out names, rates, averages and points from the counts", () => {
    expect(sideCalls(total.you)).toBe(5);
    expect(sideRight(total.you)).toBe(4);
    expect(sideAveragePhotos(total.you)).toBeCloseTo(8 / 5);
    expect(sideAveragePhotos(total.atlas)).toBeCloseTo(10 / 4);
    expect(sidePoints(total.you)).toBe(4 + 4 + 3 + 2);
    expect(sidePoints(total.atlas)).toBe(4 + 2 + 1);
    expect(percent(4, 5)).toBe(80);
    expect(percent(1, 0)).toBeNull();
  });

  it("says it in a line and calls who scores more a country", () => {
    expect(pbpCallsLine(total)).toBe(
      "Over 5 countries you named them after 1.6 photos on average and were right on 4 (80%); Atlas, pooling its reads, named 4 after 2.5 photos and was right on 3 (75%).",
    );
    expect(pbpCallsVerdict(total)).toBe("You score more a country than Atlas's pooled calls.");
    const one = pbpCallsTotal(addPbpCall({}, named("FR", "DE", 1, null)));
    expect(pbpCallsLine(one)).toBe(
      "Over 1 country you named them after 1 photo on average and were right on 0 (0%); Atlas sat every one of them out.",
    );
    expect(pbpCallsVerdict(one)).toBe("");
    const level = pbpCallsTotal(addPbpCall({}, named("FR", "FR", 2, ["FR", 2])));
    expect(pbpCallsVerdict(level)).toBe("You and Atlas score about the same a country.");
    const behind = pbpCallsTotal(addPbpCall({}, named("FR", "FR", 4, ["FR", 1])));
    expect(pbpCallsVerdict(behind)).toBe("Atlas's pooled calls score more a country than yours.");
  });
});
