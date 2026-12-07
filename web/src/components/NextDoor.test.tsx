import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { bundledById, bundledNextDoorSets } from "@/lib/game/bundled";
import { mulberry32 } from "@/lib/game/daily";
import { BEST_NEXT_DOOR_KEY, NEXT_DOOR_ROUNDS, atlasNextDoor } from "@/lib/game/nextDoor";
import {
  NEXT_DOOR_DAILY_KEY,
  dailyNextDoorRounds,
  loadNextDoorDay,
} from "@/lib/game/nextDoorDaily";
import { formatDistance, haversineKm } from "@/lib/geo";
import { UNITS_KEY } from "@/lib/units";
import { bundledGame } from "@/test/deck";

import NextDoor from "./NextDoor";

beforeEach(() => {
  localStorage.clear();
});

const photoButton = (n: number) => screen.getByRole("button", { name: `Photo ${n}` });

async function setup() {
  const loadRecords = vi.fn(bundledGame.loadRecords);
  render(
    <NextDoor
      deck={bundledGame.deck}
      sets={bundledNextDoorSets}
      loadRecords={loadRecords}
      random={mulberry32(5)}
    />,
  );
  await waitFor(() => expect(photoButton(1)).toBeEnabled());
  return { loadRecords };
}

/** The round on screen from the real catalog: how far each photo is, and which is nearest. */
function onScreen() {
  const anchor = bundledById.get(screen.getByTestId("next-door-anchor").dataset.photo!)!;
  const choices = [1, 2, 3].map((n) =>
    bundledById.get(screen.getByTestId(`next-door-photo-${n}`).dataset.photo!)!,
  );
  const km = choices.map((r) => haversineKm(anchor.photo, r.photo));
  const answer = km.indexOf(Math.min(...km)) + 1;
  const atlas = atlasNextDoor(
    anchor.atlas,
    choices.map((r) => r.atlas),
  );
  return { km, answer, atlas: atlas && atlas.index + 1 };
}

