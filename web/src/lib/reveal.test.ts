import { describe, expect, it } from "vitest";

import atlas from "@/data/atlas.json";
import photos from "@/data/photos.json";

import { EARTH_RADIUS_KM, haversineKm, type LngLat } from "./geo";
import {
  easeOut,
  LONE_TRUTH_KM,
  revealCamera,
  zoomForSpan,
  revealLines,
  revealPadding,
  visibleFrame,
  zoomToHold,
  type RevealView,
} from "./reveal";

const KYOTO = { lng: 135.7681, lat: 35.0116 };
const PARIS = { lng: 2.3522, lat: 48.8566 };
const OSAKA = { lng: 135.5023, lat: 34.6937 };

const view: RevealView = {
  truth: KYOTO,
  guesses: [
    { actor: "player", at: PARIS },
    { actor: "atlas", at: OSAKA },
  ],
};

describe("revealLines", () => {
  it("draws one arc per guess, tagged with who made it", () => {
    const lines = revealLines(view);
    expect(lines.features.map((f) => f.properties.actor)).toEqual(["player", "atlas"]);
  });

  it("ends every finished arc on the truth", () => {
    for (const f of revealLines(view, 1).features) {
      const [lng, lat] = f.geometry.coordinates.at(-1)!;
      expect(lng).toBeCloseTo(KYOTO.lng, 6);
      expect(lat).toBeCloseTo(KYOTO.lat, 6);
    }
  });

  it("grows with progress and is always a valid line", () => {
    const lengths = [0, 0.25, 0.5, 1].map(
      (p) => revealLines(view, p, 40).features[0].geometry.coordinates.length,
    );
    expect(lengths).toEqual([2, 11, 21, 41]);
  });

  it("clamps progress outside 0..1", () => {
    expect(revealLines(view, 5, 40).features[0].geometry.coordinates).toHaveLength(41);
    expect(revealLines(view, -1, 40).features[0].geometry.coordinates).toHaveLength(2);
  });
});

describe("revealCamera", () => {
  it("zooms in close when everyone was close", () => {
    const close = revealCamera({ truth: KYOTO, guesses: [{ actor: "player", at: OSAKA }] });
    const far = revealCamera(view);
    expect(close.zoom).toBeGreaterThan(far.zoom);
    expect(close.zoom).toBeLessThanOrEqual(5.5);
  });

  it("frames the real place alone at a country's breadth when there is no pin", () => {
    const lone = revealCamera({ truth: KYOTO, guesses: [] });
    expect(lone.center).toEqual(KYOTO);
    expect(lone.zoom).toBeCloseTo(zoomForSpan(LONE_TRUTH_KM), 5);
    expect(lone.zoom).toBeLessThan(5.5);
  });

  it("frames the longest arc: Paris to Kyoto is centred over Asia", () => {
    const { center } = revealCamera(view);
    expect(center.lng).toBeGreaterThan(40);
    expect(center.lng).toBeLessThan(110);
  });

  it("keeps the centre in normal longitudes across the antimeridian", () => {
    const { center } = revealCamera({
      truth: { lng: 178, lat: -18 },
      guesses: [{ actor: "player", at: { lng: -150, lat: -17 } }],
    });
    expect(center.lng).toBeGreaterThanOrEqual(-180);
    expect(center.lng).toBeLessThan(180);
  });

  it("shows the whole globe for an antipodal miss", () => {
    const { zoom } = revealCamera({
      truth: { lng: 0, lat: 0 },
      guesses: [{ actor: "player", at: { lng: 180, lat: 0 } }],
    });
    expect(zoom).toBeCloseTo(0.6, 1);
  });

  it("zooms out one level when the visible frame is half as big", () => {
    const big = revealCamera(view, 800).zoom;
    const small = revealCamera(view, 400).zoom;
    expect(big - small).toBeCloseTo(1, 5);
  });
});

