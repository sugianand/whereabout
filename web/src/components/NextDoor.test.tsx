import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { bundledById, bundledNextDoorSets } from "@/lib/game/bundled";
import { mulberry32 } from "@/lib/game/daily";
import { BEST_NEXT_DOOR_KEY, NEXT_DOOR_ROUNDS, atlasNextDoor } from "@/lib/game/nextDoor";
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
