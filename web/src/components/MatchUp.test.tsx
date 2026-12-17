import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { dayWords } from "@/lib/dayWords";
import type { GameRecord } from "@/lib/game/deck";
import { encodeMatchChallenge } from "@/lib/game/matchChallenge";
import { MATCH_DAILY_KEY, dailyMatchBoards, loadMatchDay } from "@/lib/game/matchDaily";
import {
  BEST_MATCH_KEY,
  atlasPairs,
  loadBestMatch,
  matchCountries,
  rightPairs,
} from "@/lib/game/matchUp";
import { loadMatchBoards } from "@/lib/game/matchMixUps";
import { gameFor } from "@/test/deck";

import MatchUp from "./MatchUp";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// Ten European photos, two a place name apart alphabetically by design: board after board, the
// places list A to E by name. Atlas's pins sit on each photo's own place, except that it swaps
// Sweden's and Poland's.
const PLACES: [string, string, number, number][] = [
  ["se", "SE", 59.6, 17.7],
  ["it", "IT", 43.1, 12.6],
  ["fr", "FR", 45.9, 6.9],
  ["de", "DE", 50.9, 6.9],
  ["pl", "PL", 52.2, 21.0],
  ["es", "ES", 40.4, -3.7],
  ["pt", "PT", 38.7, -9.1],
  ["no", "NO", 60.4, 5.3],
  ["fi", "FI", 60.2, 24.9],
  ["at", "AT", 47.8, 13.0],
];
const NAMES: Record<string, string> = {
  se: "Sigtuna, Sweden",
  it: "Assisi, Italy",
  fr: "Chamonix, France",
  de: "Cologne, Germany",
  pl: "Warsaw, Poland",
  es: "Madrid, Spain",
  pt: "Lisbon, Portugal",
  no: "Bergen, Norway",
  fi: "Helsinki, Finland",
  at: "Salzburg, Austria",
};

function record([id, country, lat, lng]: (typeof PLACES)[number]): GameRecord {
  const atlas = id === "se" ? PLACES[4] : id === "pl" ? PLACES[0] : null;
  return {
    photo: {
      id,
      imageUrl: `https://upload.wikimedia.org/${id}.jpg`,
      lat,
      lng,
      place: NAMES[id],
      country,
      credit: { author: "A", license: "CC BY 4.0", sourceUrl: "https://c" },
    },
    atlas: {
      lat: atlas ? atlas[2] : lat,
      lng: atlas ? atlas[3] : lng,
      confidence: 0.5,
      topCountries: [],
      clues: [],
    },
  };
}

const records = PLACES.map(record);
const pool = matchCountries(records);

/** Randomness that keeps every shuffle in its first order. */
const still = () => 0.999;

function renderGame() {
  return render(<MatchUp {...gameFor(records)} pool={pool} random={still} />);
}

/** The photos on the board, in the order shown. */
function boardIds(): string[] {
  return [1, 2, 3, 4, 5].map((n) => screen.getByTestId(`match-photo-${n}`).dataset.photo!);
}

/** The place button for a photo's own place. */
function placeOf(id: string): HTMLElement {
  return screen.getAllByTestId("match-place").find((b) => b.dataset.place === id)!;
}

async function boardReady() {
  await waitFor(() => expect(screen.getAllByTestId("match-place")).toHaveLength(5));
  await waitFor(() => expect(boardIds().every(Boolean)).toBe(true));
}

