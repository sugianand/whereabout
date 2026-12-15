import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { StyleSpecification } from "maplibre-gl";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FakeMap, FakeMarker, resetFakes, workerUrls } from "@/test/maplibre-mock";
import {
  GLOBE_PALETTES,
  countryMarkPaint,
  globePaint,
  globeSky,
  revealLineColor,
} from "@/lib/basemap";
import { haversineKm, type LngLat } from "@/lib/geo";
import { setTheme } from "@/lib/theme";
import type { RevealLines, RevealView } from "@/lib/reveal";

import Globe, {
  CLICK_TOLERANCE_PX,
  INITIAL_VIEW,
  NO_PADDING,
  cardInset,
  movedTooFarForClick,
} from "./Globe";

vi.mock("maplibre-gl", async () => (await import("@/test/maplibre-mock")).maplibreMock);

function Harness({
  initial = null,
  disabled = false,
  reveal = null,
}: {
  initial?: LngLat | null;
  disabled?: boolean;
  reveal?: RevealView | null;
}) {
  const [pin, setPin] = useState<LngLat | null>(initial);
  return <Globe pin={pin} onPinChange={setPin} disabled={disabled} reveal={reveal} />;
}

async function renderGlobe(props: Parameters<typeof Harness>[0] = {}) {
  const view = render(<Harness {...props} />);
  await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
  const map = FakeMap.instances[0];
  act(() => map.emit("load"));
  return { ...view, map, globe: screen.getByRole("application") };
}

function marker() {
  return FakeMarker.instances.at(-1);
}

beforeEach(resetFakes);
afterEach(() => vi.clearAllMocks());

