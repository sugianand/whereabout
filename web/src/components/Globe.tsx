"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import {
  BELIEF_LAYER,
  PICK_LAYER,
  buildGlobeStyle,
  countryMarkPaint,
  globePaint,
  globeSky,
  revealLineColor,
  type CountryMarks,
  type GlobeLight,
} from "@/lib/basemap";
import { beliefFillOpacity, type Belief } from "@/lib/belief";
import { formatLngLat, normalize, nudge, type Direction, type LngLat } from "@/lib/geo";
import { maplibreWorkerUrl } from "@/lib/maplibre-worker";
import { useColorScheme } from "@/lib/useTheme";
import {
  NO_CARD,
  REVEAL_DRAW_MS,
  easeOut,
  revealCamera,
  revealLines,
  revealPadding,
  ringLines,
  visibleFrame,
  type CardInset,
  type RevealLines,
  type RevealView,
  type RingMark,
} from "@/lib/reveal";

export type GlobeProps = {
  /** The player's pin, or null before they have placed one. */
  pin: LngLat | null;
  /** Pins already dropped on this photo (Hot and cold), numbered and left on the globe. */
  trail?: readonly LngLat[];
  /** Called with the new location whenever the player places or moves the pin. */
  onPinChange: (pin: LngLat) => void;
  /** Disable pin placement, e.g. while a guess is being scored. */
  disabled?: boolean;
  /** After a guess: the true location and every guess, drawn as arcs that land on the truth. */
  reveal?: RevealView | null;
  /** Rings around pins (Bullseye): the player's bet while guessing, and Atlas's at the reveal. */
  rings?: readonly RingMark[] | null;
  /**
   * Atlas's pin shown while guessing (Second opinion): drawn in Atlas's colour and turned to
   * face the player as it appears. Pass null at the reveal, which draws Atlas's pin itself.
   */
  atlasPin?: LngLat | null;
  /** Countries to fill in (Country Streak): the player's pick, and the answer once shown. */
  countries?: CountryMarks | null;
  /**
   * While true, MapLibre (about a megabyte of script) is not fetched yet, so something more
   * urgent, the round's first photo, has the connection to itself. Once false it loads, and
   * setting it back to true changes nothing.
   */
  hold?: boolean;
  className?: string;
};

/** The performance mark the globe sets as it starts fetching MapLibre (`e2e/first-photo.spec.ts`). */
export const GLOBE_LOAD_MARK = "whereabout:globe-load";

const REVEAL_SOURCE = "reveal";
const RING_SOURCE = "rings";
const EMPTY_LINES: RevealLines = { type: "FeatureCollection", features: [] };

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/** Adds the arc layers once the style has loaded. Colors follow docs/design.md. */
function addRevealLayers(map: MapLibreMap, light: GlobeLight) {
  map.addSource(REVEAL_SOURCE, { type: "geojson", data: EMPTY_LINES });
  const color = revealLineColor(light);
  map.addLayer({
    id: "reveal-glow",
    type: "line",
    source: REVEAL_SOURCE,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": 9, "line-opacity": 0.22, "line-blur": 4 },
  });
  map.addLayer({
    id: "reveal-line",
    type: "line",
    source: REVEAL_SOURCE,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": color, "line-width": 2.5 },
  });
  // Rings under the arcs. Atlas's is dashed, so colour is never the only way to tell them apart.
  map.addSource(RING_SOURCE, { type: "geojson", data: EMPTY_LINES });
  map.addLayer(
    {
      id: "ring-line",
      type: "line",
      source: RING_SOURCE,
      filter: ["==", ["get", "actor"], "player"],
      layout: { "line-join": "round" },
      paint: { "line-color": color, "line-width": 2.5, "line-opacity": 0.9 },
    },
    "reveal-glow",
  );
  map.addLayer(
    {
      id: "ring-line-atlas",
      type: "line",
      source: RING_SOURCE,
      filter: ["==", ["get", "actor"], "atlas"],
      paint: {
        "line-color": color,
        "line-width": 2.5,
        "line-opacity": 0.9,
        "line-dasharray": [2, 1.5],
      },
    },
    "reveal-glow",
  );
}