describe("NextDoor", () => {
  it("shows the photo and three more, and no distance until the tap", async () => {
    const { loadRecords } = await setup();
    for (const n of [1, 2, 3]) expect(photoButton(n)).toBeInTheDocument();
    expect(screen.getByTestId("next-door-anchor")).toHaveTextContent("This one");
    expect(screen.queryByRole("button", { name: /This/ })).toBeNull();
    expect(screen.getByText(`Next door: round 1 of ${NEXT_DOOR_ROUNDS}`)).toBeInTheDocument();
    expect(screen.queryAllByTestId("next-door-away")).toHaveLength(0);
    expect(screen.queryByText("Atlas")).toBeNull();
    // Only this round and the next are fetched, four photos each.
    expect(loadRecords.mock.calls.flat(2)).toHaveLength(8);
  });

  it("marks a wrong tap, rings the nearest, gives every distance and Atlas's tap", async () => {
    await setup();
    const { km, answer, atlas } = onScreen();
    const wrong = answer === 1 ? 2 : 1;
    fireEvent.click(photoButton(wrong));
    const card = await screen.findByRole("region");
    expect(within(card).getByRole("heading")).toHaveTextContent("Further off");
    expect(card).toHaveTextContent(
      `Photo ${answer} was taken ${formatDistance(km[answer - 1])} away. ` +
        `Yours, photo ${wrong}, was ${formatDistance(km[wrong - 1])} away.`,
    );
    expect(screen.getByTestId(`next-door-photo-${answer}`)).toHaveAttribute("data-answer", "true");
    expect(screen.getAllByTestId("next-door-away")).toHaveLength(3);
    expect(screen.getByTestId("next-door-atlas")).toHaveTextContent(
      `Atlas tapped photo ${atlas}, pinned`,
    );
    expect(screen.getByText("Right").nextElementSibling).toHaveTextContent("0");
    expect(within(card).getByRole("button", { name: "Next round" })).toHaveFocus();
  });

  it("gives distances in miles when the player picked them", async () => {
    localStorage.setItem(UNITS_KEY, "mi");
    await setup();
    const { km, answer } = onScreen();
    fireEvent.click(photoButton(answer));
    const card = await screen.findByRole("region");
    expect(within(card).getByRole("heading")).toHaveTextContent("Next door");
    expect(card).toHaveTextContent(`was taken ${formatDistance(km[answer - 1], "mi")} away.`);
  });

  it("plays a whole game by keyboard to a perfect score and keeps it as the best", async () => {
    await setup();
    let atlasRight = 0;
    for (let i = 0; i < NEXT_DOOR_ROUNDS; i++) {
      await waitFor(() => expect(photoButton(1)).toBeEnabled());
      const { answer, atlas } = onScreen();
      if (atlas === answer) atlasRight += 1;
      fireEvent.keyDown(window, { key: String(answer) });
      const next = await screen.findByRole("button", {
        name: i === NEXT_DOOR_ROUNDS - 1 ? "See how you did" : "Next round",
      });
      fireEvent.click(next);
    }
    expect(
      await screen.findByRole("heading", {
        name: `${NEXT_DOOR_ROUNDS} of ${NEXT_DOOR_ROUNDS} rounds right`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("next-door-versus")).toHaveTextContent(
      `Atlas got ${atlasRight} of the ${NEXT_DOOR_ROUNDS} rounds it played.`,
    );
    expect(screen.getByTestId("next-door-best")).toHaveTextContent("That's your new best!");
    expect(localStorage.getItem(BEST_NEXT_DOOR_KEY)).toBe(String(NEXT_DOOR_ROUNDS));
    expect(screen.getAllByText(/^Round \d: right$/)).toHaveLength(NEXT_DOOR_ROUNDS);

    fireEvent.click(screen.getByRole("button", { name: "Play again" }));
    await waitFor(() => expect(photoButton(1)).toBeEnabled());
    expect(screen.getByText("Best").nextElementSibling).toHaveTextContent(String(NEXT_DOOR_ROUNDS));
  });

  it("says so when there is nothing to deal", async () => {
    render(<NextDoor deck={bundledGame.deck} sets={[]} loadRecords={bundledGame.loadRecords} />);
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

describe("today's Next door", () => {
  const DAY = "2026-12-08";
  const now = () => new Date(`${DAY}T12:00:00Z`);
  const today = dailyNextDoorRounds(bundledNextDoorSets, DAY);
  const shown = () =>
    [1, 2, 3].map((n) => screen.getByTestId(`next-door-photo-${n}`).dataset.photo);

  function setupDay() {
    render(
      <NextDoor
        deck={bundledGame.deck}
        sets={bundledNextDoorSets}
        loadRecords={bundledGame.loadRecords}
        daily
        now={now}
      />,
    );
  }

  async function onRound(i: number) {
    await waitFor(() => expect(shown()).toEqual([...today[i].ids]));
    expect(screen.getByTestId("next-door-anchor").dataset.photo).toBe(today[i].anchor);
    await waitFor(() => expect(photoButton(1)).toBeEnabled());
  }

  it("deals the day's rounds and picks up after a reload at the next one", async () => {
    setupDay();
    await onRound(0);
    expect(screen.getByText(`Next door today: round 1 of ${NEXT_DOOR_ROUNDS}`)).toBeInTheDocument();
    expect(screen.queryByText("Best")).toBeNull();
    expect(screen.getByRole("link", { name: "Free games" })).toHaveAttribute("href", "/next-door");
    const { answer } = onScreen();
    fireEvent.keyDown(window, { key: String(answer) });
    await screen.findByRole("region");
    expect(loadNextDoorDay(DAY)?.taps).toMatchObject([
      { anchor: today[0].anchor, ids: today[0].ids, pick: answer - 1 },
    ]);

    cleanup();
    setupDay();
    await onRound(1);
    expect(screen.getByText(`Next door today: round 2 of ${NEXT_DOOR_ROUNDS}`)).toBeInTheDocument();
    expect(screen.getByText("Right").nextElementSibling).toHaveTextContent("1");
  });

  it("starts the day afresh when a kept tap moves a photo to turn a miss into a hit", async () => {
    setupDay();
    await onRound(0);
    const { answer } = onScreen();
    const wrong = answer === 1 ? 2 : 1;
    fireEvent.click(photoButton(wrong));
    await screen.findByRole("region");
    // Swap where the tapped photo and the nearest were taken, so the stored tap reads as right.
    const kept = JSON.parse(localStorage.getItem(NEXT_DOOR_DAILY_KEY)!);
    const tap = kept[DAY].taps[0];
    [tap.places[answer - 1], tap.places[wrong - 1]] = [
      tap.places[wrong - 1],
      tap.places[answer - 1],
    ];
    localStorage.setItem(NEXT_DOOR_DAILY_KEY, JSON.stringify(kept));

    cleanup();
    setupDay();
    await onRound(0);
    expect(screen.getByText(`Next door today: round 1 of ${NEXT_DOOR_ROUNDS}`)).toBeInTheDocument();
    expect(screen.getByText("Right").nextElementSibling).toHaveTextContent("0");
  });

  it("ends in the day's result with a share of squares, never dealt again, the free best untouched", async () => {
    const sent = useClipboard();
    setupDay();
    const atlasRow: string[] = [];
    for (let i = 0; i < NEXT_DOOR_ROUNDS; i++) {
      await onRound(i);
      const { answer, atlas } = onScreen();
      atlasRow.push(atlas === null ? "⬜" : atlas === answer ? "🟩" : "🟥");
      // The first round tapped wrong, the rest right.
      fireEvent.click(photoButton(i === 0 ? (answer === 1 ? 2 : 1) : answer));
      const card = await screen.findByRole("region");
      fireEvent.click(within(card).getByRole("button", { name: /Next round|See how you did/ }));
    }
    const headline = `${NEXT_DOOR_ROUNDS - 1} of ${NEXT_DOOR_ROUNDS} rounds right`;
    expect(await screen.findByRole("heading", { level: 1, name: headline })).toBeInTheDocument();
    const share = screen.getByRole("button", { name: "Share today's game" });
    expect(share).toHaveFocus();
    expect(screen.getAllByText(/^Round \d: (right|wrong)$/)).toHaveLength(NEXT_DOOR_ROUNDS);
    expect(localStorage.getItem(BEST_NEXT_DOOR_KEY)).toBeNull();

    fireEvent.click(share);
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines.slice(0, 4)).toEqual([
      `Whereabout · Next door · ${DAY}`,
      `🏘️ ${NEXT_DOOR_ROUNDS - 1} of ${NEXT_DOOR_ROUNDS}`,
      "🟥" + "🟩".repeat(NEXT_DOOR_ROUNDS - 1),
      atlasRow.join(""),
    ]);
    for (const r of today) {
      expect(sent.text).not.toContain(bundledById.get(r.anchor)!.photo.place);
    }

    cleanup();
    setupDay();
    expect(await screen.findByRole("heading", { level: 1, name: headline })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Photo 1" })).toBeNull();
  });
});