describe("Globe", () => {
  it("fetches no map while held, then builds one map and keeps it whatever hold does next", async () => {
    const props = { pin: null, onPinChange: () => {} };
    const view = render(<Globe {...props} hold />);
    await new Promise((r) => setTimeout(r, 30));
    expect(FakeMap.instances).toHaveLength(0);
    // Keyboard placement doesn't need the map, so the globe is there to focus already.
    expect(screen.getByRole("application")).toBeInTheDocument();
    view.rerender(<Globe {...props} hold={false} />);
    await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
    view.rerender(<Globe {...props} hold />);
    await new Promise((r) => setTimeout(r, 30));
    expect(FakeMap.instances).toHaveLength(1);
    expect(FakeMap.instances[0].removed).toBeFalsy();
  });

  it("creates a globe-projection map with its own keyboard handling", async () => {
    const { map } = await renderGlobe();
    const style = map.options.style as { projection: { type: string } };
    expect(style.projection).toEqual({ type: "globe" });
    expect(map.options.keyboard).toBe(false);
    expect(workerUrls).toEqual(["/vendor/maplibre-gl-worker-6.13.0.mjs"]);
    expect(screen.getByText("Place your pin")).toBeInTheDocument();
  });

  it("places a pin where the player clicks and moves it on the next click", async () => {
    const { map } = await renderGlobe();

    act(() => map.click(2.3522, 48.8566));
    expect(screen.getByText("Your pin: 48.86° N, 2.35° E")).toBeInTheDocument();
    expect(marker()?.lngLat).toEqual([2.3522, 48.8566]);
    expect(marker()?.map).toBe(map);

    act(() => map.click(-43.2, -22.9));
    expect(screen.getByText("Your pin: 22.90° S, 43.20° W")).toBeInTheDocument();
    expect(FakeMarker.instances).toHaveLength(1);
    expect(marker()?.lngLat).toEqual([-43.2, -22.9]);
  });

  it("wraps clicks past the antimeridian into normal longitudes", async () => {
    const { map } = await renderGlobe();
    act(() => map.click(190, 10));
    expect(marker()?.lngLat).toEqual([-170, 10]);
  });

  it("accepts a click straight after being enabled, before passive effects run", async () => {
    const view = render(<Harness disabled />);
    await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
    const map = FakeMap.instances[0];
    act(() => map.emit("load"));
    // Re-render enabled and click in the same synchronous block: no effects flush between.
    act(() => {
      view.rerender(<Harness disabled={false} />);
    });
    act(() => map.click(5, 5));
    expect(screen.getByText("Your pin: 5.00° N, 5.00° E")).toBeInTheDocument();
  });

  it("ignores clicks while disabled", async () => {
    const { map } = await renderGlobe({ disabled: true });
    act(() => map.click(2, 48));
    expect(screen.getByText("Place your pin")).toBeInTheDocument();
    expect(FakeMarker.instances).toHaveLength(0);
  });

  it("treats a press that travelled as a spin, even if MapLibre reports a click", async () => {
    const { map, globe } = await renderGlobe();
    fireEvent.pointerDown(globe, { isPrimary: true, button: 0, clientX: 300, clientY: 200 });
    act(() => map.click(10, 20, { x: 140, y: 220 }));
    expect(screen.getByText("Place your pin")).toBeInTheDocument();
    expect(FakeMarker.instances).toHaveLength(0);
  });

  it("still places a pin for a tap that wobbles less than the click tolerance", async () => {
    const { map, globe } = await renderGlobe();
    fireEvent.pointerDown(globe, { isPrimary: true, button: 0, clientX: 300, clientY: 200 });
    act(() => map.click(10, 20, { x: 302, y: 201 }));
    expect(screen.getByText("Your pin: 20.00° N, 10.00° E")).toBeInTheDocument();
  });

  it("judges each click by its own press", async () => {
    const { map, globe } = await renderGlobe();
    fireEvent.pointerDown(globe, { isPrimary: true, button: 0, clientX: 300, clientY: 200 });
    act(() => map.click(10, 20, { x: 100, y: 200 }));
    // A second finger or a right-button press never starts a tap of its own.
    fireEvent.pointerDown(globe, { isPrimary: false, button: 0, clientX: 100, clientY: 200 });
    fireEvent.pointerDown(globe, { isPrimary: true, button: 2, clientX: 100, clientY: 200 });
    fireEvent.pointerDown(globe, { isPrimary: true, button: 0, clientX: 50, clientY: 50 });
    act(() => map.click(-5, 5, { x: 50, y: 51 }));
    expect(screen.getByText("Your pin: 5.00° N, 5.00° W")).toBeInTheDocument();
  });

  it("can be played without a mouse", async () => {
    const { map, globe } = await renderGlobe();
    map.center = { lng: 100, lat: 0 };

    fireEvent.keyDown(globe, { key: "Enter" });
    expect(screen.getByText("Your pin: 0.00° N, 100.00° E")).toBeInTheDocument();

    fireEvent.keyDown(globe, { key: "ArrowUp" });
    expect(screen.getByText("Your pin: 1.00° N, 100.00° E")).toBeInTheDocument();

    fireEvent.keyDown(globe, { key: "ArrowLeft", shiftKey: true });
    expect(screen.getByText("Your pin: 1.00° N, 90.00° E")).toBeInTheDocument();
    expect(marker()?.lngLat).toEqual([90, 1]);
    expect(map.easeToCalls.at(-1)?.center).toEqual([90, 1]);

    fireEvent.keyDown(globe, { key: "+" });
    fireEvent.keyDown(globe, { key: "-" });
    expect(map.zoomInCalls).toBe(1);
    expect(map.zoomOutCalls).toBe(1);
  });

  it("starts arrow-key movement from the centre of the view when there is no pin", async () => {
    const { map, globe } = await renderGlobe();
    map.center = { lng: -60, lat: -10 };
    fireEvent.keyDown(globe, { key: "ArrowRight" });
    expect(screen.getByText("Your pin: 10.00° S, 59.00° W")).toBeInTheDocument();
  });

  it("does not move the pin from the keyboard while disabled, but still zooms", async () => {
    const { map, globe } = await renderGlobe({ initial: { lng: 0, lat: 0 }, disabled: true });
    fireEvent.keyDown(globe, { key: "ArrowUp" });
    fireEvent.keyDown(globe, { key: "+" });
    expect(screen.getByText("Your pin: 0.00° N, 0.00° E")).toBeInTheDocument();
    expect(map.zoomInCalls).toBe(1);
  });

  it("shows a pin passed in before the map finished loading", async () => {
    await renderGlobe({ initial: { lng: 139.69, lat: 35.69 } });
    expect(marker()?.lngLat).toEqual([139.69, 35.69]);
  });

  it("removes the map when unmounted", async () => {
    const { map, unmount } = await renderGlobe();
    unmount();
    expect(map.removed).toBe(true);
  });

  describe("view controls", () => {
    it("keeps the globe north up: no tilting or twisting", async () => {
      const { map } = await renderGlobe();
      expect(map.options).toMatchObject({
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        maxPitch: 0,
      });
      expect(map.rotationDisabled).toBe(true);
    });

    it("zooms with the on-screen buttons", async () => {
      const { map } = await renderGlobe();
      fireEvent.click(screen.getByRole("button", { name: "Zoom in on the globe" }));
      fireEvent.click(screen.getByRole("button", { name: "Zoom in on the globe" }));
      fireEvent.click(screen.getByRole("button", { name: "Zoom out of the globe" }));
      expect([map.zoomInCalls, map.zoomOutCalls]).toEqual([2, 1]);
    });

    it("recenters on the whole world after the player has wandered off", async () => {
      const { map } = await renderGlobe();
      act(() => map.jumpTo({ center: [150, -60], zoom: 6 }));
      fireEvent.click(screen.getByRole("button", { name: "Recenter the globe" }));
      expect(map.easeToCalls.at(-1)).toMatchObject({
        center: [INITIAL_VIEW.center.lng, INITIAL_VIEW.center.lat],
        zoom: INITIAL_VIEW.zoom,
        padding: NO_PADDING,
        bearing: 0,
        pitch: 0,
      });
    });

    it("recenters while the pin is locked, since looking around is always allowed", async () => {
      const { map } = await renderGlobe({ disabled: true });
      fireEvent.click(screen.getByRole("button", { name: "Recenter the globe" }));
      expect(map.easeToCalls).toHaveLength(1);
    });
  });

  describe("reveal", () => {
    const KYOTO = { lng: 135.7681, lat: 35.0116 };
    const view: RevealView = {
      truth: KYOTO,
      guesses: [
        { actor: "player", at: { lng: 2.35, lat: 48.86 } },
        { actor: "atlas", at: { lng: 135.5, lat: 34.69 } },
      ],
    };
    const lines = (map: FakeMap) => map.sources.reveal.data as RevealLines;
    const markerClasses = () =>
      FakeMarker.instances.filter((m) => m.map).map((m) => m.element.className);

    function setReducedMotion(reduce: boolean) {
      window.matchMedia = vi.fn((query: string) => ({
        matches: query.includes("reduced-motion") ? reduce : false,
      })) as unknown as typeof window.matchMedia;
    }
    afterEach(() => {
      // @ts-expect-error jsdom has no matchMedia; remove the stub between tests.
      delete window.matchMedia;
    });

    it("adds the arc layers when the map loads, with nothing drawn yet", async () => {
      const { map } = await renderGlobe();
      expect(map.layers.map((l) => l.id)).toEqual([
        "reveal-glow",
        "reveal-line",
        "ring-line",
        "ring-line-atlas",
      ]);
      expect(lines(map).features).toHaveLength(0);
      expect((map.sources.rings!.data as RevealLines).features).toHaveLength(0);
    });

    it("draws Bullseye's rings true on the sphere, redraws them and clears them", async () => {
      const center = { lng: 10, lat: 50 };
      const props = { pin: center, onPinChange: () => {} };
      const view = render(<Globe {...props} rings={[{ actor: "player", center, km: 750 }]} />);
      await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
      const map = FakeMap.instances[0]!;
      act(() => map.emit("load"));
      const rings = () => (map.sources.rings!.data as RevealLines).features;
      await waitFor(() => expect(rings()).toHaveLength(1));
      const [lng, lat] = rings()[0]!.geometry.coordinates[10]!;
      expect(haversineKm(center, { lng: lng!, lat: lat! })).toBeCloseTo(750, 3);

      view.rerender(
        <Globe
          {...props}
          rings={[
            { actor: "player", center, km: 250 },
            { actor: "atlas", center: { lng: 12, lat: 41 }, km: 2000 },
          ]}
        />,
      );
      expect(rings().map((f) => f.properties.actor)).toEqual(["player", "atlas"]);
      view.rerender(<Globe {...props} rings={[]} />);
      expect(rings()).toHaveLength(0);
    });

    it("draws an arc from every guess to the truth and pins Atlas and the truth", async () => {
      setReducedMotion(true);
      const { map } = await renderGlobe({ initial: view.guesses[0].at, reveal: view });
      const drawn = lines(map).features;
      expect(drawn.map((f) => f.properties.actor)).toEqual(["player", "atlas"]);
      for (const f of drawn) {
        expect(f.geometry.coordinates.at(-1)![0]).toBeCloseTo(KYOTO.lng, 5);
      }
      expect(markerClasses()).toEqual([
        "globe-pin",
        "globe-pin globe-pin--atlas",
        "globe-pin globe-pin--truth",
      ]);
      expect(screen.getByText("It was here: 35.01° N, 135.77° E")).toBeInTheDocument();
    });

    it("jumps instead of flying when the player prefers reduced motion", async () => {
      setReducedMotion(true);
      const { map } = await renderGlobe({ reveal: view });
      expect(map.jumpToCalls).toHaveLength(1);
      expect(map.easeToCalls).toHaveLength(0);
    });

    it("animates the arcs and drops the truth pin once they land", async () => {
      setReducedMotion(false);
      const { map } = await renderGlobe({ reveal: view });
      expect(map.easeToCalls).toHaveLength(1);
      await waitFor(() => expect(markerClasses()).toContain("globe-pin globe-pin--truth"), {
        timeout: 3000,
      });
      expect(lines(map).features[0].geometry.coordinates.length).toBeGreaterThan(90);
    });

    it("clears the arcs and reveal pins for the next round", async () => {
      setReducedMotion(true);
      const view2 = render(<Harness reveal={view} />);
      await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
      const map = FakeMap.instances[0];
      act(() => map.emit("load"));
      expect(lines(map).features).toHaveLength(2);
      view2.rerender(<Harness reveal={null} />);
      expect(lines(map).features).toHaveLength(0);
      expect(markerClasses()).toEqual([]);
    });

    it("puts the whole world back in the middle of the frame for the next round", async () => {
      // Regression: the reveal pads one side of the camera to make room for its card, and
      // MapLibre keeps padding between moves, so later rounds showed the globe off-centre.
      setReducedMotion(false);
      const rendered = render(<Harness reveal={null} />);
      await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
      const map = FakeMap.instances[0];
      act(() => map.emit("load"));
      rendered.rerender(<Harness reveal={view} />);
      expect(map.getPadding()).not.toEqual(NO_PADDING);

      rendered.rerender(<Harness reveal={null} />);
      const back = map.easeToCalls.at(-1)!;
      expect(back.center).toEqual([INITIAL_VIEW.center.lng, INITIAL_VIEW.center.lat]);
      expect(back).toMatchObject({ zoom: INITIAL_VIEW.zoom, padding: NO_PADDING, bearing: 0 });
      expect(map.getPadding()).toEqual(NO_PADDING);
      const frame = screen.getByRole("application");
      expect(frame.dataset.padding).toBe("0,0,0,0");
      expect(frame.dataset.zoom).toBe(INITIAL_VIEW.zoom.toFixed(2));
    });

    it("does not move the camera when a round starts without a reveal before it", async () => {
      const { map } = await renderGlobe();
      expect(map.easeToCalls).toHaveLength(0);
      expect(map.jumpToCalls).toHaveLength(0);
    });

    it("reframes the answer when Show the answer again is pressed", async () => {
      setReducedMotion(true);
      const { map } = await renderGlobe({ reveal: view });
      const framed = map.jumpToCalls[0];
      act(() => map.jumpTo({ center: [0, 0], zoom: 5, padding: NO_PADDING })); // player wanders off
      fireEvent.click(screen.getByRole("button", { name: "Show the answer again" }));
      expect(map.easeToCalls.at(-1)).toMatchObject({
        center: framed.center,
        zoom: framed.zoom,
        padding: framed.padding,
      });
    });

    describe("Atlas's belief heatmap", () => {
      const withBelief: RevealView = { ...view, belief: { JP: 0.64, KR: 0.09 } };
      const heat = (map: FakeMap) => map.paint.belief?.["fill-opacity"];

      it("shades Atlas's countries at the reveal and clears them for the next round", async () => {
        setReducedMotion(true);
        const rendered = render(<Harness reveal={null} />);
        await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
        const map = FakeMap.instances[0];
        act(() => map.emit("load"));
        expect(heat(map)).toBeUndefined();

        rendered.rerender(<Harness reveal={withBelief} />);
        expect(heat(map)).toEqual(["match", ["get", "n"], "392", 0.44, "410", 0.165, 0]);

        rendered.rerender(<Harness reveal={null} />);
        expect(heat(map)).toBe(0);
      });

      it("shades nothing when the reveal has no belief (atlas.json from before the heatmap)", async () => {
        setReducedMotion(true);
        const { map } = await renderGlobe({ reveal: view });
        expect(heat(map)).toBeUndefined();
      });
    });
  });
});

