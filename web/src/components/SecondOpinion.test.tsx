import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { seededShuffle } from "@/lib/game/daily";
import type { GameRecord } from "@/lib/game/deck";
import { dailySecondOrder, loadSecondDay } from "@/lib/game/secondDaily";
import { BEST_SECOND_KEY, BEST_SECOND_SHARP_KEY } from "@/lib/game/secondOpinion";
import { loadOverrule, overruleTotal } from "@/lib/game/secondOverrule";
import type { CatalogPhoto } from "@/lib/game/types";
import { haversineKm, scoreDistance } from "@/lib/geo";
import { gameFor } from "@/test/deck";
import { FakeMap, FakeMarker, resetFakes } from "@/test/maplibre-mock";

import SecondOpinion from "./SecondOpinion";

vi.mock("maplibre-gl", async () => (await import("@/test/maplibre-mock")).maplibreMock);

// Each photo, where it was taken, where Atlas pinned it, and the country it picked.
const PLACES: [string, string, number, number, number, number, string][] = [
  ["p1", "FR", 2.35, 48.86, -3.7, 40.42, "ES"],
  ["p2", "JP", 139.69, 35.69, 126.98, 37.57, "KR"],
  ["p3", "BR", -47.88, -15.79, -58.38, -34.6, "AR"],
  ["p4", "AU", 151.21, -33.87, 174.76, -36.85, "NZ"],
  ["p5", "EG", 31.24, 30.04, 35.21, 31.77, "IL"],
  ["p6", "CA", -75.7, 45.42, -99.13, 19.43, "MX"],
];

function record([id, country, lng, lat, aLng, aLat, picked]: (typeof PLACES)[number]): GameRecord {
  const photo: CatalogPhoto = {
    id,
    imageUrl: `https://upload.wikimedia.org/${id}.jpg`,
    lng,
    lat,
    place: `Somewhere ${id}`,
    country,
    credit: { author: "A. Photographer", license: "CC BY 4.0", sourceUrl: `https://c/${id}` },
  };
  return {
    photo,
    atlas: {
      lng: aLng,
      lat: aLat,
      confidence: 0.64,
      guessedPlace: `Elsewhere ${id}`,
      topCountries: [{ country: picked, p: 0.64 }],
      clues: [],
    },
  };
}

const RECORDS = PLACES.map(record);
const IDS = RECORDS.map((r) => r.photo.id);
const byId = new Map(RECORDS.map((r) => [r.photo.id, r]));
// random() = 0 shuffles with seed 0.
const ORDER = seededShuffle(IDS, 0)
  .slice(0, 5)
  .map((id) => byId.get(id)!);
const fmt = (n: number) => n.toLocaleString("en-US");
const atlasPoints = ({ atlas, photo }: GameRecord) => scoreDistance(haversineKm(atlas!, photo));

beforeEach(() => {
  resetFakes();
  localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia;
});

async function setup() {
  const game = gameFor(RECORDS);
  render(
    <SecondOpinion deck={game.deck} ids={IDS} loadRecords={game.loadRecords} random={() => 0} />,
  );
  await waitFor(() => expect(FakeMap.instances.length).toBeGreaterThan(0));
  const map = FakeMap.instances.at(-1)!;
  act(() => map.emit("load"));
  await screen.findByRole("button", { name: "Zoom in on the photo" });
  return map;
}

async function onPhoto(i: number) {
  await waitFor(() =>
    expect(document.querySelector("main")).toHaveAttribute("data-photo", ORDER[i]!.photo.id),
  );
}

/** Atlas's pins standing on the globe. */
const atlasMarkers = () =>
  FakeMarker.instances.filter((m) => m.map && m.element.classList.contains("globe-pin--atlas"));