/** How far from the middle of the frame a place is drawn, in pixels; Infinity round the back. */
function drawnAt({ center, zoom }: { center: LngLat; zoom: number }, at: LngLat): number {
  const angle = haversineKm(center, at) / EARTH_RADIUS_KM;
  // MapLibre's getGlobeRadiusPixels: the same zoom draws a larger globe nearer the poles.
  const globePx = (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos((center.lat * Math.PI) / 180);
  return angle > Math.PI / 2 + 1e-6 ? Infinity : globePx * Math.sin(angle);
}

describe("revealCamera keeps every pin in the frame", () => {
  const framed = (truth: LngLat, pins: LngLat[], framePx: number) => {
    const camera = revealCamera(
      { truth, guesses: pins.map((at) => ({ actor: "player" as const, at })) },
      framePx,
    );
    return Math.max(...[truth, ...pins].map((p) => drawnAt(camera, p)));
  };

  it("when the two guesses miss on opposite sides of the place", () => {
    // Centred on the longer arc alone, the other pin was round the back of the globe.
    const pins = [
      { lng: -75, lat: 0 },
      { lng: 85, lat: 5 },
    ];
    expect(framed({ lng: 5, lat: 5 }, pins, 270)).toBeLessThanOrEqual(135);
  });

  it("when the arc runs by the Arctic, where the globe is drawn larger", () => {
    expect(framed({ lng: -150, lat: 64 }, [{ lng: 25, lat: 66 }], 780)).toBeLessThanOrEqual(390);
  });

  it("for Atlas's real guess on every photo, with a player's pin on another of them", () => {
    const guesses = atlas.guesses as Record<string, LngLat>;
    const out = photos.filter((photo, i) => {
      const other = photos[(i * 151 + 7) % photos.length];
      const pins = [other, guesses[photo.id] ?? other];
      return [270, 780].some((framePx) => framed(photo, pins, framePx) > framePx / 2);
    });
    expect(out.map((p) => p.id)).toEqual([]);
  });

  it("leaves a lone pin's zoom to the reveal's own curve", () => {
    expect(zoomToHold(0, 40)).toBe(Infinity);
  });
});

describe("easeOut", () => {
  it("starts at 0, ends at 1 and front-loads the motion", () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
    expect(easeOut(2)).toBe(1);
  });
});

describe("revealPadding", () => {
  it("keeps the bottom of a phone screen for the result card and the top for the header", () => {
    const p = revealPadding(390, 844);
    expect(p.bottom).toBe(422);
    expect(p.top).toBe(136);
    expect(visibleFrame(390, 844, p)).toBe(286);
  });

  it("keeps a phone's arcs above a card that reaches past half the screen", () => {
    // A card that measures 430 px up from the bottom of an 839 px screen, past half of it.
    const p = revealPadding(412, 839, { bottom: 430, left: 400 });
    expect(p.bottom).toBe(442);
    const low = revealPadding(412, 839, { bottom: 200, left: 400 });
    expect(low.bottom).toBe(Math.round(839 * 0.5));
  });

  it("leaves a phone some globe to frame even under a card filling the screen", () => {
    const p = revealPadding(320, 568, { bottom: 560, left: 308 });
    expect(568 - p.top - p.bottom).toBe(160);
  });

  it("keeps the left of a wide screen for the result card", () => {
    const p = revealPadding(1440, 900);
    expect(p.left).toBe(500);
    expect(visibleFrame(1440, 900, p)).toBe(780);
    // The card there ends inside the room already kept for it, so measuring it changes nothing.
    expect(revealPadding(1440, 900, { bottom: 700, left: 472 })).toEqual(p);
  });

  it("frames the arcs beside the card on a phone held sideways", () => {
    const p = revealPadding(740, 360, { bottom: 348, left: 370 });
    expect(p.left).toBe(382);
    expect(p.top + p.bottom).toBeLessThan(136);
    expect(visibleFrame(740, 360, p)).toBe(248);
  });

  it("frames above a sideways card too wide to leave room beside it", () => {
    expect(revealPadding(568, 320, { bottom: 308, left: 460 })).toEqual(
      revealPadding(568, 320, { bottom: 308, left: 0 }),
    );
  });

  it("clears a measured card past the usual room on a wide, short screen, not an upright tablet", () => {
    // A larger phone held sideways: 36% of it is 304px, but the card runs to 472px.
    expect(revealPadding(844, 390, { bottom: 366, left: 472 }).left).toBe(484);
    expect(revealPadding(768, 1024, { bottom: 450, left: 472 }).left).toBe(276);
  });
});
