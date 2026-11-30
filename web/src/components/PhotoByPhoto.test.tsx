import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { countryName } from "@/lib/countries";
import { bundledById, bundledDeck, bundledPbpCountries } from "@/lib/game/bundled";
import {
  BEST_PBP_KEY,
  PBP_COUNTRIES,
  atlasPbp,
  pbpOptions,
  placeOnly,
  type AtlasPbp,
} from "@/lib/game/photoByPhoto";
import { bundledGame } from "@/test/deck";

import PhotoByPhoto, { atlasLine } from "./PhotoByPhoto";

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
