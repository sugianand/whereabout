import { mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { describe, expect, it } from "vitest";
import land50m from "world-atlas/land-50m.json";

import { haversineKm } from "./geo";
import { kmToSea, type Coastline } from "./seaDistance";

const topology = land50m as unknown as Topology;
const coasts = mesh(topology, topology.objects.land as GeometryCollection)
  .coordinates as unknown as Coastline[];

describe("kmToSea on made-up coasts", () => {
  // A straight north–south coast along the prime meridian, from 10°S to 10°N.
  const meridian: Coastline[] = [
    [
      [0, -10],
      [0, 10],
    ],
  ];

  it("measures straight across to a segment, not just to its ends", () => {
    const km = kmToSea({ lng: 1, lat: 0 }, meridian)!;
    expect(km).toBeCloseTo(haversineKm({ lng: 1, lat: 0 }, { lng: 0, lat: 0 }), 1);
  });

  it("measures to the nearer end beyond a segment", () => {
    const p = { lng: 0, lat: 12 };
    expect(kmToSea(p, meridian)).toBeCloseTo(haversineKm(p, { lng: 0, lat: 10 }), 1);
  });

  it("finds a coast across the antimeridian", () => {
    const dateline: Coastline[] = [
      [
        [179.9, -1],
        [179.9, 1],
      ],
    ];
    const km = kmToSea({ lng: -179.9, lat: 0 }, dateline)!;
    expect(km).toBeCloseTo(haversineKm({ lng: -179.9, lat: 0 }, { lng: 179.9, lat: 0 }), 1);
    expect(km).toBeLessThan(25);
  });

  it("takes the nearest of several coasts", () => {
    const two: Coastline[] = [
      [
        [5, -1],
        [5, 1],
      ],
      [
        [2, -1],
        [2, 1],
      ],
    ];
    expect(kmToSea({ lng: 0, lat: 0 }, two)).toBeCloseTo(
      haversineKm({ lng: 0, lat: 0 }, { lng: 2, lat: 0 }),
      1,
    );
  });

  it("has no answer without a coast or a real place", () => {
    expect(kmToSea({ lng: 0, lat: 0 }, [])).toBeNull();
    expect(kmToSea({ lng: Number.NaN, lat: 0 }, meridian)).toBeNull();
  });
});

describe("kmToSea on Natural Earth's coasts", () => {
  it("puts harbours on the coast and the middle of continents far from it", () => {
    // Valletta's Grand Harbour, Malta.
    expect(kmToSea({ lng: 14.514, lat: 35.898 }, coasts)!).toBeLessThan(5);
    // Copacabana, Rio de Janeiro.
    expect(kmToSea({ lng: -43.18, lat: -22.97 }, coasts)!).toBeLessThan(5);
    // Ürümqi, about as far from any sea as a city gets.
    expect(kmToSea({ lng: 87.6, lat: 43.8 }, coasts)!).toBeGreaterThan(1500);
    // Kansas City, in the middle of North America.
    expect(kmToSea({ lng: -94.58, lat: 39.1 }, coasts)!).toBeGreaterThan(800);
  });

  it("measures a city a little way inland in between", () => {
    // Paris is roughly 150 km from the Channel at Le Havre's estuary.
    const paris = kmToSea({ lng: 2.35, lat: 48.86 }, coasts)!;
    expect(paris).toBeGreaterThan(110);
    expect(paris).toBeLessThan(200);
  });
});