describe("Globe by day", () => {
  type Listener = () => void;
  let deviceLight = false;
  const listeners = new Set<Listener>();
  beforeEach(() => {
    deviceLight = false;
    listeners.clear();
    window.matchMedia = vi.fn((query: string) => ({
      get matches() {
        return query === "(prefers-color-scheme: light)" ? deviceLight : false;
      },
      addEventListener: (_: string, fn: Listener) => listeners.add(fn),
      removeEventListener: (_: string, fn: Listener) => listeners.delete(fn),
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    setTheme("system");
    localStorage.clear();
    // @ts-expect-error jsdom has no matchMedia; remove the stub between tests.
    delete window.matchMedia;
  });

  const ocean = (map: FakeMap) => (map.options.style as StyleSpecification).layers[0].paint;

  it("loads by night on a dark device and by day on a light one", async () => {
    const { map, globe } = await renderGlobe();
    expect(ocean(map)).toEqual({ "background-color": GLOBE_PALETTES.night.ocean });
    expect(globe).toHaveAttribute("data-light", "night");
    expect(map.sky).toBeUndefined(); // Nothing to repaint.
    cleanup();
    resetFakes();

    deviceLight = true;
    const day = await renderGlobe();
    expect(ocean(day.map)).toEqual({ "background-color": GLOBE_PALETTES.day.ocean });
    expect((day.map.options.style as StyleSpecification).sky).toEqual(globeSky("day"));
    expect(day.globe).toHaveAttribute("data-light", "day");
    expect(day.map.sky).toBeUndefined();
    // The arcs are drawn in the day's accents from the start.
    const line = day.map.layers.find((l) => l.id === "reveal-line") as unknown as {
      paint: Record<string, unknown>;
    };
    expect(line.paint["line-color"]).toEqual(revealLineColor("day"));
  });

  it("repaints in place when the player picks Light, and back for Dark, keeping the pin", async () => {
    const { map, globe } = await renderGlobe();
    act(() => map.click(2.35, 48.86));
    const pin = marker();

    act(() => setTheme("light"));
    expect(globe).toHaveAttribute("data-light", "day");
    for (const [layer, property, value] of globePaint("day")) {
      expect(map.paint[layer]?.[property], layer).toEqual(value);
    }
    expect(map.paint["reveal-line"]["line-color"]).toEqual(revealLineColor("day"));
    expect(map.paint["reveal-glow"]["line-color"]).toEqual(revealLineColor("day"));
    expect(map.sky).toEqual(globeSky("day"));
    // The same map and the same pin: no reload, nothing lost.
    expect(FakeMap.instances).toHaveLength(1);
    expect(marker()).toBe(pin);
    expect(pin?.map).toBe(map);

    act(() => setTheme("dark"));
    expect(globe).toHaveAttribute("data-light", "night");
    expect(map.paint.ocean["background-color"]).toBe(GLOBE_PALETTES.night.ocean);
    expect(map.sky).toEqual(globeSky("night"));
  });

  it("follows the device when it turns light, unless the player holds Dark", async () => {
    const { map, globe } = await renderGlobe();
    deviceLight = true;
    act(() => listeners.forEach((fn) => fn()));
    expect(globe).toHaveAttribute("data-light", "day");
    expect(map.paint.land["fill-color"]).toBe(GLOBE_PALETTES.day.land);

    act(() => setTheme("dark"));
    expect(globe).toHaveAttribute("data-light", "night");
    act(() => listeners.forEach((fn) => fn()));
    expect(globe).toHaveAttribute("data-light", "night");
  });

  it("marks Country Streak's countries in the day's colours", async () => {
    deviceLight = true;
    render(<Globe pin={null} onPinChange={() => {}} countries={{ picked: "FR", answer: "ES" }} />);
    await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
    const map = FakeMap.instances[0];
    act(() => map.emit("load"));
    expect(map.paint.pick["fill-color"]).toEqual(
      countryMarkPaint({ picked: "FR", answer: "ES" }, "day").color,
    );
  });
});

describe("movedTooFarForClick", () => {
  it("lets taps through and stops drags at MapLibre's tolerance", () => {
    const down = { x: 10, y: 10 };
    expect(movedTooFarForClick(down, { x: 10, y: 10 })).toBe(false);
    expect(movedTooFarForClick(down, { x: 10 + CLICK_TOLERANCE_PX - 0.5, y: 10 })).toBe(false);
    expect(movedTooFarForClick(down, { x: 10 + CLICK_TOLERANCE_PX, y: 10 })).toBe(true);
    expect(movedTooFarForClick(down, { x: 13, y: 14 })).toBe(true);
  });

  it("trusts MapLibre when either end of the press is unknown", () => {
    expect(movedTooFarForClick(null, { x: 0, y: 0 })).toBe(false);
    expect(movedTooFarForClick({ x: 0, y: 0 }, null)).toBe(false);
  });
});

describe("cardInset", () => {
  const box = (el: HTMLElement, top: number, bottom: number, left: number, right: number) => {
    el.getBoundingClientRect = () => ({ top, bottom, left, right }) as DOMRect;
  };

  it("measures how far up and across the globe's frame the stage's result card reaches", () => {
    const stage = document.createElement("div");
    stage.className = "wb-stage";
    const frame = document.createElement("div");
    const card = document.createElement("section");
    card.className = "wb-card";
    stage.append(frame, card);
    document.body.append(stage);
    box(frame, 0, 839, 0, 412);
    box(card, 409, 827, 12, 400);
    expect(cardInset(frame)).toEqual({ bottom: 430, left: 400 });
    stage.remove();
  });

  it("is 0 with no card on screen, so the usual padding stands", () => {
    const stage = document.createElement("div");
    stage.className = "wb-stage";
    const frame = document.createElement("div");
    stage.append(frame);
    expect(cardInset(frame)).toEqual({ bottom: 0, left: 0 });
    expect(cardInset(null)).toEqual({ bottom: 0, left: 0 });
  });
});
