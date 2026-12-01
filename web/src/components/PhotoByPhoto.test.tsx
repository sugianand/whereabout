import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { countryName } from "@/lib/countries";
import { bundledById, bundledDeck, bundledPbpCountries } from "@/lib/game/bundled";
import {
  BEST_PBP_KEY,
  PBP_COUNTRIES,
  atlasPbp,
  dealPbp,
  pbpOptions,
  placeOnly,
  type AtlasPbp,
} from "@/lib/game/photoByPhoto";
import { loadPbpCalls, pbpCallsTotal } from "@/lib/game/pbpCalls";
import { encodePbpChallenge } from "@/lib/game/pbpChallenge";
import { dailyPbpRounds, loadPbpDay } from "@/lib/game/pbpDaily";
import { bundledGame } from "@/test/deck";

import PhotoByPhoto, { PBP_CHALLENGE_NOTICE, atlasLine } from "./PhotoByPhoto";

beforeEach(() => localStorage.clear());

// The seed `random` 0.5 gives, as the component works it out.
const SEED = Math.floor(0.5 * 2 ** 32);

async function setup() {
  const { container } = render(
    <PhotoByPhoto
      deck={bundledGame.deck}
      countries={bundledPbpCountries}
      loadRecords={bundledGame.loadRecords}
      random={() => 0.5}
    />,
  );
  const main = () => container.querySelector("main")!;
  const ready = () =>
    waitFor(() => expect(screen.getByTestId("pbp-option-4")).toBeEnabled(), { timeout: 5000 });
  await ready();
  return { main, ready, country: () => main().getAttribute("data-country")! };
}

/** What Atlas plays on the country on screen, from the same records and names. */
function atlasOn(country: string, ids: readonly string[]): AtlasPbp | null {
  const options = pbpOptions(country, bundledDeck.countryPool, SEED);
  return atlasPbp(
    ids.map((id) => bundledById.get(id)!.atlas),
    options,
    country,
  );
}

const option = (n: number) => screen.getByTestId(`pbp-option-${n}`);
const optionFor = (country: string) =>
  [1, 2, 3, 4].map(option).find((b) => b.getAttribute("data-country") === country)!;
const wrongOf = (country: string) =>
  [1, 2, 3, 4].map(option).find((b) => b.getAttribute("data-country") !== country)!;
const thumbs = () => screen.queryAllByTestId(/^pbp-thumb-/);

