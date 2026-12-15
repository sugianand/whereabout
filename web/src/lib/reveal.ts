import { circlePath, greatCirclePath, haversineKm, type LngLat } from "./geo";

/** Who made a guess. Each actor has one color everywhere (docs/design.md). */
export type Actor = "player" | "atlas";

export interface RevealView {
  truth: LngLat;
  /** Atlas's country distribution (ISO alpha-2 to p) for the heatmap; absent in older data. */
  belief?: Record<string, number>;
  /**
   * `label` marks a guess's pin with a short tag (a seat number in pass and play), so several
   * player pins on one reveal can be told apart; a labelled guess gets its own pin on the globe.
   */
  guesses: { actor: Actor; at: LngLat; label?: string }[];
}

export interface RevealLines {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    properties: { actor: Actor };
    geometry: { type: "LineString"; coordinates: [number, number][] };
  }[];
}

/** A ring drawn on the globe around a pin (Bullseye's bets): `km` from `center` all round. */
export interface RingMark {
  actor: Actor;
  center: LngLat;
  km: number;
}

/** Rings as lines for the globe, each tagged with whose it is so it takes that actor's colour. */
export function ringLines(rings: readonly RingMark[], segments = 96): RevealLines {
  return {
    type: "FeatureCollection",
    features: rings.map(({ actor, center, km }) => ({
      type: "Feature" as const,
      properties: { actor },
      geometry: { type: "LineString" as const, coordinates: circlePath(center, km, segments) },
    })),
  };
}

/** How long the arcs take to draw from each guess to the truth. */
export const REVEAL_DRAW_MS = 1100;

/** Ease-out cubic: arcs leave fast and settle onto the truth. */
export function easeOut(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 3;
}

/**
 * The arcs from each guess toward the truth, drawn `progress` of the way (0..1). Every arc
 * shares one clock so they land together, whatever their lengths.
 */
export function revealLines(view: RevealView, progress = 1, segments = 96): RevealLines {
  const p = Math.min(1, Math.max(0, progress));
  return {
    type: "FeatureCollection",
    features: view.guesses.map(({ actor, at }) => {
      const full = greatCirclePath(at, view.truth, segments);
      // At least two points, so MapLibre always has a valid line to draw.
      const count = Math.max(2, Math.round(p * (full.length - 1)) + 1);
      return {
        type: "Feature" as const,
        properties: { actor },
        geometry: { type: "LineString" as const, coordinates: full.slice(0, count) },
      };
    }),
  };
}

/** The frame size, in pixels, that the zoom curve below was tuned for. */
export const REFERENCE_FRAME_PX = 800;

/**
 * Where the camera should settle so the truth and every guess are in view: centred on the
 * middle of the longest arc and zoomed out in proportion to its length. `framePx` is the
 * smaller side of the visible map area; a phone-sized frame zooms out further, since each
 * zoom level halves how much of the planet fits in the same pixels.
 */
/** The span a reveal with no pins frames around the real place, in kilometres. */
export const LONE_TRUTH_KM = 1500;

export function revealCamera(
  view: RevealView,
  framePx = REFERENCE_FRAME_PX,
): { center: LngLat; zoom: number } {
  let longest = view.guesses[0]?.at ?? view.truth;
  let longestKm = 0;
  for (const { at } of view.guesses) {
    const d = haversineKm(at, view.truth);
    if (d > longestKm) {
      longestKm = d;
      longest = at;
    }
  }
  const path = greatCirclePath(longest, view.truth, 32);
  const [lng, lat] = path[Math.floor(path.length / 2)];
  return {
    center: { lng: ((((lng + 180) % 360) + 360) % 360) - 180, lat },
    // With no pin to frame, the real place alone is shown at a country's breadth, not zoomed
    // all the way in on a dot.
    zoom: zoomForSpan(view.guesses.length === 0 ? LONE_TRUTH_KM : longestKm, framePx),
  };
}

/**
 * The zoom that fits a stretch of `km` across a frame `framePx` wide: 20,000 km (half the
 * planet) fits at zoom ~0.6 on the reference frame, and each halving of distance adds ~0.9.
 */
export function zoomForSpan(km: number, framePx = REFERENCE_FRAME_PX): number {
  const fit = Math.log2(Math.max(framePx, 160) / REFERENCE_FRAME_PX);
  const zoom = 0.6 + 0.9 * Math.log2(20000 / Math.max(km, 60)) + fit;
  return Math.min(5.5, Math.max(0, zoom));
}

export interface Padding {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** How far the result card reaches into the map from its bottom and left edges, in pixels. */
export interface CardInset {
  bottom: number;
  left: number;
}

/** No card on screen, or none that could be measured. */
export const NO_CARD: CardInset = { bottom: 0, left: 0 };

/** Room kept between the result card and the nearest pin. */
const CARD_CLEARANCE_PX = 12;
/** The least of a phone's map a card leaves for the arcs, above it or beside it. */
const MIN_PHONE_FRAME_PX = 160;

/**
 * Keep the arcs clear of the result card: on phones the card covers the bottom of the
 * screen; on wider screens, and on a phone held sideways, it sits on the left.
 *
 * `card` is how far into the map the card actually reaches, when it has been measured. A card with more on it than usual (a lesson after a far miss, a
 * friend's score, a row of replay buttons) can still run past half the screen, and the gold
 * pin would land under it. Sideways, a card as wide as its text wants is past the middle of a
 * short screen, so there the arcs are framed in whatever it leaves beside it.
 */
export function revealPadding(width: number, height: number, card: CardInset = NO_CARD): Padding {
  const beside = Math.round(card.left) + CARD_CLEARANCE_PX;
  if (width < 768) {
    // Held sideways: the round and score over the top, the zoom buttons down the right edge, the
    // map's credits along the bottom. A card that leaves no room beside it is framed from above.
    if (card.left > 0 && width > height && height <= 480) {
      const side = { top: 80, bottom: 32, left: beside, right: 60 };
      if (width - side.left - side.right >= MIN_PHONE_FRAME_PX) return side;
    }
    // The game header (title, mode button, round and score) takes the top 136 px on phones,
    // and the folded result card mostly stays within the bottom half: a round looked at again
    // from the results carries an extra line and its own row of buttons, which takes it past 45%.
    const top = 136;
    const needed = Math.max(Math.round(height * 0.5), Math.round(card.bottom) + CARD_CLEARANCE_PX);
    const bottom = Math.max(0, Math.min(needed, height - top - MIN_PHONE_FRAME_PX));
    return { top, bottom, left: 16, right: 16 };
  }
  // On an upright tablet the card is low enough that the arcs keep the width above it.
  const usual = Math.round(Math.min(500, width * 0.36));
  const left = width > height ? Math.max(usual, beside) : usual;
  return { top: 72, bottom: 48, left, right: 48 };
}

/** The smaller side of the map area left visible after padding. */
export function visibleFrame(width: number, height: number, padding: Padding): number {
  return Math.min(width - padding.left - padding.right, height - padding.top - padding.bottom);
}
