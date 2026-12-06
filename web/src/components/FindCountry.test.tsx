import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { countryName } from "@/lib/countries";
import { mulberry32 } from "@/lib/game/daily";
import type { GameRecord } from "@/lib/game/deck";
import { BEST_FIND_KEY, FIND_ROUNDS } from "@/lib/game/findCountry";
import { dailyFindRounds, loadFindDay } from "@/lib/game/findDaily";
import { loadFindRounds } from "@/lib/game/findMixUps";
import type { CatalogPhoto } from "@/lib/game/types";
import { gameFor } from "@/test/deck";

import FindCountry from "./FindCountry";

// Eight European countries with four photos each: a whole game, every country named once.
const EUROPE = ["FR", "ES", "PT", "IT", "DE", "NL", "BE", "AT"];
const COUNTRIES: Record<string, string> = Object.fromEntries(
  EUROPE.flatMap((c) => [0, 1, 2, 3].map((i) => [`${c.toLowerCase()}${i}`, c])),
);
// Atlas reads every photo's country right except Italy's, which it gives a little to France, so
// it never lists Italy and sits out the round that names it.
function record(id: string): GameRecord {
  const country = COUNTRIES[id];
  const photo: CatalogPhoto = {
    id,
    imageUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/1280px-${id}.jpg`,
    lng: 10,
    lat: 48,
    place: `Place ${id}`,
    country,
    credit: { author: "A. Photographer", license: "CC BY 4.0", sourceUrl: `https://c/${id}` },
  };
  const top = country === "IT" ? { country: "FR", p: 0.2 } : { country, p: 0.7 };
  return {
    photo,
    atlas: { lng: 10, lat: 48, confidence: top.p, topCountries: [top], clues: [] },
  };
}

const RECORDS = Object.keys(COUNTRIES).map(record);

beforeEach(() => {
  localStorage.clear();
});

const photoButton = (n: number) => screen.getByRole("button", { name: `Photo ${n}` });

async function setup() {
  const game = gameFor(RECORDS);
  const loadRecords = vi.fn(game.loadRecords);
  render(
    <FindCountry
      deck={game.deck}
      countries={COUNTRIES}
      loadRecords={loadRecords}
      random={mulberry32(5)}
    />,
  );
  await waitFor(() => expect(photoButton(1)).toBeEnabled());
  return { loadRecords };
}

/** The country to find on screen, and which photo (1 to 4) was taken there. */
function onScreen(): { target: string; answer: number } {
  const ids = [1, 2, 3, 4].map((n) => screen.getByTestId(`find-photo-${n}`).dataset.photo!);
  const text = screen.getByTestId("find-target").textContent!;
  const target = EUROPE.find((c) => text === `Which photo was taken in ${countryName(c)}?`)!;
  return { target, answer: ids.findIndex((id) => COUNTRIES[id] === target) + 1 };
}