/** Repaints a loaded globe in the other chart: sea, land, borders, sky, heatmap and arcs. */
function paintChart(map: MapLibreMap, light: GlobeLight) {
  for (const [layer, property, value] of globePaint(light)) {
    map.setPaintProperty(layer, property, value);
  }
  map.setPaintProperty("reveal-glow", "line-color", revealLineColor(light));
  map.setPaintProperty("reveal-line", "line-color", revealLineColor(light));
  map.setPaintProperty("ring-line", "line-color", revealLineColor(light));
  map.setPaintProperty("ring-line-atlas", "line-color", revealLineColor(light));
  map.setSky(globeSky(light));
}

function setRevealLines(map: MapLibreMap, data: RevealLines) {
  const source = map.getSource(REVEAL_SOURCE) as { setData(d: RevealLines): void } | undefined;
  source?.setData(data);
}

/** Shades countries by Atlas's belief, or clears the heatmap when there is none. */
function setBeliefHeat(map: MapLibreMap, belief: Belief | null | undefined) {
  map.setPaintProperty(BELIEF_LAYER, "fill-opacity", beliefFillOpacity(belief));
}

const ARROW_KEYS: Record<string, Direction> = {
  ArrowUp: "north",
  ArrowDown: "south",
  ArrowLeft: "west",
  ArrowRight: "east",
};

/** Degrees moved per arrow key press; Shift moves ten times as far. */
export const KEY_STEP_DEGREES = 1;
export const KEY_STEP_LARGE_DEGREES = 10;

export const INITIAL_VIEW = { center: { lng: 10, lat: 20 } satisfies LngLat, zoom: 1.4 };

/**
 * How far the stage's result card reaches into the globe's frame from its bottom and left edges,
 * in px, or 0 for both when there is no card on screen. The card rises in with a transform, which is taken off so
 * the camera is framed for where the card comes to rest, not where it starts.
 */
export function cardInset(frame: HTMLElement | null): CardInset {
  const card = frame?.closest(".wb-stage")?.querySelector<HTMLElement>(".wb-card");
  if (!frame || !card) return NO_CARD;
  const transform = getComputedStyle(card).transform;
  const shift =
    transform && transform !== "none" && typeof DOMMatrix !== "undefined"
      ? new DOMMatrix(transform).m42
      : 0;
  const at = card.getBoundingClientRect();
  const within = frame.getBoundingClientRect();
  return {
    bottom: Math.max(0, within.bottom - (at.top - shift)),
    left: Math.max(0, at.right - within.left),
  };
}

/** No padding: the globe sits in the middle of the frame. */
export const NO_PADDING = { top: 0, bottom: 0, left: 0, right: 0 };

/** How long the camera takes to swing back to the whole world. */
export const RECENTER_MS = 600;

/**
 * Back to the whole world, north up, in the middle of the frame. MapLibre keeps the padding of
 * the last camera move, and the reveal pads one side heavily to make room for its card, so
 * padding must be cleared explicitly or every later round shows the globe pushed off-centre.
 */
function showWholeWorld(map: MapLibreMap, animate: boolean) {
  map.resize();
  const camera = {
    center: [INITIAL_VIEW.center.lng, INITIAL_VIEW.center.lat] as [number, number],
    zoom: INITIAL_VIEW.zoom,
    bearing: 0,
    pitch: 0,
    padding: NO_PADDING,
  };
  if (animate) map.easeTo({ ...camera, duration: RECENTER_MS });
  else map.jumpTo(camera);
}

/** How far, in CSS pixels, a press may travel and still count as a tap (MapLibre's default). */
export const CLICK_TOLERANCE_PX = 3;

/**
 * Whether a press that went down at `down` and clicked at `up` was a drag, not a tap.
 *
 * MapLibre drops its own record of where a press began whenever the map is stopped, and
 * resizing the map stops it. So when the globe changes size mid-drag (the photo above it
 * finishing loading, a phone's address bar sliding away, a rotation), MapLibre reports the
 * end of a spin as a click, and a pin would land wherever the player let go.
 */
