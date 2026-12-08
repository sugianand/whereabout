/**
 * How far a point is from the sea: the great-circle distance to the nearest coastline of Natural
 * Earth's 1:50m land (public domain, via the `world-atlas` package), the same source the globe's
 * shapes come from at a finer scale.
 *
 * Each coastline segment is short (a few kilometres at 1:50m), so the nearest point on it is
 * found in a flat projection centred on the point being measured, then measured back with the
 * haversine formula. Segments are skipped when their latitude alone puts them further than the
 * best so far, so measuring a few hundred photos at build time takes a fraction of a second.
 *
 * Inland seas the land shapes leave open, the Caspian among them, count as sea; lakes do not. A
 * point offshore measures to the nearest coast, as a boat photo should.
 */

import { haversineKm, type LngLat } from "@/lib/geo";

/** A coastline as [lng, lat] vertices. */
export type Coastline = readonly (readonly [number, number])[];

const KM_PER_DEGREE = 111.195;
const rad = Math.PI / 180;

/** A longitude difference brought into -180..180, so a coast across the antimeridian is near. */
function wrap(dLng: number): number {
  return ((((dLng + 180) % 360) + 360) % 360) - 180;
}

/** The nearest point on the segment a–b to `p`, in a flat projection centred on `p`. */
function nearestOn(p: LngLat, a: readonly [number, number], b: readonly [number, number]): LngLat {
  const k = Math.cos(p.lat * rad);
  const ax = wrap(a[0] - p.lng) * k;
  const ay = a[1] - p.lat;
  const bx = ax + wrap(b[0] - a[0]) * k;
  const by = b[1] - p.lat;
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len));
  return { lng: p.lng + (k === 0 ? 0 : (ax + t * dx) / k), lat: p.lat + ay + t * dy };
}

/**
 * Kilometres from `p` to the nearest of `coasts`, or null when there is no coastline to measure
 * to or the point isn't a real place.
 */
export function kmToSea(p: LngLat, coasts: readonly Coastline[]): number | null {
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return null;
  let best = Infinity;
  for (const line of coasts) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1];
      const b = line[i];
      // Both ends further north or south than the best distance: the segment can't be nearer.
      const reach = best / KM_PER_DEGREE;
      if (
        (a[1] - p.lat > reach && b[1] - p.lat > reach) ||
        (p.lat - a[1] > reach && p.lat - b[1] > reach)
      ) {
        continue;
      }
      const km = haversineKm(p, nearestOn(p, a, b));
      if (km < best) best = km;
    }
  }
  return Number.isFinite(best) ? best : null;
}