describe("Second opinion", () => {
  it("shows Atlas's pin and its pick from the start, and turns the globe to face it", async () => {
    const map = await setup();
    await onPhoto(0);
    const { atlas } = ORDER[0]!;
    expect(screen.getByText("Second opinion: photo 1 of 5")).toBeInTheDocument();
    const country = new Intl.DisplayNames(["en"], { type: "region" }).of(
      atlas!.topCountries[0]!.country,
    );
    expect(screen.getByTestId("second-pick")).toHaveTextContent(
      `Atlas picked ${country}, 64% sure.`,
    );
    await waitFor(() => expect(atlasMarkers()).toHaveLength(1));
    expect(atlasMarkers()[0]!.lngLat).toEqual([atlas!.lng, atlas!.lat]);
    // Reduced motion (matchMedia matches): the globe jumps straight to Atlas's pin.
    expect(map.jumpToCalls.at(-1)).toMatchObject({ center: [atlas!.lng, atlas!.lat] });
    // No pin of your own yet: only Atlas's can be kept.
    expect(screen.getByRole("button", { name: "Or drop your own pin" })).toBeDisabled();
    fireEvent.keyDown(window, { key: "g" });
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("keeps Atlas's pin by button, scoring what Atlas scores", async () => {
    await setup();
    await onPhoto(0);
    fireEvent.click(screen.getByRole("button", { name: "Keep Atlas's pin" }));
    const card = await screen.findByRole("region");
    const points = atlasPoints(ORDER[0]!);
    expect(within(card).getByRole("heading", { level: 2 })).toHaveTextContent(
      `${fmt(points)} points`,
    );
    expect(within(card).getByTestId("second-verdict")).toHaveTextContent("You kept Atlas's pin");
    expect(within(card).getByTestId("second-you")).toHaveTextContent(
      /^Atlas's pin, which you kept, was [\d,]+ km away/,
    );
    expect(within(card).queryByTestId("second-atlas")).toBeNull();
    expect(screen.getByTestId("second-score")).toHaveTextContent(fmt(points));
    expect(screen.getByTestId("second-atlas-score")).toHaveTextContent(fmt(points));
    expect(within(card).getByRole("button", { name: "Next photo" })).toHaveFocus();
  });

  it("guesses with a moved pin by key, against Atlas's", async () => {
    const map = await setup();
    await onPhoto(0);
    const { photo } = ORDER[0]!;
    act(() => map.click(photo.lng, photo.lat));
    expect(screen.getByRole("button", { name: "Guess with your pin" })).toBeEnabled();
    fireEvent.keyDown(window, { key: "g" });
    const card = await screen.findByRole("region");
    expect(within(card).getByRole("heading", { level: 2 })).toHaveTextContent("5,000 points");
    expect(within(card).getByTestId("second-verdict")).toHaveTextContent(
      /^Your pin was [\d,]+ km nearer than Atlas's$/,
    );
    expect(within(card).getByTestId("second-atlas")).toHaveTextContent(
      `Atlas's pin was ${fmt(Math.round(haversineKm(ORDER[0]!.atlas!, photo)))} km away`,
    );
    // Atlas's pin is drawn once, by the reveal.
    expect(atlasMarkers()).toHaveLength(1);
  });

  it("plays five photos by keyboard and keeps the best, then deals a fresh game", async () => {
    localStorage.setItem(BEST_SECOND_KEY, "9000");
    const map = await setup();
    let atlasTotal = 0;
    for (let i = 0; i < 5; i++) {
      await onPhoto(i);
      const r = ORDER[i]!;
      atlasTotal += atlasPoints(r);
      // On the real place for the first three; Atlas's pin kept for the last two.
      if (i < 3) {
        act(() => map.click(r.photo.lng, r.photo.lat));
        fireEvent.keyDown(window, { key: "g" });
      } else {
        fireEvent.keyDown(window, { key: "k" });
      }
      const card = await screen.findByRole("region");
      fireEvent.click(within(card).getByRole("button", { name: /Next photo|See your score/ }));
    }
    const total = 15000 + atlasPoints(ORDER[3]!) + atlasPoints(ORDER[4]!);
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      `${fmt(total)} points`,
    );
    expect(screen.getByText(/That's your new best!/)).toBeInTheDocument();
    expect(screen.getByTestId("second-final")).toHaveTextContent(
      `Atlas's pins scored ${fmt(atlasTotal)}. You beat Atlas by ${fmt(total - atlasTotal)}.`,
    );
    expect(screen.getByTestId("second-moved")).toHaveTextContent(
      "You moved 3 of 5 pins: 3 landed nearer than Atlas's, 0 further.",
    );
    const rows = screen.getAllByTestId("second-row");
    expect(rows).toHaveLength(5);
    expect(rows[4]).toHaveTextContent(/^Photo 5: kept Atlas's pin/);
    expect(localStorage.getItem(BEST_SECOND_KEY)).toBe(String(total));
    // Three pins moved, every one nearer than Atlas's: kept toward Good call on Stamps.
    expect(localStorage.getItem(BEST_SECOND_SHARP_KEY)).toBe("3");
    // Every photo counted once toward when to overrule on Your map, all 64% sure (high).
    const read = loadOverrule();
    expect(overruleTotal(read)).toEqual({
      photos: 5,
      moved: 3,
      helped: 3,
      hurt: 0,
      keepPoints: atlasTotal,
      movedPoints: 15000,
      movedAtlasPoints: atlasTotal - atlasPoints(ORDER[3]!) - atlasPoints(ORDER[4]!),
    });
    expect(read.bands[2]!.photos).toBe(5);

    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    expect(await screen.findByText("Second opinion: photo 1 of 5")).toBeInTheDocument();
    expect(screen.getByText(fmt(total), { selector: "dd" })).toBeInTheDocument();
  });

  it("says when there is nothing to deal", async () => {
    const game = gameFor(RECORDS);
    render(<SecondOpinion deck={game.deck} ids={[]} loadRecords={game.loadRecords} />);
    expect(
      await screen.findByRole("heading", { level: 1, name: "No photos to play yet" }),
    ).toBeInTheDocument();
  });
});

function useClipboard() {
  const sent = { text: "" };
  Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async (t: string) => void (sent.text = t) },
    configurable: true,
  });
  return sent;
}

describe("today's Second opinion", () => {
  const DAY = "2026-12-04";
  const now = () => new Date(`${DAY}T12:00:00Z`);
  const today = dailySecondOrder(IDS, DAY).map((id) => byId.get(id)!);

  async function setupDay() {
    const game = gameFor(RECORDS);
    render(
      <SecondOpinion deck={game.deck} ids={IDS} loadRecords={game.loadRecords} daily now={now} />,
    );
    await waitFor(() => expect(FakeMap.instances.length).toBeGreaterThan(0));
    const map = FakeMap.instances.at(-1)!;
    act(() => map.emit("load"));
    return map;
  }

  async function onDay(i: number) {
    await waitFor(() =>
      expect(document.querySelector("main")).toHaveAttribute("data-photo", today[i]!.photo.id),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Keep Atlas's pin" })).toBeEnabled(),
    );
  }

  it("deals the day's photos and picks up after a reload at the next one", async () => {
    await setupDay();
    await onDay(0);
    expect(screen.getByText("Second opinion, today: photo 1 of 5")).toBeInTheDocument();
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute(
      "href",
      "/second-opinion",
    );
    fireEvent.keyDown(window, { key: "k" });
    await screen.findByRole("region");
    const points = atlasPoints(today[0]!);
    expect(loadSecondDay(DAY)?.results).toMatchObject([
      { id: today[0]!.photo.id, kept: true, score: points },
    ]);

    cleanup();
    await setupDay();
    await onDay(1);
    expect(screen.getByText("Second opinion, today: photo 2 of 5")).toBeInTheDocument();
    expect(screen.getByTestId("second-score")).toHaveTextContent(fmt(points));
  });

  it("ends in the day's result with a share of squares, never dealt again, the free best untouched", async () => {
    const sent = useClipboard();
    const map = await setupDay();
    for (let i = 0; i < 5; i++) {
      await onDay(i);
      const r = today[i]!;
      // On the real place for the first two; Atlas's pin kept for the rest.
      if (i < 2) {
        act(() => map.click(r.photo.lng, r.photo.lat));
        fireEvent.click(screen.getByRole("button", { name: "Guess with your pin" }));
      } else {
        fireEvent.click(screen.getByRole("button", { name: "Keep Atlas's pin" }));
      }
      const card = await screen.findByRole("region");
      fireEvent.click(within(card).getByRole("button", { name: /Next photo|See your score/ }));
    }
    const total = 10000 + today.slice(2).reduce((t, r) => t + atlasPoints(r), 0);
    expect(
      await screen.findByRole("heading", { level: 1, name: `${fmt(total)} points` }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /You moved 2 of 5 pins: 2 landed nearer than Atlas's, 0 further\. The next game is dealt/,
      ),
    ).toBeInTheDocument();
    const share = screen.getByRole("button", { name: "Share today's game" });
    expect(share).toHaveFocus();
    expect(screen.getAllByTestId("second-row")).toHaveLength(5);
    expect(localStorage.getItem(BEST_SECOND_KEY)).toBeNull();
    expect(localStorage.getItem(BEST_SECOND_SHARP_KEY)).toBeNull();

    fireEvent.click(share);
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[0]).toBe(`Whereabout · Second opinion · ${DAY}`);
    expect(lines[1]).toMatch(new RegExp(`^🤝 ${fmt(total)} of 25,000 · Atlas [\\d,]+$`));
    expect(lines.slice(2, 4)).toEqual(["Moved 2 of 5, 2 nearer", "🟩🟩🟦🟦🟦"]);
    for (const { photo } of today) expect(sent.text).not.toContain(photo.place);

    cleanup();
    await setupDay();
    expect(
      await screen.findByRole("heading", { level: 1, name: `${fmt(total)} points` }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Keep Atlas's pin" })).toBeNull();
  });
});

describe("a Second opinion challenge", () => {
  // The friend played p6, p1, p2, p3 and p4 in that order: Atlas's pin kept on the first, their
  // own on the real place for the next three and 100 km from it on the last.
  const LINKED = ["p6", "p1", "p2", "p3", "p4"].map((id) => byId.get(id)!);
  const keptKm = Math.round(haversineKm(LINKED[0]!.atlas!, LINKED[0]!.photo) * 10) / 10;
  const FRIEND = `p6.p1.p2.p3.p4_k${Math.round(keptKm * 10)}.0.0.0.1000`;
  const THEIRS = scoreDistance(keptKm) + 15000 + scoreDistance(100);

  afterEach(() => window.history.replaceState(null, "", "/"));

  const shownId = () => document.querySelector("main")!.getAttribute("data-photo");

  it("deals the friend's five, shows their pin once you've answered, and sends yours back", async () => {
    const sent = useClipboard();
    window.history.replaceState(null, "", `/second-opinion?challenge=${FRIEND}`);
    const map = await setup();
    expect(screen.getByTestId("second-challenge")).toHaveTextContent(
      `A friend's challenge: ${fmt(THEIRS)} to beat`,
    );
    expect(screen.queryByText("Best")).toBeNull();
    const before = [0, scoreDistance(keptKm)];
    for (let i = 2; i < 5; i++) before.push(before[i - 1]! + 5000);
    for (const [i, { photo }] of LINKED.entries()) {
      await waitFor(() => expect(shownId()).toBe(photo.id));
      expect(screen.getByTestId("second-friend-score")).toHaveTextContent(fmt(before[i]!));
      // Nothing of the friend's pin shows before you answer.
      expect(screen.queryByTestId("second-friend")).toBeNull();
      act(() => map.click(photo.lng, photo.lat));
      fireEvent.keyDown(window, { key: "g" });
      const card = await screen.findByRole("region");
      const friend = within(card).getByTestId("second-friend");
      if (i === 0) {
        expect(friend).toHaveTextContent(
          `Friend: kept Atlas's pin, ${fmt(Math.round(keptKm))} km away, ${fmt(scoreDistance(keptKm))} points.`,
        );
      } else if (i < 4) {
        expect(friend).toHaveTextContent(
          /^Friend: moved it 0 m away, 5,000 points, [\d,]+ km nearer than Atlas's\.$/,
        );
      } else {
        expect(friend).toHaveTextContent(
          `Friend: moved it 100 km away, ${fmt(scoreDistance(100))} points, ${fmt(Math.round(haversineKm(LINKED[4]!.atlas!, photo) - 100))} km nearer than Atlas's.`,
        );
      }
      fireEvent.click(within(card).getByRole("button", { name: /Next photo|See your score/ }));
    }
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("25,000 points");
    expect(screen.getByTestId("second-challenge-line")).toHaveTextContent(
      `You beat your friend's ${fmt(THEIRS)} by ${fmt(25000 - THEIRS)}.`,
    );
    const rows = screen.getAllByTestId("second-row");
    expect(rows[0]).toHaveTextContent("Friend: kept Atlas's pin");
    expect(rows[4]).toHaveTextContent("Friend: moved it, 100 km away");
    // A challenge's photos were picked by someone who had seen them: never a best.
    expect(localStorage.getItem(BEST_SECOND_KEY)).toBeNull();
    expect(localStorage.getItem(BEST_SECOND_SHARP_KEY)).toBeNull();
    expect(screen.queryByText(/new best/)).toBeNull();
    expect(screen.getByRole("button", { name: "Share head to head" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    expect(sent.text.split("\n")).toEqual([
      "Whereabout · Second opinion: 25,000 points, moving 5 of Atlas's 5 pins.",
      `That beats your ${fmt(THEIRS)}. Your turn to overrule it.`,
      "http://localhost:3000/second-opinion?challenge=p6.p1.p2.p3.p4_0.0.0.0.0",
    ]);
    for (const { photo, atlas } of LINKED) {
      expect(sent.text).not.toContain(photo.place);
      expect(sent.text).not.toContain(atlas!.guessedPlace!);
    }

    fireEvent.click(screen.getByRole("button", { name: "Play a fresh game" }));
    await waitFor(() => expect(screen.queryByTestId("second-challenge")).toBeNull());
    expect(window.location.search).toBe("");
  });

  it.each([
    ["p6.p1.p2.p3_1.2.3.4", "That challenge link was cut short, so here's a fresh game instead."],
    [
      "p6.p1.p2.p3.zz_1.2.3.4.k5",
      "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
    ],
  ])("sets the link %s aside for a fresh game", async (value, notice) => {
    window.history.replaceState(null, "", `/second-opinion?challenge=${value}`);
    await setup();
    expect(await screen.findByText(notice)).toBeInTheDocument();
    expect(screen.queryByTestId("second-challenge")).toBeNull();
    expect(window.location.search).toBe("");
    await waitFor(() => expect(shownId()).toBe(ORDER[0]!.photo.id));
  });

  it("offers a whole free game to a friend, kept pins marked", async () => {
    const sent = useClipboard();
    await setup();
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(shownId()).toBe(ORDER[i]!.photo.id));
      fireEvent.keyDown(window, { key: "k" });
      const card = await screen.findByRole("region");
      expect(within(card).queryByTestId("second-friend")).toBeNull();
      fireEvent.click(within(card).getByRole("button", { name: /Next photo|See your score/ }));
    }
    fireEvent.click(await screen.findByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const tenths = ORDER.map(
      ({ atlas, photo }) => `k${Math.round(haversineKm(atlas!, photo) * 10)}`,
    );
    expect(sent.text.split("\n")[1]).toBe(
      "Same five photos, Atlas pins first: keep its pin or overrule it?",
    );
    expect(sent.text).toContain(
      `?challenge=${ORDER.map((r) => r.photo.id).join(".")}_${tenths.join(".")}`,
    );
    expect(screen.queryByRole("button", { name: "Share head to head" })).toBeNull();
  });
});