describe("FindCountry", () => {
  it("names a country, shows four photos and no country until the tap", async () => {
    const { loadRecords } = await setup();
    for (const n of [1, 2, 3, 4]) expect(photoButton(n)).toBeInTheDocument();
    expect(screen.getByTestId("find-target")).toHaveTextContent(/^Which photo was taken in .+\?$/);
    expect(screen.getByText(`Find the country: round 1 of ${FIND_ROUNDS}`)).toBeInTheDocument();
    expect(screen.queryByText("Atlas")).toBeNull();
    // Only this round and the next are fetched.
    expect(loadRecords.mock.calls.flat(2)).toHaveLength(8);
    // Four photos from four different countries, one of them the one named.
    const ids = [1, 2, 3, 4].map((n) => screen.getByTestId(`find-photo-${n}`).dataset.photo!);
    expect(new Set(ids.map((id) => COUNTRIES[id])).size).toBe(4);
    expect(onScreen().answer).toBeGreaterThan(0);
  });

  it("marks a wrong tap, shows the right photo and every photo's country, and Atlas's tap", async () => {
    await setup();
    const { target, answer } = onScreen();
    const wrong = answer === 1 ? 2 : 1;
    fireEvent.click(photoButton(wrong));
    const card = await screen.findByRole("region");
    expect(within(card).getByRole("heading")).toHaveTextContent("Not that one");
    expect(card).toHaveTextContent(`Photo ${answer} was taken in`);
    expect(card).toHaveTextContent(`Yours, photo ${wrong}, was taken in`);
    expect(screen.getByTestId(`find-photo-${answer}`)).toHaveAttribute("data-answer", "true");
    const atlas = screen.getByTestId("find-atlas");
    if (target === "IT") expect(atlas).toHaveTextContent(/sat this out/);
    else expect(atlas).toHaveTextContent(`Atlas tapped photo ${answer}, giving`);
    expect(screen.getByText("Found").nextElementSibling).toHaveTextContent("0");
    expect(within(card).getByRole("button", { name: "Next round" })).toHaveFocus();
    // The round counts toward who you mistake for whom on Your map: the photos' countries in
    // order, your tap and Atlas's.
    const countries = [1, 2, 3, 4].map(
      (n) => COUNTRIES[screen.getByTestId(`find-photo-${n}`).dataset.photo!],
    );
    expect(loadFindRounds()).toEqual([
      { country: target, countries, pick: wrong - 1, atlas: target === "IT" ? null : answer - 1 },
    ]);
  });

  it("plays a whole game by keyboard to a perfect score and keeps it as the best", async () => {
    await setup();
    const named = new Set<string>();
    for (let i = 0; i < FIND_ROUNDS; i++) {
      await waitFor(() => expect(photoButton(1)).toBeEnabled());
      const { target, answer } = onScreen();
      named.add(target);
      fireEvent.keyDown(window, { key: String(answer) });
      const next = await screen.findByRole("button", {
        name: i === FIND_ROUNDS - 1 ? "See how you did" : "Next round",
      });
      expect(within(screen.getByRole("region")).getByRole("heading")).toHaveTextContent("Found it");
      fireEvent.click(next);
    }
    // Eight countries to name, each named once.
    expect(named.size).toBe(FIND_ROUNDS);
    expect(
      await screen.findByRole("heading", { name: `${FIND_ROUNDS} of ${FIND_ROUNDS} rounds found` }),
    ).toBeInTheDocument();
    // Atlas never listed Italy, so it sat that round out and found every other.
    expect(screen.getByTestId("find-versus")).toHaveTextContent(
      `Atlas found ${FIND_ROUNDS - 1} of the ${FIND_ROUNDS - 1} rounds it played.`,
    );
    expect(screen.getByTestId("find-best")).toHaveTextContent("That's your new best!");
    expect(localStorage.getItem(BEST_FIND_KEY)).toBe(String(FIND_ROUNDS));
    expect(screen.getAllByText(/^Round \d: right$/)).toHaveLength(FIND_ROUNDS);

    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    await waitFor(() => expect(photoButton(1)).toBeEnabled());
    expect(screen.getByText("Best").nextElementSibling).toHaveTextContent(String(FIND_ROUNDS));
  });

  it("says so when there is nothing to deal", async () => {
    const game = gameFor(RECORDS);
    render(
      <FindCountry
        deck={game.deck}
        countries={{ fr0: "FR", es0: "ES", pt0: "PT" }}
        loadRecords={game.loadRecords}
        random={() => 0}
      />,
    );
    expect(
      await screen.findByRole("heading", { name: "No photos to play yet" }),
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

describe("today's Find the country", () => {
  const DAY = "2026-12-06";
  const now = () => new Date(`${DAY}T12:00:00Z`);
  const today = dailyFindRounds(COUNTRIES, DAY);
  const shown = () => [1, 2, 3, 4].map((n) => screen.getByTestId(`find-photo-${n}`).dataset.photo);
  const answerOf = (i: number) =>
    today[i].ids.findIndex((id) => COUNTRIES[id] === today[i].country) + 1;

  function setupDay() {
    const game = gameFor(RECORDS);
    render(
      <FindCountry
        deck={game.deck}
        countries={COUNTRIES}
        loadRecords={game.loadRecords}
        daily
        now={now}
      />,
    );
  }

  async function onRound(i: number) {
    await waitFor(() => expect(shown()).toEqual([...today[i].ids]));
    await waitFor(() => expect(photoButton(1)).toBeEnabled());
  }

  it("deals the day's rounds and picks up after a reload at the next one", async () => {
    setupDay();
    await onRound(0);
    expect(screen.getByText(`Find the country today: round 1 of ${FIND_ROUNDS}`));
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute(
      "href",
      "/find-country",
    );
    fireEvent.keyDown(window, { key: String(answerOf(0)) });
    await screen.findByRole("region");
    expect(loadFindDay(DAY)?.taps).toMatchObject([
      { country: today[0].country, ids: today[0].ids, pick: answerOf(0) - 1 },
    ]);

    cleanup();
    setupDay();
    await onRound(1);
    expect(screen.getByText(`Find the country today: round 2 of ${FIND_ROUNDS}`));
    expect(screen.getByText("Found").nextElementSibling).toHaveTextContent("1");
    // The reload resumed the round already tapped without counting it again on Your map.
    expect(loadFindRounds()).toMatchObject([{ country: today[0].country, pick: answerOf(0) - 1 }]);
  });

  it("ends in the day's result with a share of squares, never dealt again, the free best untouched", async () => {
    const sent = useClipboard();
    setupDay();
    for (let i = 0; i < FIND_ROUNDS; i++) {
      await onRound(i);
      // The first round tapped wrong, the rest right.
      const answer = answerOf(i);
      fireEvent.click(photoButton(i === 0 ? (answer === 1 ? 2 : 1) : answer));
      const card = await screen.findByRole("region");
      fireEvent.click(within(card).getByRole("button", { name: /Next round|See how you did/ }));
    }
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: `${FIND_ROUNDS - 1} of ${FIND_ROUNDS} rounds found`,
      }),
    ).toBeInTheDocument();
    // Atlas never listed Italy, so it sat that round out and found every other.
    expect(
      screen.getByText(
        `Atlas found ${FIND_ROUNDS - 1} of the ${FIND_ROUNDS - 1} rounds it played.`,
        { exact: false },
      ),
    ).toBeInTheDocument();
    const share = screen.getByRole("button", { name: "Share today's game" });
    expect(share).toHaveFocus();
    expect(screen.getAllByText(/^Round \d: (right|wrong)$/)).toHaveLength(FIND_ROUNDS);
    expect(localStorage.getItem(BEST_FIND_KEY)).toBeNull();

    fireEvent.click(share);
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    const atlasRow = today.map((r) => (r.country === "IT" ? "⬜" : "🟩")).join("");
    expect(lines.slice(0, 5)).toEqual([
      `Whereabout · Find the country · ${DAY}`,
      `🔎 ${FIND_ROUNDS - 1} of ${FIND_ROUNDS}`,
      "🟥" + "🟩".repeat(FIND_ROUNDS - 1),
      atlasRow,
      `Atlas: ${FIND_ROUNDS - 1} of ${FIND_ROUNDS - 1} (sat out 1)`,
    ]);
    expect(sent.text).not.toMatch(/Place /);

    cleanup();
    setupDay();
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: `${FIND_ROUNDS - 1} of ${FIND_ROUNDS} rounds found`,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Photo 1" })).toBeNull();
  });
});

describe("a Find the country challenge", () => {
  // The friend's eight rounds: round i names the country at place i % 4 of four photos from four
  // countries, every photo used once, and the friend tapped photo 1 every time, so they found the
  // country in rounds 1 and 5 only.
  const LINKED = Array.from({ length: FIND_ROUNDS }, (_, i) => {
    const ids = [0, 1, 2, 3].map((j) => `${EUROPE[(i + j) % 8]!.toLowerCase()}${j}`);
    return { country: COUNTRIES[ids[i % 4]!]!, ids };
  });
  const TOKENS = LINKED.map((r) => [r.country, ...r.ids].join(".")).join(".");
  const FRIEND = `${TOKENS}_${"1".repeat(FIND_ROUNDS)}`;

  afterEach(() => window.history.replaceState(null, "", "/"));

  const shown = () => [1, 2, 3, 4].map((n) => screen.getByTestId(`find-photo-${n}`).dataset.photo);

  it("deals the friend's rounds, shows their tap once you've made yours, and sends yours back", async () => {
    const sent = useClipboard();
    window.history.replaceState(null, "", `/find-country?challenge=${FRIEND}`);
    await setup();
    expect(screen.getByTestId("find-challenge")).toHaveTextContent(
      `A friend's challenge: 2 of ${FIND_ROUNDS} to beat`,
    );
    expect(screen.queryByText("Best")).toBeNull();
    let theirs = 0;
    for (let i = 0; i < FIND_ROUNDS; i++) {
      await waitFor(() => expect(shown()).toEqual(LINKED[i]!.ids));
      await waitFor(() => expect(photoButton(1)).toBeEnabled());
      expect(screen.getByTestId("find-target").dataset.country).toBe(LINKED[i]!.country);
      expect(screen.getByTestId("find-friend-score")).toHaveTextContent(String(theirs));
      // Nothing of the friend's tap shows before you make yours.
      expect(screen.queryByTestId("find-friend")).toBeNull();
      fireEvent.click(photoButton((i % 4) + 1));
      const card = await screen.findByRole("region");
      const right = i % 4 === 0;
      expect(within(card).getByTestId("find-friend")).toHaveTextContent(
        `Friend: tapped photo 1: ${right ? "right" : "wrong"}.`,
      );
      if (right) theirs += 1;
      fireEvent.click(within(card).getByRole("button", { name: /Next round|See how you did/ }));
    }
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: `${FIND_ROUNDS} of ${FIND_ROUNDS} rounds found`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("find-challenge-line")).toHaveTextContent(
      "You beat your friend's 2 by 6.",
    );
    const friendRow = screen.getByRole("list", { name: "Your friend's taps, round by round" });
    expect(within(friendRow).getAllByText(/: right$/)).toHaveLength(2);
    // A challenge's rounds were picked by someone who had seen them: never a best.
    expect(localStorage.getItem(BEST_FIND_KEY)).toBeNull();
    expect(screen.queryByTestId("find-best")).toBeNull();
    expect(screen.getByRole("button", { name: "Share head to head" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[0]).toMatch(/^Whereabout · Find the country: 8 of 8 found\./);
    expect(lines.slice(1)).toEqual([
      "That beats your 2. Your turn to find them.",
      `http://localhost:3000/find-country?challenge=${TOKENS}_12341234`,
    ]);
    expect(sent.text).not.toMatch(/Place /);

    fireEvent.click(screen.getByRole("button", { name: "Play a fresh game" }));
    await waitFor(() => expect(screen.queryByTestId("find-challenge")).toBeNull());
    expect(window.location.search).toBe("");
  });

  it.each([
    [`${TOKENS}_111`, "That challenge link was cut short, so here's a fresh game instead."],
    [
      `${TOKENS.replace("fr0", "zz0")}_${"1".repeat(FIND_ROUNDS)}`,
      "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
    ],
  ])("sets the link %s aside for a fresh game", async (value, notice) => {
    window.history.replaceState(null, "", `/find-country?challenge=${value}`);
    await setup();
    expect(await screen.findByText(notice)).toBeInTheDocument();
    expect(screen.queryByTestId("find-challenge")).toBeNull();
    expect(window.location.search).toBe("");
    expect(screen.getByText("Best")).toBeInTheDocument();
  });

  it("offers a whole free game to a friend with every tap", async () => {
    const sent = useClipboard();
    await setup();
    const dealt: string[] = [];
    for (let i = 0; i < FIND_ROUNDS; i++) {
      await waitFor(() => expect(photoButton(1)).toBeEnabled());
      const country = screen.getByTestId("find-target").dataset.country!;
      dealt.push(country, ...(shown() as string[]));
      fireEvent.keyDown(window, { key: "2" });
      const card = await screen.findByRole("region");
      expect(within(card).queryByTestId("find-friend")).toBeNull();
      fireEvent.click(within(card).getByRole("button", { name: /Next round|See how you did/ }));
    }
    expect(screen.queryByRole("button", { name: "Share head to head" })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[1]).toBe("Same eight countries, four photos each: which one was taken there?");
    expect(lines[2]).toBe(
      `http://localhost:3000/?challenge=${dealt.join(".")}_${"2".repeat(FIND_ROUNDS)}`,
    );
    expect(await screen.findByText(/^Challenge link copied\./)).toBeInTheDocument();
  });
});