describe("Match up", () => {
  it("says which photo didn't load, and still lets you pair it", async () => {
    renderGame();
    await boardReady();
    const [first, second] = boardIds();
    fireEvent.error(screen.getByAltText("Photo 2"));
    expect(screen.getByRole("alert")).toHaveTextContent("Photo 2 didn't load");

    // Trying again is not a tap on the photo: photo 1 stays the one being paired.
    fireEvent.click(screen.getByRole("button", { name: "Try again: photo 2" }));
    expect(screen.getByRole("button", { name: "Photo 1" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.error(screen.getByAltText("Photo 2"));
    fireEvent.click(screen.getByRole("button", { name: "Photo 2" }));
    fireEvent.click(placeOf(second));
    expect(placeOf(second)).toHaveAccessibleName(/Photo 2$/);
    expect(placeOf(first)).not.toHaveAccessibleName(/Photo/);
  });

  it("pairs photos with places by tap, scores the board beside Atlas and plays every board", async () => {
    renderGame();
    await boardReady();
    expect(screen.getByText(/board 1 of 2: five places in Europe/)).toBeInTheDocument();
    const ids = boardIds();
    // The places read A to E by name.
    const names = screen.getAllByTestId("match-place").map((b) => b.textContent);
    expect(names.map((n) => n!.slice(1))).toEqual([...names.map((n) => n!.slice(1))].sort());

    const lock = screen.getByRole("button", { name: "Lock in" });
    // Photo 1 is selected from the start; each pair selects the next photo.
    expect(screen.getByRole("button", { name: "Photo 1" })).toHaveAttribute("aria-pressed", "true");
    for (const id of ids.slice(0, 4)) {
      expect(lock).toBeDisabled();
      fireEvent.click(placeOf(id));
    }
    // The last photo gets the wrong place: it is taken from photo 4, which then has none.
    fireEvent.click(placeOf(ids[3]));
    expect(lock).toBeDisabled();
    expect(screen.getByRole("button", { name: "Photo 5" })).toHaveAccessibleDescription(
      new RegExp(`^Paired with [A-E], ${NAMES[ids[3]]}$`),
    );
    fireEvent.click(screen.getByRole("button", { name: "Photo 4" }));
    fireEvent.click(placeOf(ids[4]));
    expect(placeOf(ids[3])).toHaveAccessibleName(/Photo 5$/);
    fireEvent.click(lock);

    const swapped = ids.filter((id) => id === "se" || id === "pl").length;
    // Photos 4 and 5 swapped: three right. Atlas swaps Sweden and Poland when both are dealt.
    const atlasRight = 5 - swapped;
    const verdict = await screen.findByRole("heading", { name: /of 5 right|Every pair right/ });
    expect(verdict).toHaveTextContent(
      `3 of 5 right, ${3 > atlasRight ? "ahead of" : 3 < atlasRight ? "behind" : "level with"} Atlas`,
    );
    const answers = screen.getAllByTestId("match-answer").map((a) => a.textContent);
    expect(answers.filter((a) => a!.startsWith("Right"))).toHaveLength(3);
    expect(answers.filter((a) => a!.includes("Atlas got it"))).toHaveLength(atlasRight);
    expect(screen.getByText("3", { selector: "dd" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next board" }));
    await boardReady();
    expect(screen.getByText(/board 2 of 2/)).toBeInTheDocument();
    const second = boardIds();
    expect(second.some((id) => ids.includes(id))).toBe(false);
    for (const id of second) fireEvent.click(placeOf(id));
    fireEvent.click(screen.getByRole("button", { name: "Lock in" }));
    expect(await screen.findByRole("heading", { name: /^Every pair right/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See your score" }));

    expect(await screen.findByRole("heading", { name: "8 of 10 pairs" })).toBeInTheDocument();
    expect(screen.getByTestId("match-final")).toHaveTextContent("Atlas paired 8 of 10");
    expect(screen.getByText("That's your new best!")).toBeInTheDocument();
    expect(loadBestMatch()).toBe(8);
    // Both boards count toward Your map's mix-ups: their countries, your pairs and Atlas's.
    const kept = loadMatchBoards();
    expect(kept.map((b) => b.countries)).toEqual(
      [ids, second].map((b) => b.map((id) => id.toUpperCase())),
    );
    expect(kept[0].you).toEqual([0, 1, 2, 4, 3]);
    expect(kept[1].you).toEqual([0, 1, 2, 3, 4]);
    expect(kept.flatMap((b) => b.atlas.filter((j, i) => i === j)).length).toBe(8);
  });

  it("plays a board from the keyboard", async () => {
    renderGame();
    await boardReady();
    const ids = boardIds();
    const letters = screen.getAllByTestId("match-place").map((b) => b.dataset.place!);
    // Photo 3 first, then the others from 1, each to its own place by letter.
    for (const n of [3, 1, 2, 4, 5]) {
      fireEvent.keyDown(window, { key: String(n) });
      fireEvent.keyDown(window, { key: "abcde"[letters.indexOf(ids[n - 1])] });
    }
    fireEvent.keyDown(window, { key: "g" });
    expect(await screen.findByRole("heading", { name: /^Every pair right/ })).toBeInTheDocument();
    const next = screen.getByRole("button", { name: "Next board" });
    expect(next).toHaveFocus();
  });

  it("doesn't lock in from the keyboard until every photo has a place", async () => {
    renderGame();
    await boardReady();
    fireEvent.keyDown(window, { key: "a" });
    fireEvent.keyDown(window, { key: "g" });
    expect(
      screen.queryByRole("heading", { name: /of 5 right|Every pair right/ }),
    ).not.toBeInTheDocument();
    expect(within(screen.getByTestId("match-photo-1")).getByText("A")).toBeInTheDocument();
  });

  it("keeps a lower game from replacing the best", async () => {
    localStorage.setItem(BEST_MATCH_KEY, "10");
    renderGame();
    await boardReady();
    expect(screen.getByText("10", { selector: "dd" })).toBeInTheDocument();
    for (let b = 0; b < 2; b++) {
      // Every photo on place A, then B and so on round: one right at most.
      const ids = boardIds();
      const shifted = [...ids.slice(1), ids[0]];
      for (const id of shifted) fireEvent.click(placeOf(id));
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Lock in" })));
      fireEvent.click(screen.getByRole("button", { name: /Next board|See your score/ }));
      if (b === 0) await boardReady();
    }
    expect(await screen.findByRole("heading", { name: "0 of 10 pairs" })).toBeInTheDocument();
    expect(screen.getByText("Your best is 10 of 15.")).toBeInTheDocument();
    expect(loadBestMatch()).toBe(10);
  });

  it("says when there are no photos to play", async () => {
    render(<MatchUp {...gameFor(records)} pool={{}} random={still} />);
    expect(
      await screen.findByRole("heading", { name: "No photos to play yet" }),
    ).toBeInTheDocument();
  });
});

describe("today's Match up", () => {
  const DAY = "2026-11-30";
  const now = () => new Date(`${DAY}T12:00:00Z`);
  const TODAY = dailyMatchBoards(pool, DAY);
  const byId = new Map(records.map((r) => [r.photo.id, r]));
  /** Atlas's right pairs over today's boards, from its pins. */
  const atlasRight = TODAY.reduce(
    (sum, b) => sum + rightPairs(atlasPairs(b.ids.map((id) => byId.get(id)!))),
    0,
  );
  const versus = (you: number) =>
    you > atlasRight
      ? "You out-matched it."
      : you < atlasRight
        ? "Atlas out-matched you."
        : "Level with Atlas.";

  function renderDaily() {
    return render(<MatchUp {...gameFor(records)} pool={pool} daily now={now} />);
  }

  /** Lock today's board `b` in, every pair right or with photos 1 and 2 swapped. */
  async function playBoard(b: number, right: boolean) {
    await boardReady();
    const ids = TODAY[b].ids;
    expect(boardIds()).toEqual(ids);
    const order = right ? ids : [ids[1], ids[0], ...ids.slice(2)];
    for (const id of order) fireEvent.click(placeOf(id));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Lock in" })));
  }

  it("deals the day's boards, keeps each as it locks, and picks up after a reload", async () => {
    localStorage.setItem(BEST_MATCH_KEY, "4");
    expect(TODAY).toHaveLength(2);
    const { unmount } = renderDaily();
    await boardReady();
    expect(screen.getByText(/^Match up today, board 1 of 2/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute("href", "/match-up");
    // Today's game has no best of its own.
    expect(screen.queryByText("Best")).toBeNull();
    await playBoard(0, false);
    expect(loadMatchDay(DAY)?.boards.map((b) => b.ids)).toEqual([TODAY[0].ids]);

    // Reloaded on the answer: the locked board stays locked and the game goes on from board 2.
    unmount();
    renderDaily();
    await boardReady();
    expect(screen.getByText(/^Match up today, board 2 of 2/)).toBeInTheDocument();
    expect(screen.getByText("3", { selector: "dd" })).toBeInTheDocument();
    await playBoard(1, true);
    fireEvent.click(screen.getByRole("button", { name: "See your score" }));

    expect(await screen.findByRole("heading", { name: "8 of 10 pairs" })).toBeInTheDocument();
    expect(screen.getByText(`Match up · today's game · ${dayWords(DAY)}`)).toBeInTheDocument();
    expect(
      screen.getByText(`Atlas paired ${atlasRight} of 10 from its own pins. ${versus(8)}`, {
        exact: false,
      }),
    ).toBeInTheDocument();
    const rows = screen.getAllByTestId("match-day-board");
    expect(rows).toHaveLength(2);
    // Board 1 was played before the reload, so its places are fetched once the day is over and
    // can arrive after the result shows: wait for them rather than read the first frame.
    await waitFor(() =>
      expect(rows[0]).toHaveTextContent(
        `${NAMES[TODAY[0].ids[0]]}: you said ${NAMES[TODAY[0].ids[1]]}`,
      ),
    );
    expect(rows[1]).toHaveTextContent(`${NAMES[TODAY[1].ids[0]]}: right`);
    expect(screen.getByRole("button", { name: "Share today's game" })).toHaveFocus();
    expect(screen.getByRole("link", { name: "Play a free game" })).toHaveAttribute(
      "href",
      "/match-up",
    );
    // The free game's best is untouched.
    expect(loadBestMatch()).toBe(4);
    // Each board counts toward the mix-ups once, as it locked, the reload adding none.
    expect(loadMatchBoards().map((b) => b.countries[0])).toEqual(
      TODAY.map((b) => b.ids[0].toUpperCase()),
    );
  });

  it("shows a finished day instead of dealing it again, with Atlas's pairs from its pins", async () => {
    // A kept day that claims Atlas got every pair wrong, rotating each board by one.
    const forged = TODAY.map(({ ids }) => {
      const same = Object.fromEntries(ids.map((id) => [id, id]));
      const off = Object.fromEntries(ids.map((id, i) => [id, ids[(i + 1) % ids.length]]));
      return { ids, pairs: same, atlas: off };
    });
    localStorage.setItem(MATCH_DAILY_KEY, JSON.stringify({ [DAY]: { boards: forged } }));
    renderDaily();
    expect(await screen.findByRole("heading", { name: "10 of 10 pairs" })).toBeInTheDocument();
    // Read back as 0, but worked out again from Atlas's pins once the photos arrive.
    expect(atlasRight).toBeGreaterThan(0);
    await waitFor(() =>
      expect(
        screen.getByText(`Atlas paired ${atlasRight} of 10 from its own pins.`, { exact: false }),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByRole("button", { name: "Lock in" })).toBeNull();
  });

  it("links to today's game from a free one", async () => {
    renderGame();
    await boardReady();
    expect(screen.getByRole("link", { name: "Today's game" })).toHaveAttribute(
      "href",
      "/match-up/daily",
    );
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

describe("a Match up challenge", () => {
  // Five Asian photos besides the ten European ones, so a game has its three boards. Atlas's
  // pins sit on their own places.
  const ASIA: (typeof PLACES)[number][] = [
    ["jp", "JP", 35.7, 139.7],
    ["kr", "KR", 37.6, 127.0],
    ["in", "IN", 28.6, 77.2],
    ["th", "TH", 13.8, 100.5],
    ["vn", "VN", 21.0, 105.8],
  ];
  Object.assign(NAMES, {
    jp: "Tokyo, Japan",
    kr: "Seoul, South Korea",
    in: "Delhi, India",
    th: "Bangkok, Thailand",
    vn: "Hanoi, Vietnam",
  });
  const all = [...records, ...ASIA.map(record)];
  const allPool = matchCountries(all);
  const byId = new Map(all.map((r) => [r.photo.id, r]));
  const BOARDS_OF = [
    ["se", "it", "fr", "de", "pl"],
    ["jp", "kr", "in", "th", "vn"],
    ["es", "pt", "no", "fi", "at"],
  ];
  // The friend: every pair right on board 1, photos 1 and 2 swapped on boards 2 and 3: 11.
  const FRIEND = encodeMatchChallenge({
    boards: BOARDS_OF.map((ids, b) => ({
      ids,
      pairs: Object.fromEntries(ids.map((id, i) => [id, b > 0 && i < 2 ? ids[1 - i] : id])),
    })),
  });

  function renderAll() {
    return render(<MatchUp {...gameFor(all)} pool={allPool} random={still} />);
  }

  afterEach(() => window.history.replaceState(null, "", "/"));

  it("deals the friend's boards, shows their pairs once yours are in, and sends yours back", async () => {
    const sent = useClipboard();
    window.history.replaceState(null, "", `/match-up?challenge=${FRIEND}`);
    renderAll();
    await boardReady();
    expect(screen.getByTestId("match-challenge")).toHaveTextContent("11");
    expect(screen.queryByText("Best")).toBeNull();
    for (let b = 0; b < 3; b++) {
      await boardReady();
      const ids = BOARDS_OF[b];
      expect(boardIds()).toEqual(ids);
      if (b === 1) expect(screen.getByText(/five places in Asia/)).toBeInTheDocument();
      expect(screen.getByTestId("match-friend-score")).toHaveTextContent(String([0, 5, 8][b]));
      // The friend's pairs stay hidden until yours are locked in.
      expect(screen.queryByTestId("match-friend-pair")).toBeNull();
      // You: every pair right on every board.
      for (const id of ids) fireEvent.click(placeOf(id));
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Lock in" })));
      const friend = screen.getAllByTestId("match-friend-pair").map((p) => p.textContent);
      if (b === 0) {
        expect(friend).toEqual(Array(5).fill(". Your friend got it"));
      } else {
        const letters = screen.getAllByTestId("match-place").map((p) => p.dataset.place);
        const letter = (id: string) => "ABCDE"[letters.indexOf(id)];
        expect(friend.slice(0, 2)).toEqual([
          `. Your friend said ${letter(ids[1])}`,
          `. Your friend said ${letter(ids[0])}`,
        ]);
        expect(friend.slice(2)).toEqual(Array(3).fill(". Your friend got it"));
      }
      expect(screen.getByTestId("match-friend-board")).toHaveTextContent(
        `Your friend paired ${b === 0 ? 5 : 3} of 5 on this board.`,
      );
      fireEvent.click(
        screen.getByRole("button", { name: b === 2 ? "See your score" : "Next board" }),
      );
    }
    expect(await screen.findByRole("heading", { name: "15 of 15 pairs" })).toBeInTheDocument();
    expect(screen.getByTestId("match-challenge-line")).toHaveTextContent(
      "You beat your friend's 11 pairs by 4.",
    );
    expect(screen.getAllByTestId("match-board-score")[1]).toHaveTextContent(
      "Board 2 (Asia): you 5, friend 3, Atlas",
    );
    // A challenge's boards were dealt by a friend's link: never a best.
    expect(localStorage.getItem(BEST_MATCH_KEY)).toBeNull();
    expect(screen.queryByText(/new best/)).toBeNull();
    expect(screen.getByRole("button", { name: "Share head to head" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[0]).toMatch(/^Whereabout · Match up: 15 of 15 pairs\. Atlas paired \d+ of 15\.$/);
    expect(lines[1]).toBe("That beats your 11 pairs. Your turn to match them.");
    expect(lines[2]).toBe(
      `http://localhost:3000/match-up?challenge=${BOARDS_OF.map((ids) => `${ids.join(".")}.01234`).join("_")}`,
    );
    for (const r of all) expect(sent.text).not.toContain(r.photo.place);

    fireEvent.click(screen.getByRole("button", { name: "Play a fresh game" }));
    await waitFor(() => expect(screen.queryByTestId("match-challenge")).toBeNull());
    expect(window.location.search).toBe("");
  }, 30_000);

  it.each([
    [
      BOARDS_OF.slice(0, 2)
        .map((ids) => `${ids.join(".")}.01234`)
        .join("_"),
      "That challenge link was cut short, so here's a fresh game instead.",
    ],
    [
      `se.it.fr.de.zz.01234_${BOARDS_OF.slice(1)
        .map((ids) => `${ids.join(".")}.01234`)
        .join("_")}`,
      "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
    ],
  ])("sets the link %s aside for a fresh game", async (value, notice) => {
    window.history.replaceState(null, "", `/match-up?challenge=${value}`);
    renderAll();
    expect(await screen.findByText(notice)).toBeInTheDocument();
    expect(screen.queryByTestId("match-challenge")).toBeNull();
    expect(window.location.search).toBe("");
    await boardReady();
    expect(screen.getByText("Best")).toBeInTheDocument();
  });

  it("offers a whole free game to a friend, with no head to head", async () => {
    const sent = useClipboard();
    renderAll();
    const dealt: string[][] = [];
    for (let b = 0; b < 3; b++) {
      await boardReady();
      const ids = boardIds();
      dealt.push(ids);
      // Photos 1 and 2 swapped on each board.
      for (const id of [ids[1], ids[0], ...ids.slice(2)]) fireEvent.click(placeOf(id));
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Lock in" })));
      expect(screen.queryByTestId("match-friend-pair")).toBeNull();
      expect(screen.queryByTestId("match-friend-board")).toBeNull();
      fireEvent.click(
        screen.getByRole("button", { name: b === 2 ? "See your score" : "Next board" }),
      );
    }
    expect(await screen.findByRole("heading", { name: "9 of 15 pairs" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    expect(sent.text).toContain(
      `?challenge=${dealt.map((ids) => `${ids.join(".")}.10234`).join("_")}`,
    );
    expect(sent.text).toContain(
      "Same three boards, same five places on each: can you pair more of them?",
    );
    expect(screen.queryByRole("button", { name: "Share head to head" })).toBeNull();
    for (const id of dealt.flat()) expect(byId.has(id)).toBe(true);
  }, 30_000);
});