export function movedTooFarForClick(
  down: { x: number; y: number } | null,
  up: { x: number; y: number } | null,
): boolean {
  if (!down || !up) return false;
  return Math.hypot(up.x - down.x, up.y - down.y) >= CLICK_TOLERANCE_PX;
}

/** Mirrors the live camera onto the frame, so tests and debugging can see what MapLibre did. */
function recordCamera(map: MapLibreMap, el: HTMLElement | null) {
  if (!el) return;
  const p = map.getPadding();
  el.dataset.padding = [p.top, p.right, p.bottom, p.left].map((v) => Math.round(v ?? 0)).join(",");
  el.dataset.zoom = map.getZoom().toFixed(2);
}

export function createPinElement(
  variant: "player" | "atlas" | "truth" = "player",
  label?: string,
): HTMLElement {
  // MapLibre positions the outer element with its own `transform`, so the drop shape is
  // drawn by an inner element that can be rotated freely.
  const el = document.createElement("div");
  el.className = variant === "player" ? "globe-pin" : `globe-pin globe-pin--${variant}`;
  el.setAttribute("aria-hidden", "true");
  const drop = document.createElement("div");
  drop.className = "globe-pin__drop";
  el.appendChild(drop);
  if (label) {
    // Upright over the rotated drop, so a seat number reads the right way up.
    el.classList.add("globe-pin--labelled");
    const tag = document.createElement("span");
    tag.className = "globe-pin__label";
    tag.textContent = label;
    el.appendChild(tag);
  }
  return el;
}

/**
 * A spinnable 3D globe (MapLibre GL, globe projection) where the player drops a guess pin.
 *
 * Mouse and touch: click or tap to place the pin; drag to spin; scroll or pinch to zoom. The
 * globe stays north up (no tilting or twisting), and the zoom and recenter buttons bring it back
 * to the whole world whenever the player gets lost.
 * Keyboard: focus the globe, press Enter to drop a pin at the centre of the view, then use
 * the arrow keys to move it (Shift for bigger steps) and +/- to zoom.
 */