describe("PhotoByPhoto", () => {
  it("shows one photo worth 4 and four names, with nothing of the answer", async () => {
    const { country } = await setup();
    expect(screen.getByTestId("pbp-worth")).toHaveTextContent("1 photo out: a right name scores 4");
    expect(thumbs()).toHaveLength(1);
    expect(optionFor(country())).toBeEnabled();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.queryByTestId("pbp-atlas")).toBeNull();
  });

  it("shows another photo by button or N, one point less each, up to four", async () => {
    const { main } = await setup();
    fireEvent.click(screen.getByRole("button", { name: "Another photo (worth 3)" }));
    expect(main()).toHaveAttribute("data-shown", "2");
    expect(thumbs()).toHaveLength(2);
    // The newest is on the big screen; an older one can be looked at again.
    expect(screen.getByTestId("pbp-thumb-2")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByTestId("pbp-thumb-1"));
    expect(screen.getByTestId("pbp-thumb-1")).toHaveAttribute("aria-pressed", "true");
    // A thumbnail doesn't say where it was taken before the answer.
    expect(screen.getByTestId("pbp-thumb-1")).toHaveAccessibleName("Photo 1");

    fireEvent.keyDown(window, { key: "n" });
    fireEvent.keyDown(window, { key: "N" });
    fireEvent.keyDown(window, { key: "n" });
    expect(main()).toHaveAttribute("data-shown", "4");
    expect(screen.getByTestId("pbp-worth")).toHaveTextContent(
      "4 photos out: a right name scores 1",
    );
    expect(screen.getByRole("button", { name: "That's every photo" })).toBeDisabled();
  });

  it("scores a right name by the photos out, and shows Atlas's pooled play", async () => {
    const { main, country } = await setup();
    const truth = country();
    fireEvent.keyDown(window, { key: "n" });
    fireEvent.click(optionFor(truth));

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      `Right after 2 photos: ${countryName(truth)}, +3`,
    );
    expect(screen.getByTestId("pbp-score")).toHaveTextContent("3");
    // Every photo comes out with its place once the country is answered.
    expect(main()).toHaveAttribute("data-shown", "4");
    expect(thumbs()).toHaveLength(4);
    expect(screen.getByTestId("pbp-thumb-1")).toHaveAccessibleName(/^Photo 1: /);

    const ids = thumbs().map((t) => t.getAttribute("data-photo")!);
    for (const id of ids) {
      expect(bundledById.get(id)!.photo.country).toBe(truth);
      expect(screen.getByTestId("pbp-places")).toHaveTextContent(
        placeOnly(bundledById.get(id)!.photo.place),
      );
    }
    // Atlas's line and points are what its pooled read of the same four photos gives.
    const atlas = atlasOn(truth, ids);
    expect(screen.getByTestId("pbp-atlas")).toHaveTextContent(atlasLine(atlas));
    expect(screen.getByTestId("pbp-atlas-score")).toHaveTextContent(String(atlas?.points ?? 0));
    expect(screen.getByRole("button", { name: "Next country" })).toHaveFocus();
  });

  it("scores nothing for a wrong name and marks both", async () => {
    const { country } = await setup();
    const truth = country();
    const wrong = wrongOf(truth);
    fireEvent.click(wrong);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      `Wrong: it was ${countryName(truth)}`,
    );
    expect(screen.getByTestId("pbp-score")).toHaveTextContent("0");
    for (const n of [1, 2, 3, 4]) expect(option(n)).toBeDisabled();
  });

  it("plays five countries by keyboard to an end against Atlas, and keeps the best", async () => {
    const { country, ready } = await setup();
    const seen = new Set<string>();
    for (let i = 0; i < PBP_COUNTRIES; i++) {
      await ready();
      const truth = country();
      seen.add(truth);
      const n = [1, 2, 3, 4].find((k) => option(k).getAttribute("data-country") === truth)!;
      act(() => {
        fireEvent.keyDown(window, { key: String(n) });
      });
      fireEvent.click(
        screen.getByRole("button", {
          name: i === PBP_COUNTRIES - 1 ? "See the result" : "Next country",
        }),
      );
    }
    expect(seen.size).toBe(PBP_COUNTRIES);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("20 of 20 points");
    expect(screen.getAllByTestId("pbp-row")).toHaveLength(PBP_COUNTRIES);
    expect(screen.getByTestId("pbp-final")).toHaveTextContent(/You named 5 of 5 countries/);
    expect(screen.getByTestId("pbp-final")).toHaveTextContent("That's your new best!");
    expect(localStorage.getItem(BEST_PBP_KEY)).toBe("20");
    // Every country counted once toward how early you call it on Your map, all on the first photo.
    expect(pbpCallsTotal(loadPbpCalls()).you).toEqual({ calls: [5, 0, 0, 0], right: [5, 0, 0, 0] });

    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    await ready();
    expect(screen.getByText("Best").nextElementSibling).toHaveTextContent("20");
  });

  it("says so when no country can be dealt", async () => {
    render(
      <PhotoByPhoto
        deck={bundledGame.deck}
        countries={{}}
        loadRecords={bundledGame.loadRecords}
        random={() => 0.5}
      />,
    );
    expect(
      await screen.findByRole("heading", { name: "No countries to play yet" }),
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

describe("today's Photo by photo", () => {
  const DAY = "2026-12-02";
  const now = () => new Date(`${DAY}T12:00:00Z`);
  const rounds = dailyPbpRounds(bundledPbpCountries, DAY);

  async function setupDay() {
    const { container } = render(
      <PhotoByPhoto
        deck={bundledGame.deck}
        countries={bundledPbpCountries}
        loadRecords={bundledGame.loadRecords}
        daily
        now={now}
      />,
    );
    const main = () => container.querySelector("main")!;
    const ready = () =>
      waitFor(() => expect(screen.getByTestId("pbp-option-4")).toBeEnabled(), { timeout: 5000 });
    return { main, ready };
  }

  it("deals the day's countries in order and picks up after a reload at the next one", async () => {
    const { main, ready } = await setupDay();
    await ready();
    expect(main()).toHaveAttribute("data-country", rounds[0]!.country);
    expect(screen.getByTestId("pbp-thumb-1")).toHaveAttribute("data-photo", rounds[0]!.ids[0]);
    expect(screen.getByText("Photo by photo, today: country 1 of 5")).toBeInTheDocument();
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute(
      "href",
      "/photo-by-photo",
    );

    // Named right after two photos, kept the moment it is named.
    fireEvent.keyDown(window, { key: "n" });
    fireEvent.click(optionFor(rounds[0]!.country));
    await screen.findByRole("heading", { level: 2 });
    expect(loadPbpDay(DAY)?.results).toMatchObject([
      { country: rounds[0]!.country, picked: rounds[0]!.country, shown: 2, points: 3 },
    ]);

    cleanup();
    const again = await setupDay();
    await again.ready();
    expect(again.main()).toHaveAttribute("data-country", rounds[1]!.country);
    expect(again.main()).toHaveAttribute("data-shown", "1");
    expect(screen.getByText("Photo by photo, today: country 2 of 5")).toBeInTheDocument();
    expect(screen.getByTestId("pbp-score")).toHaveTextContent("3");
  });

  it("ends in the day's result with a share that names no country, never dealt again", async () => {
    const sent = useClipboard();
    const { ready } = await setupDay();
    for (const [i, round] of rounds.entries()) {
      await ready();
      // Right on the first photo, but wrong on the last country.
      const button = i < 4 ? optionFor(round.country) : wrongOf(round.country);
      act(() => {
        fireEvent.click(button);
      });
      fireEvent.click(
        screen.getByRole("button", { name: i === 4 ? "See the result" : "Next country" }),
      );
    }
    expect(
      await screen.findByRole("heading", { level: 1, name: "16 of 20 points" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/You named 4 of 5 countries.* The next game is dealt/),
    ).toBeInTheDocument();
    const share = screen.getByRole("button", { name: "Share today's game" });
    expect(share).toHaveFocus();
    expect(screen.getAllByTestId("pbp-row")).toHaveLength(5);
    expect(localStorage.getItem(BEST_PBP_KEY)).toBeNull();

    // Atlas played the same photos with the same names as the free game would with this seed.
    const kept = loadPbpDay(DAY)!.results;
    const atlas = kept.reduce((sum, r) => sum + (r.atlas?.points ?? 0), 0);

    fireEvent.click(share);
    await waitFor(() => expect(sent.text).not.toBe(""));
    expect(sent.text.split("\n").slice(0, 4)).toEqual([
      `Whereabout · Photo by photo · ${DAY}`,
      `📷 16 of 20 · Atlas ${atlas}`,
      "4 of 5 named from 5 photos",
      "🟩🟩🟩🟩🟥",
    ]);
    for (const { country } of rounds) expect(sent.text).not.toContain(countryName(country));

    cleanup();
    await setupDay();
    expect(
      await screen.findByRole("heading", { level: 1, name: "16 of 20 points" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("pbp-option-1")).toBeNull();
  });
});

describe("a Photo by photo challenge", () => {
  const FRIEND_SEED = 987654321;
  const ROUNDS = dealPbp(bundledPbpCountries, FRIEND_SEED);
  // The friend was right after 1, 2, 3 and 4 photos, and wrong on the last after one: 10 points.
  const VALUE = encodePbpChallenge({
    seed: FRIEND_SEED,
    rounds: ROUNDS,
    plays: [
      { shown: 1, right: true },
      { shown: 2, right: true },
      { shown: 3, right: true },
      { shown: 4, right: true },
      { shown: 1, right: false },
    ],
  });

  afterEach(() => window.history.replaceState(null, "", "/"));

  async function open(value: string) {
    window.history.replaceState(null, "", `/photo-by-photo?challenge=${value}`);
    return setup();
  }

  it("deals the friend's countries, photos and names, shows their play once you've named, and sends yours back", async () => {
    const sent = useClipboard();
    const { country, ready } = await open(VALUE);
    expect(screen.getByTestId("pbp-challenge")).toHaveTextContent(
      "A friend's challenge: 10 to beat",
    );
    expect(screen.queryByText("Best")).toBeNull();
    for (const [i, round] of ROUNDS.entries()) {
      await ready();
      expect(country()).toBe(round.country);
      expect(screen.getByTestId("pbp-thumb-1")).toHaveAttribute("data-photo", round.ids[0]);
      // The same four names the friend saw, from their seed.
      expect([1, 2, 3, 4].map((n) => option(n).getAttribute("data-country"))).toEqual(
        pbpOptions(round.country, bundledDeck.countryPool, FRIEND_SEED),
      );
      expect(screen.queryByTestId("pbp-friend")).toBeNull();
      act(() => {
        fireEvent.click(optionFor(round.country));
      });
      expect(screen.getByTestId("pbp-friend")).toHaveTextContent(
        i === 4 ? "Friend: wrong after 1 photo, 0." : `Friend: right after ${i + 1}`,
      );
      fireEvent.click(
        screen.getByRole("button", { name: i === 4 ? "See the result" : "Next country" }),
      );
    }
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("20 of 20 points");
    expect(screen.getByTestId("pbp-challenge-line")).toHaveTextContent(
      "You beat your friend's 10 by 10.",
    );
    // A challenge never counts as a best.
    expect(screen.queryByText("That's your new best!")).toBeNull();
    expect(localStorage.getItem(BEST_PBP_KEY)).toBeNull();
    expect(screen.getByRole("button", { name: "Share head to head" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[1]).toBe("That beats your 10. Your turn to name them.");
    expect(lines[2]).toBe(
      `http://localhost:3000/photo-by-photo?challenge=${VALUE.replace("1r.2r.3r.4r.1w", "1r.1r.1r.1r.1r")}`,
    );
  });

  it("sets a broken link aside for a fresh game, saying why", async () => {
    await open("nope");
    expect(screen.getByText(PBP_CHALLENGE_NOTICE.malformed)).toBeInTheDocument();
    expect(screen.queryByTestId("pbp-challenge")).toBeNull();
    expect(window.location.search).toBe("");
  });

  it("offers a challenge from a whole free game", async () => {
    const sent = useClipboard();
    const { ready } = await setup();
    const dealt = dealPbp(bundledPbpCountries, SEED);
    for (const [i, round] of dealt.entries()) {
      await ready();
      act(() => {
        fireEvent.click(optionFor(round.country));
      });
      fireEvent.click(
        screen.getByRole("button", { name: i === 4 ? "See the result" : "Next country" }),
      );
    }
    fireEvent.click(screen.getByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    expect(sent.text).toContain(
      `?challenge=${encodePbpChallenge({
        seed: SEED,
        rounds: dealt,
        plays: dealt.map(() => ({ shown: 1, right: true })),
      })}`,
    );
  });
});
