import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bundledById, bundledNextDoorSets } from "@/lib/game/bundled";
import { mulberry32 } from "@/lib/game/daily";
import {
  BEST_NEXT_DOOR_KEY,
  NEXT_DOOR_ROUNDS,
  atlasNextDoor,
  dealNextDoor,
} from "@/lib/game/nextDoor";
import {
  NEXT_DOOR_DAILY_KEY,
  dailyNextDoorRounds,
  loadNextDoorDay,
} from "@/lib/game/nextDoorDaily";
import { loadNextDoorRounds } from "@/lib/game/nextDoorSense";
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

  it("says which photo didn't load; trying it again is not an answer, and it can still be tapped", async () => {
    await setup();
    const { answer } = onScreen();
    fireEvent.error(screen.getByAltText("This photo"));
    expect(screen.getByRole("alert")).toHaveTextContent("This photo didn't load");
    fireEvent.click(screen.getByRole("button", { name: "Try again: this photo" }));
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.error(screen.getByAltText(`Photo ${answer}`));
    fireEvent.click(screen.getByRole("button", { name: `Try again: photo ${answer}` }));
    expect(screen.queryAllByTestId("next-door-away")).toHaveLength(0);
    fireEvent.error(screen.getByAltText(`Photo ${answer}`));
    fireEvent.click(photoButton(answer));
    expect(await screen.findByRole("heading", { name: "Next door" })).toBeInTheDocument();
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

  it("keeps each tapped round once for your sense of distance on Your map", async () => {
    await setup();
    const { km, answer, atlas } = onScreen();
    const wrong = answer === 1 ? 2 : 1;
    fireEvent.click(photoButton(wrong));
    await screen.findByRole("region");
    // A second click on the answered round counts nothing more.
    fireEvent.click(photoButton(answer));
    expect(loadNextDoorRounds()).toEqual([
      expect.objectContaining({
        near: Math.round(km[answer - 1]),
        answer: answer - 1,
        pick: wrong - 1,
        atlas: atlas === null ? null : atlas - 1,
      }),
    ]);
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

describe("a Next door challenge", () => {
  // The friend's eight rounds, dealt from the real sets, and photo 1 tapped every time.
  const LINKED = dealNextDoor(bundledNextDoorSets, mulberry32(11));
  const TOKENS = LINKED.map((r) => [r.anchor, ...r.ids].join(".")).join(".");
  const FRIEND = `${TOKENS}_${"1".repeat(NEXT_DOOR_ROUNDS)}`;

  afterEach(() => window.history.replaceState(null, "", "/"));

  const shown = () =>
    [1, 2, 3].map((n) => screen.getByTestId(`next-door-photo-${n}`).dataset.photo);

  it("deals the friend's rounds, shows their tap once you've made yours, and sends yours back", async () => {
    const sent = useClipboard();
    window.history.replaceState(null, "", `/next-door?challenge=${FRIEND}`);
    await setup();
    expect(screen.getByTestId("next-door-challenge")).toHaveTextContent("A friend's challenge");
    expect(screen.queryByText("Best")).toBeNull();
    let theirs = 0;
    const answers: number[] = [];
    for (let i = 0; i < NEXT_DOOR_ROUNDS; i++) {
      await waitFor(() => expect(shown()).toEqual(LINKED[i]!.ids));
      await waitFor(() => expect(photoButton(1)).toBeEnabled());
      expect(screen.getByTestId("next-door-anchor").dataset.photo).toBe(LINKED[i]!.anchor);
      expect(screen.getByTestId("next-door-friend-score")).toHaveTextContent(String(theirs));
      // Nothing of the friend's tap shows before you make yours.
      expect(screen.queryByTestId("next-door-friend")).toBeNull();
      const { answer } = onScreen();
      answers.push(answer);
      fireEvent.click(photoButton(answer));
      const card = await screen.findByRole("region");
      const right = answer === 1;
      expect(within(card).getByTestId("next-door-friend")).toHaveTextContent(
        `Friend: tapped photo 1: ${right ? "right" : "wrong"}.`,
      );
      if (right) theirs += 1;
      fireEvent.click(within(card).getByRole("button", { name: /Next round|See how you did/ }));
    }
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: `${NEXT_DOOR_ROUNDS} of ${NEXT_DOOR_ROUNDS} rounds right`,
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("next-door-challenge-line")).toHaveTextContent(
      theirs === NEXT_DOOR_ROUNDS
        ? `A dead heat: you both found ${NEXT_DOOR_ROUNDS}.`
        : `You beat your friend's ${theirs} by ${NEXT_DOOR_ROUNDS - theirs}.`,
    );
    const friendRow = screen.getByRole("list", { name: "Your friend's taps, round by round" });
    expect(within(friendRow).queryAllByText(/: right$/)).toHaveLength(theirs);
    // A challenge's rounds were picked by someone who had seen them: never a best.
    expect(localStorage.getItem(BEST_NEXT_DOOR_KEY)).toBeNull();
    expect(screen.queryByTestId("next-door-best")).toBeNull();
    expect(screen.getByRole("button", { name: "Share head to head" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Send yours back" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[0]).toMatch(/^Whereabout · Next door: 8 of 8 neighbours found\./);
    expect(lines[2]).toBe(
      `http://localhost:3000/next-door?challenge=${TOKENS}_${answers.join("")}`,
    );

    fireEvent.click(screen.getByRole("button", { name: "Play a fresh game" }));
    await waitFor(() => expect(screen.queryByTestId("next-door-challenge")).toBeNull());
    expect(window.location.search).toBe("");
  });

  it.each([
    [`${TOKENS}_111`, "That challenge link was cut short, so here's a fresh game instead."],
    [
      `${TOKENS.replace(LINKED[0]!.anchor, "zz0")}_${"1".repeat(NEXT_DOOR_ROUNDS)}`,
      "That challenge's photos aren't in the game any more, so here's a fresh game instead.",
    ],
  ])("sets the link %s aside for a fresh game", async (value, notice) => {
    window.history.replaceState(null, "", `/next-door?challenge=${value}`);
    await setup();
    expect(await screen.findByText(notice)).toBeInTheDocument();
    expect(screen.queryByTestId("next-door-challenge")).toBeNull();
    expect(window.location.search).toBe("");
    expect(screen.getByText("Best")).toBeInTheDocument();
  });

  it("offers a whole free game to a friend with every tap", async () => {
    const sent = useClipboard();
    await setup();
    const dealt: string[] = [];
    for (let i = 0; i < NEXT_DOOR_ROUNDS; i++) {
      await waitFor(() => expect(photoButton(1)).toBeEnabled());
      dealt.push(screen.getByTestId("next-door-anchor").dataset.photo!, ...(shown() as string[]));
      fireEvent.keyDown(window, { key: "2" });
      const card = await screen.findByRole("region");
      expect(within(card).queryByTestId("next-door-friend")).toBeNull();
      fireEvent.click(within(card).getByRole("button", { name: /Next round|See how you did/ }));
    }
    expect(screen.queryByRole("button", { name: "Share head to head" })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Challenge a friend" }));
    await waitFor(() => expect(sent.text).not.toBe(""));
    const lines = sent.text.split("\n");
    expect(lines[1]).toBe("Same eight photos, three more each: which was taken nearest?");
    expect(lines[2]).toBe(
      `http://localhost:3000/?challenge=${dealt.join(".")}_${"2".repeat(NEXT_DOOR_ROUNDS)}`,
    );
    // The link carries ids and digits only: no place, no distance.
    expect(sent.text).not.toMatch(/km|mi\b/);
  });
});