export default function Globe({
  pin,
  trail,
  onPinChange,
  disabled = false,
  reveal = null,
  rings = null,
  atlasPin = null,
  countries = null,
  hold = false,
  className,
}: GlobeProps) {
  // Latched: once released, the map is built and kept, whatever `hold` does next.
  const [released, setReleased] = useState(!hold);
  if (!hold && !released) setReleased(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<Marker | null>(null);
  const markerClassRef = useRef<typeof Marker | null>(null);
  const revealMarkersRef = useRef<Marker[]>([]);
  // The reveal's camera, so "Recenter" can reframe the answer; null while guessing.
  const revealCameraRef = useRef<Parameters<MapLibreMap["easeTo"]>[0] | null>(null);
  const hadRevealRef = useRef(false);
  // Where the current press went down, kept by the globe itself (see movedTooFarForClick).
  const pressRef = useRef<{ x: number; y: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  // By day when the site is light: the chart follows the theme, live, while a game is open.
  const light: GlobeLight = useColorScheme() === "light" ? "day" : "night";
  const lightRef = useRef(light);
  // The chart the map is painted in now, so a repaint only happens on a real change.
  const paintedRef = useRef<GlobeLight | null>(null);

  // The map is created once; these refs let its event handlers see the latest props. They are
  // synced in a layout effect, before paint: a passive effect runs after paint, and a click in
  // that gap would see a stale `disabled` and be dropped.
  const onPinChangeRef = useRef(onPinChange);
  const disabledRef = useRef(disabled);
  useLayoutEffect(() => {
    onPinChangeRef.current = onPinChange;
    disabledRef.current = disabled;
    lightRef.current = light;
  }, [onPinChange, disabled, light]);

  useEffect(() => {
    if (!released) return;
    let cancelled = false;
    let map: MapLibreMap | null = null;

    performance.mark?.(GLOBE_LOAD_MARK);
    // MapLibre touches `window` on import, so load it only in the browser.
    import("maplibre-gl")
      .then(({ Map, Marker, getVersion, setWorkerUrl }) => {
        if (cancelled || !containerRef.current) return;
        setWorkerUrl(maplibreWorkerUrl(getVersion()));
        paintedRef.current = lightRef.current;
        map = new Map({
          container: containerRef.current,
          style: buildGlobeStyle(lightRef.current),
          center: [INITIAL_VIEW.center.lng, INITIAL_VIEW.center.lat],
          zoom: INITIAL_VIEW.zoom,
          minZoom: 0.5,
          maxZoom: 9,
          // Spinning is all a guess needs: tilting or twisting the globe only gets players lost.
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          maxPitch: 0,
          // Keyboard play is handled by the wrapper so it can move the pin, not just the camera.
          keyboard: false,
          attributionControl: { compact: true },
        });
        map.on("click", (event) => {
          const press = pressRef.current;
          pressRef.current = null;
          if (disabledRef.current) return;
          const up = event.originalEvent
            ? { x: event.originalEvent.clientX, y: event.originalEvent.clientY }
            : null;
          if (movedTooFarForClick(press, up)) return;
          onPinChangeRef.current(normalize({ lng: event.lngLat.lng, lat: event.lngLat.lat }));
        });
        map.touchZoomRotate.disableRotation();
        map.on("moveend", () => {
          if (map) recordCamera(map, containerRef.current);
        });
        map.on("load", () => {
          if (cancelled || !map) return;
          foldCredits(containerRef.current);
          addRevealLayers(map, lightRef.current);
          recordCamera(map, containerRef.current);
          setReady(true);
        });
        mapRef.current = map;
        markerClassRef.current = Marker;
      })
      .catch(() => {
        // Most often: the browser has no WebGL. Keyboard placement still works without it.
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      markerRef.current?.remove();
      markerRef.current = null;
      for (const m of revealMarkersRef.current) m.remove();
      revealMarkersRef.current = [];
      map?.remove();
      mapRef.current = null;
    };
  }, [released]);

  // Keep the marker in sync with the controlled `pin` prop.
  useEffect(() => {
    const map = mapRef.current;
    const MarkerClass = markerClassRef.current;
    if (!map || !MarkerClass) return;
    if (!pin) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (!markerRef.current) {
      markerRef.current = new MarkerClass({ element: createPinElement(), anchor: "bottom" })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map);
    } else {
      markerRef.current.setLngLat([pin.lng, pin.lat]);
    }
  }, [pin, ready]);

  // Earlier pins stay on the globe, numbered, so a clue can be read from where it was given.
  useEffect(() => {
    const map = mapRef.current;
    const MarkerClass = markerClassRef.current;
    if (!map || !MarkerClass || !ready || !trail?.length) return;
    const markers = trail.map((at, i) => {
      const element = createPinElement("player", String(i + 1));
      element.classList.add("globe-pin--trail");
      return new MarkerClass({ element, anchor: "bottom" }).setLngLat([at.lng, at.lat]).addTo(map);
    });
    return () => {
      for (const m of markers) m.remove();
    };
  }, [trail, ready]);

  // The reveal: arcs draw from each guess to the truth, the camera frames them, and the gold
  // truth pin drops when the arcs land. Reduced motion jumps straight to the final frame.
  useEffect(() => {
    const map = mapRef.current;
    const MarkerClass = markerClassRef.current;
    if (!map || !MarkerClass || !ready) return;

    const clearMarkers = () => {
      for (const m of revealMarkersRef.current) m.remove();
      revealMarkersRef.current = [];
    };
    clearMarkers();
    if (!reveal) {
      setRevealLines(map, EMPTY_LINES);
      revealCameraRef.current = null;
      // The next round starts on the whole world, centred, whatever the reveal did.
      if (hadRevealRef.current) showWholeWorld(map, !prefersReducedMotion());
      hadRevealRef.current = false;
      return;
    }
    hadRevealRef.current = true;

    for (const g of reveal.guesses) {
      // The player's own pin is the `pin` marker; Atlas's and labelled pins are drawn here.
      if (g.actor === "atlas" || g.label) {
        revealMarkersRef.current.push(
          new MarkerClass({ element: createPinElement(g.actor, g.label), anchor: "bottom" })
            .setLngLat([g.at.lng, g.at.lat])
            .addTo(map),
        );
      }
    }
    const dropTruth = () => {
      revealMarkersRef.current.push(
        new MarkerClass({ element: createPinElement("truth"), anchor: "bottom" })
          .setLngLat([reveal.truth.lng, reveal.truth.lat])
          .addTo(map),
      );
    };

    // The frame may have just changed size (the reveal goes full screen), so size the
    // canvas to it before fitting the camera.
    map.resize();
    const width = containerRef.current?.clientWidth || 800;
    const height = containerRef.current?.clientHeight || 800;
    const padding = revealPadding(width, height, cardInset(containerRef.current));
    const camera = revealCamera(reveal, visibleFrame(width, height, padding));
    const center: [number, number] = [camera.center.lng, camera.center.lat];
    revealCameraRef.current = { center, zoom: camera.zoom, padding, bearing: 0, pitch: 0 };
    if (prefersReducedMotion()) {
      map.jumpTo({ center, zoom: camera.zoom, padding });
      setRevealLines(map, revealLines(reveal, 1));
      dropTruth();
      return clearMarkers;
    }

    map.easeTo({ center, zoom: camera.zoom, padding, duration: REVEAL_DRAW_MS + 200 });
    let frame = 0;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const t = (now - start) / REVEAL_DRAW_MS;
      setRevealLines(map, revealLines(reveal, easeOut(t)));
      if (t < 1) frame = requestAnimationFrame(step);
      else dropTruth();
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      clearMarkers();
    };
  }, [reveal, ready]);

  // Atlas's pin while guessing (Second opinion), with the globe turned to face it, so a pin on
  // the far side is never missed. The zoom stays where it is, so the whole world is still in view.
  const atlasLng = atlasPin?.lng;
  const atlasLat = atlasPin?.lat;
  useEffect(() => {
    const map = mapRef.current;
    const MarkerClass = markerClassRef.current;
    if (!map || !MarkerClass || !ready || atlasLng === undefined || atlasLat === undefined) return;
    const marker = new MarkerClass({ element: createPinElement("atlas"), anchor: "bottom" })
      .setLngLat([atlasLng, atlasLat])
      .addTo(map);
    const camera = { center: [atlasLng, atlasLat] as [number, number], padding: NO_PADDING };
    if (prefersReducedMotion()) map.jumpTo(camera);
    else map.easeTo({ ...camera, duration: RECENTER_MS });
    return () => {
      marker.remove();
    };
  }, [atlasLng, atlasLat, ready]);

  // The heatmap: Atlas's country distribution, shown only while a reveal carries one, and
  // cleared with the reveal so the next round starts on a plain globe.
  const belief = reveal?.belief;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !belief) return;
    setBeliefHeat(map, belief);
    return () => {
      // The map may already be gone when the whole globe unmounts.
      if (mapRef.current) setBeliefHeat(mapRef.current, null);
    };
  }, [belief, ready]);

  // Bullseye's rings, redrawn whenever a pin moves or a bet changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource(RING_SOURCE) as { setData(d: RevealLines): void } | undefined;
    source?.setData(rings?.length ? ringLines(rings) : EMPTY_LINES);
  }, [rings, ready]);

  // Country Streak's marks. Compared by value, so a new object with the same codes is no repaint.
  const picked = countries?.picked ?? null;
  const answer = countries?.answer ?? null;
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const paint = countryMarkPaint({ picked, answer }, light);
    map.setPaintProperty(PICK_LAYER, "fill-color", paint.color);
    map.setPaintProperty(PICK_LAYER, "fill-opacity", paint.opacity);
  }, [picked, answer, light, ready]);

  // The theme changed after the globe loaded (the Colours switch, or the device's own setting):
  // repaint the chart in place, keeping the camera, pins and reveal as they are.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || paintedRef.current === light) return;
    paintChart(map, light);
    paintedRef.current = light;
  }, [light, ready]);

  function recenter() {
    const map = mapRef.current;
    if (!map) return;
    const framed = revealCameraRef.current;
    if (framed) {
      map.resize();
      map.easeTo({ ...framed, duration: prefersReducedMotion() ? 0 : RECENTER_MS });
    } else {
      showWholeWorld(map, !prefersReducedMotion());
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    // Only the first finger or the main button starts a press that can end as a tap.
    if (!event.isPrimary || event.button !== 0) return;
    pressRef.current = { x: event.clientX, y: event.clientY };
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const map = mapRef.current;
    const direction = ARROW_KEYS[event.key];

    if (event.key === "+" || event.key === "=") {
      event.preventDefault();
      map?.zoomIn();
      return;
    }
    if (event.key === "-" || event.key === "_") {
      event.preventDefault();
      map?.zoomOut();
      return;
    }
    if (disabled) return;

    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (pin) return;
      const center = map?.getCenter() ?? INITIAL_VIEW.center;
      onPinChange(normalize({ lng: center.lng, lat: center.lat }));
      return;
    }

    if (direction) {
      event.preventDefault();
      const start = pin ?? normalize(map?.getCenter() ?? INITIAL_VIEW.center);
      const step = event.shiftKey ? KEY_STEP_LARGE_DEGREES : KEY_STEP_DEGREES;
      const next = nudge(start, direction, step);
      onPinChange(next);
      // Follow the pin so keyboard players can see where it went.
      map?.easeTo({ center: [next.lng, next.lat], duration: 200 });
    }
  }

  return (
    <div
      data-light={light}
      className={["globe-wrap relative flex flex-col", className].filter(Boolean).join(" ")}
    >
      <div
        ref={containerRef}
        role="application"
        aria-roledescription="globe"
        aria-label="Globe. Click to place your pin. With the keyboard, press Enter to drop a pin, arrow keys to move it (hold Shift for bigger steps), plus and minus to zoom."
        aria-describedby="globe-pin-status"
        aria-disabled={disabled || undefined}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        data-ready={ready || undefined}
        data-light={light}
        className="globe relative min-h-72 w-full flex-1 overflow-hidden rounded-lg bg-ocean-deep"
      />
      {ready && (
        <div
          role="group"
          aria-label="Globe view"
          className="globe-controls absolute right-2 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1.5"
        >
          <GlobeButton label="Zoom in on the globe" onClick={() => mapRef.current?.zoomIn()}>
            <path d="M10 4v12M4 10h12" />
          </GlobeButton>
          <GlobeButton label="Zoom out of the globe" onClick={() => mapRef.current?.zoomOut()}>
            <path d="M4 10h12" />
          </GlobeButton>
          <GlobeButton
            label={reveal ? "Show the answer again" : "Recenter the globe"}
            onClick={recenter}
          >
            <circle cx="10" cy="10" r="6" />
            <path d="M10 1.5v4M10 14.5v4M1.5 10h4M14.5 10h4" />
          </GlobeButton>
        </div>
      )}
      <p
        id="globe-pin-status"
        aria-live="polite"
        className="tabular mt-2 font-sign text-lg tracking-wide text-chalk-dim"
      >
        {reveal
          ? `It was here: ${formatLngLat(reveal.truth)}`
          : pin
            ? `Your pin: ${formatLngLat(pin)}`
            : "Place your pin"}
      </p>
      {failed && (
        <p role="status" className="mt-1 text-sm text-chalk-dim">
          The globe could not load in this browser. You can still place a pin with the keyboard.
        </p>
      )}
    </div>
  );
}

/**
 * Fold the map's credits into their ⓘ, which opens them again. MapLibre starts them open until the
 * first drag, and on a phone that box covered the top half of the globe, pin included. The basemap
 * is public domain, so nothing needs them on screen unasked.
 */
function foldCredits(container: HTMLElement | null) {
  const credits = container?.querySelector(".maplibregl-ctrl-attrib.maplibregl-compact");
  credits?.classList.remove("maplibregl-compact-show");
  credits?.removeAttribute("open");
}

function GlobeButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-10 place-items-center rounded-full border border-chalk/20 bg-ocean-deep/85 text-chalk shadow-lg backdrop-blur transition hover:bg-ocean-deep hover:text-flare focus-visible:outline-2 focus-visible:outline-flare"
    >
      <svg
        viewBox="0 0 20 20"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        aria-hidden="true"
      >
        {children}
      </svg>
    </button>
  );
}
