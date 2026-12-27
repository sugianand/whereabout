import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { RoundResult } from "@/lib/game/state";
import { EMPTY_RECORD, type PlayerRecord } from "@/lib/playerRecord";
import { setSquares } from "@/lib/squares";

import PhotoViewer, { ZOOM } from "./PhotoViewer";
import AtlasEyes from "./AtlasEyes";
import RevealCard, {
  firstTryLine,
  firstTryShort,
  friendLine,
  friendShort,
  hintNote,
  timeUpNote,
  verdict,
} from "./RevealCard";
import Summary, { blitzLine, challengeResultLine } from "./Summary";

function result(playerKm: number, playerScore: number, atlasScore?: number): RoundResult {
  return {
    round: {
      roundId: `r${playerKm}`,
      photo: { id: "p", imageUrl: "https://example.org/p.jpg" },
      hintsAvailable: 3,
    },
    pin: { lng: 0, lat: 0 },
    clues: [],
    reveal: {
      roundId: `r${playerKm}`,
      distanceKm: playerKm,
      score: playerScore,
      hintsUsed: 0,
      answer: { lng: 1, lat: 1, place: "Somewhere", country: "XX", credit: null },
    },
    atlas:
      atlasScore === undefined
        ? null
        : {
            lng: 1,
            lat: 1,
            confidence: 0.5,
            topCountries: [],
            clues: [],
            distanceKm: 10,
            score: atlasScore,
          },
  };
}

describe("hintNote", () => {
  it("says what the hints cost, and nothing without hints", () => {
    const r = result(5, 1900, 100);
    expect(hintNote(r)).toBeNull();
    expect(hintNote({ ...r, reveal: { ...r.reveal, hintsUsed: 1 } })).toBe(
      "You took 1 hint, so this round was worth up to 4,000 points.",
    );
    expect(hintNote({ ...r, reveal: { ...r.reveal, hintsUsed: 3 } })).toBe(
      "You took 3 hints, so this round was worth up to 2,000 points.",
    );
  });
});

describe("Blitz on the reveal and the summary", () => {
  const noPin: RoundResult = {
    ...result(0, 0, 3000),
    pin: null,
    timedOut: true,
    reveal: { ...result(0, 0).reveal, distanceKm: null, score: 0 },
  };

  it("says when the clock, not the player, put the guess in", () => {
    expect(timeUpNote(result(5, 4900))).toBeNull();
    expect(timeUpNote({ ...result(5, 4900), timedOut: true })).toBe(
      "Time's up! Your pin went in where it stood.",
    );
    expect(timeUpNote(noPin)).toBe("Time's up, and no pin on the globe: 0 points this round.");
  });

  it("shows a round with no pin as 'No pin', not a distance", () => {
    render(<RevealCard result={noPin} isLast={false} onNext={() => {}} />);
    expect(screen.getByTestId("time-up")).toHaveTextContent("no pin on the globe");
    expect(screen.getByText("No pin")).toBeInTheDocument();
    expect(screen.getByText(/You scored 0 points\./)).toBeInTheDocument();
  });

  it("lists a no-pin round on the summary, and the Blitz best under the score", () => {
    render(
      <Summary
        results={[noPin]}
        title="Blitz"
        onPlayAgain={() => {}}
        blitz={{ best: 9000, previous: 9000, isNew: false }}
      />,
    );
    expect(screen.getByText("No pin")).toBeInTheDocument();
    expect(screen.getByTestId("blitz-best")).toHaveTextContent("Your Blitz best is 9,000 points.");
  });

  it("celebrates a first Blitz and a new best", () => {
    expect(blitzLine({ best: 100, previous: null, isNew: true })).toBe(
      "Your first Blitz: that's the score to beat.",
    );
    expect(blitzLine({ best: 12000, previous: 9000, isNew: true })).toBe(
      "A new Blitz best! Up from 9,000 points.",
    );
  });
});

describe("verdict", () => {
  it("says who got closer", () => {
    expect(verdict(result(5, 4900, 100))).toBe("You beat Atlas on this one.");
    expect(verdict(result(5, 100, 4900))).toBe("Atlas got closer this time.");
    expect(verdict(result(5, 300, 300))).toBe("A dead heat with Atlas.");
    expect(verdict(result(5, 300))).toBeNull();
  });
});

describe("Summary", () => {
  it("offers a Survival run after the game", () => {
    render(<Summary results={[result(1, 5000, 10)]} title="Fresh game" onPlayAgain={() => {}} />);
    expect(screen.getByRole("link", { name: /^Survival/ })).toHaveAttribute("href", "/survival");
  });

  it("offers a challenge link only when the browser deals the photos", () => {
    const { rerender } = render(
      <Summary results={[result(1, 5000, 10)]} title="Fresh game" onPlayAgain={() => {}} />,
    );
    expect(screen.queryByRole("button", { name: "Challenge a friend" })).toBeNull();
    rerender(
      <Summary
        results={[result(1, 5000, 10)]}
        title="Fresh game"
        onPlayAgain={() => {}}
        canChallenge
      />,
    );
    expect(screen.getByRole("button", { name: "Challenge a friend" })).toBeInTheDocument();
  });

  it("says who won a friend's challenge, and by how much", () => {
    expect(challengeResultLine(15000, 14210)).toBe("You won the challenge by 790 points.");
    expect(challengeResultLine(9000, 21000)).toBe("Your friend won by 12,000 points.");
    expect(challengeResultLine(100, 100)).toBe("A dead heat with your friend.");
  });

  it("points to how Atlas works once Atlas has played", () => {
    render(<Summary results={[result(1, 5000, 10)]} title="Fresh game" onPlayAgain={() => {}} />);
    expect(screen.getByRole("link", { name: "How does Atlas guess?" })).toHaveAttribute(
      "href",
      "/atlas",
    );
  });

  it("previews the spoiler-free card and copies it where there is no share sheet", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(
      <Summary
        results={[result(10, 4967, 100), result(9000, 12, 3000)]}
        title="Fresh game"
        onPlayAgain={() => {}}
      />,
    );
    const card = screen.getByRole("figure", { name: "Your share card" });
    expect(
      within(card).getByRole("img", { name: "Round 1: within 25 km, beat Atlas" }),
    ).toBeVisible();
    expect(
      within(card).getByRole("img", { name: "Round 2: over 2,500 km, Atlas got closer" }),
    ).toBeVisible();
    expect(card).not.toHaveTextContent("Somewhere");

    fireEvent.click(screen.getByRole("button", { name: "Share result" }));
    expect(await screen.findByText("Result copied. Paste it anywhere.")).toBeInTheDocument();
    const sent = writeText.mock.calls[0][0] as string;
    expect(sent).toContain("✅❌");
    expect(sent).not.toContain("Somewhere");
  });

  it("switches the card, its legend and what it sends to colour-blind safe squares", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(
      <Summary
        results={[result(10, 4967, 100), result(9000, 12, 3000)]}
        title="Fresh game"
        onPlayAgain={() => {}}
      />,
    );
    const card = screen.getByRole("figure", { name: "Your share card" });
    const squares = () =>
      Array.from(card.querySelectorAll("[data-square]")).map((s) => s.textContent);
    expect(squares()).toEqual(["🟩", "🟥"]);
    expect(card).toHaveTextContent("🟩within 25 km");

    const safe = within(card).getByRole("button", { name: "Colour-blind safe" });
    fireEvent.click(safe);
    expect(safe).toHaveAttribute("aria-pressed", "true");
    expect(squares()).toEqual(["🟦", "🟥"]);
    expect(card).toHaveTextContent("🟦within 25 km");

    fireEvent.click(screen.getByRole("button", { name: "Share result" }));
    await screen.findByText("Result copied. Paste it anywhere.");
    const sent = writeText.mock.calls[0][0] as string;
    expect(sent).toContain("🟦🟥");
    expect(sent).not.toContain("🟩");
    act(() => setSquares("classic"));
  });

  it("leads an archived Daily Five back to its day on Today's calendar, but not today's", () => {
    const props = {
      results: [result(1, 5000, 10)],
      title: "Daily Five, October 20",
      onPlayAgain: () => {},
      today: new Date("2026-10-24T12:00:00"),
    };
    const { rerender } = render(<Summary {...props} playedDay="2026-10-20" />);
    const back = screen.getByTestId("back-to-calendar");
    expect(back).toHaveTextContent("Back to October 20 on Today's calendar");
    expect(back).toHaveAttribute("href", "/today?day=2026-10-20");
    rerender(<Summary {...props} playedDay="2026-10-24" />);
    expect(screen.queryByTestId("back-to-calendar")).toBeNull();
    rerender(<Summary {...props} />);
    expect(screen.queryByTestId("back-to-calendar")).toBeNull();
  });

  it("shows the record against Atlas, with a streak that lapses after a missed day", () => {
    const record: PlayerRecord = {
      games: 12,
      roundsVsAtlas: 58,
      roundsWon: 21,
      best: 19_204,
      lastDaily: "2026-10-23",
      streak: 4,
      bestStreak: 6,
      continents: {},
      badges: [],
    };
    const props = { results: [result(1, 5000, 10)], title: "Fresh game", onPlayAgain: () => {} };
    const { rerender } = render(
      <Summary {...props} record={record} today={new Date("2026-10-24T08:00:00Z")} />,
    );
    const panel = screen.getByRole("region", { name: "Your record against Atlas" });
    const value = (label: string) => within(panel).getByText(label).nextElementSibling;
    expect(value("Games played")).toHaveTextContent("12");
    expect(value("Rounds won against Atlas")).toHaveTextContent("21");
    expect(within(panel).getByText("of 58 rounds")).toBeInTheDocument();
    expect(value("Best game")).toHaveTextContent("19,204");
    expect(value("Daily Five streak")).toHaveTextContent("4 days");
    expect(within(panel).getByText("best 6 days")).toBeInTheDocument();

    rerender(<Summary {...props} record={record} today={new Date("2026-10-25T08:00:00Z")} />);
    expect(value("Daily Five streak")).toHaveTextContent("0 days");
  });

  it("shows every badge, lights the earned ones and marks the ones this game earned", () => {
    const record: PlayerRecord = { ...EMPTY_RECORD, games: 3, badges: ["first-win", "bullseye"] };
    render(
      <Summary
        results={[result(1, 5000, 10)]}
        title="Fresh game"
        onPlayAgain={() => {}}
        record={record}
        newBadges={["bullseye"]}
      />,
    );
    const list = screen.getByRole("list", { name: "Badges 2 of 5" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(5);
    expect(within(list).getByRole("listitem", { name: "First win: earned" })).toBeVisible();
    expect(
      within(list).getByRole("listitem", { name: "Bullseye: earned this game" }),
    ).toHaveTextContent("New");
    expect(within(list).getByRole("listitem", { name: "Hard won: not yet" })).toHaveTextContent(
      "Outscore Atlas over a whole Hard game",
    );
    expect(screen.getByText("New this game: Bullseye")).toHaveAttribute("role", "status");
  });

  it("shows rounds by continent and where the player beat Atlas most and least", () => {
    const record: PlayerRecord = {
      ...EMPTY_RECORD,
      games: 4,
      roundsVsAtlas: 15,
      roundsWon: 6,
      continents: {
        Asia: { rounds: 5, vsAtlas: 5, won: 1 },
        Europe: { rounds: 6, vsAtlas: 6, won: 4 },
        Oceania: { rounds: 4, vsAtlas: 4, won: 1 },
        Africa: { rounds: 2, vsAtlas: 0, won: 0 },
      },
    };
    render(
      <Summary
        results={[result(1, 5000, 10)]}
        title="Fresh game"
        onPlayAgain={() => {}}
        record={record}
      />,
    );
    const table = screen.getByRole("table", { name: "By continent" });
    const rows = within(table).getAllByRole("row").slice(1);
    // Continents in the site's usual order, unplayed ones left out.
    expect(rows.map((r) => r.textContent)).toEqual([
      "Africa2–",
      "Asia51 of 5",
      "Europe64 of 6",
      "Oceania41 of 4",
    ]);
    const line = screen.getByText(/^You beat Atlas most often in/);
    // Asia and Oceania tie at 1 in 5 vs 1 in 4: Oceania's 25% is higher, so Asia is least.
    expect(line).toHaveTextContent(
      "You beat Atlas most often in Europe (4 of 6 rounds) and least often in Asia (1 of 5 rounds).",
    );
  });

  it("waits for enough rounds on two continents before naming most and least", () => {
    const one: PlayerRecord = {
      ...EMPTY_RECORD,
      games: 1,
      continents: { Europe: { rounds: 5, vsAtlas: 5, won: 3 } },
    };
    const { rerender } = render(
      <Summary
        results={[result(1, 5000, 10)]}
        title="Fresh game"
        onPlayAgain={() => {}}
        record={one}
      />,
    );
    expect(
      screen.getByText(/^Play 3 rounds against Atlas on each of two continents/),
    ).toBeInTheDocument();
    const even: PlayerRecord = {
      ...one,
      continents: {
        Asia: { rounds: 3, vsAtlas: 3, won: 1 },
        Europe: { rounds: 6, vsAtlas: 6, won: 2 },
      },
    };
    rerender(
      <Summary
        results={[result(1, 5000, 10)]}
        title="Fresh game"
        onPlayAgain={() => {}}
        record={even}
      />,
    );
    expect(screen.getByText(/just as often on every continent/)).toBeInTheDocument();
    rerender(
      <Summary
        results={[result(1, 5000, 10)]}
        title="Fresh game"
        onPlayAgain={() => {}}
        record={{ ...one, continents: {} }}
      />,
    );
    expect(screen.queryByRole("table", { name: "By continent" })).toBeNull();
  });

  it("resets the record only after the player confirms", () => {
    const onReset = vi.fn();
    render(
      <Summary
        results={[result(1, 5000, 10)]}
        title="Fresh game"
        onPlayAgain={() => {}}
        record={{ ...EMPTY_RECORD, games: 3, best: 9000 }}
        onResetRecord={onReset}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Reset record" }));
    expect(onReset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
    expect(onReset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Reset record" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, reset it" }));
    expect(onReset).toHaveBeenCalledOnce();
  });

  it("has no record panel before there is a record", () => {
    render(<Summary results={[result(1, 5000)]} title="Fresh game" onPlayAgain={() => {}} />);
    expect(screen.queryByRole("region", { name: "Your record against Atlas" })).toBeNull();
  });

  it("has no Atlas link when Atlas sat the game out", () => {
    render(<Summary results={[result(1, 5000)]} title="Fresh game" onPlayAgain={() => {}} />);
    expect(screen.queryByRole("link", { name: "How does Atlas guess?" })).toBeNull();
  });
});

describe("Where Atlas looked", () => {
  const looked = {
    grid: 3,
    crop: [0.25, 0, 0.5, 1],
    cells: [1, 0.5, 0, 0, 0, 0, 0, 0, 0],
  };

  it("shows the square CLIP saw, glowing where it mattered, described for screen readers", () => {
    render(<AtlasEyes src="https://example.org/p.jpg" looked={looked} />);
    const map = screen.getByRole("img", {
      name: "Where Atlas looked: mostly the top left of the photo",
    });
    const photo = map.querySelector("img")!;
    // A crop starting a quarter of the way in, half the photo wide: shift left by 50%, 200% wide.
    expect(photo.style.width).toBe("200%");
    expect(photo.style.left).toBe("-50%");
    const heat = within(map).getByTestId("atlas-eyes-heat");
    expect(heat.children).toHaveLength(9);
    expect((heat.children[0] as HTMLElement).style.opacity).toBe("0.9");
    expect((heat.children[8] as HTMLElement).style.opacity).toBe("0");
  });

  it("draws nothing for a malformed map", () => {
    const { container } = render(
      <AtlasEyes src="https://example.org/p.jpg" looked={{ ...looked, cells: [1] }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("appears on the reveal card only when Atlas has a map for the photo", () => {
    const withMap = result(5, 4900, 100);
    withMap.atlas = { ...withMap.atlas!, looked };
    const { unmount } = render(<RevealCard result={withMap} isLast={false} onNext={() => {}} />);
    expect(screen.getByText("Where Atlas looked")).toBeInTheDocument();
    unmount();
    render(<RevealCard result={result(5, 4900, 100)} isLast={false} onNext={() => {}} />);
    expect(screen.queryByText("Where Atlas looked")).toBeNull();
  });
});

describe("PhotoViewer", () => {
  function setup() {
    render(<PhotoViewer src="https://example.org/p.jpg" roundKey="a" />);
    const button = screen.getByRole("button", { name: "Zoom in on the photo" });
    vi.spyOn(button, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 300,
    } as DOMRect);
    return { button, img: screen.getByRole("img") };
  }
  const zoomedName = { name: "Zoom out of the photo" };

  it("zooms in on the spot the player clicks, and back out", () => {
    const { button, img } = setup();
    fireEvent.click(button, { clientX: 100, clientY: 75 });
    // The tapped point stays put: 100 - (100 - 0) * 2.5 = -150.
    expect(img.style.transform).toBe(`translate(-150px, -112.5px) scale(${ZOOM})`);
    expect(screen.getByRole("button", zoomedName)).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", zoomedName), { clientX: 10, clientY: 10 });
    expect(screen.getByRole("button", { name: "Zoom in on the photo" })).toBeInTheDocument();
    expect(img.style.transform).toBe("translate(0px, 0px) scale(1)");
  });

  it("keyboard + zooms on the centre and Escape resets", () => {
    const { button, img } = setup();
    fireEvent.click(button); // keyboard click: no position
    expect(img.style.transform).toBe(`translate(-300px, -225px) scale(${ZOOM})`);
    fireEvent.keyDown(button, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Zoom in on the photo" })).toBeInTheDocument();
    fireEvent.keyDown(button, { key: "+" });
    expect(img.style.transform).toContain("scale(1.5)");
    fireEvent.keyDown(button, { key: "ArrowRight" });
    expect(img.style.transform).toBe("translate(-140px, -75px) scale(1.5)");
    fireEvent.keyDown(button, { key: "0" });
    expect(img.style.transform).toBe("translate(0px, 0px) scale(1)");
  });

  it("dragging pans a zoomed photo without toggling the zoom", () => {
    const { button, img } = setup();
    fireEvent.click(button, { clientX: 200, clientY: 150 });
    const zoomedTransform = img.style.transform;
    fireEvent.pointerDown(button, { pointerId: 1, clientX: 200, clientY: 150 });
    fireEvent.pointerMove(button, { pointerId: 1, clientX: 150, clientY: 150 });
    fireEvent.pointerUp(button, { pointerId: 1, clientX: 150, clientY: 150 });
    fireEvent.click(button, { clientX: 150, clientY: 150 }); // the click that follows a drag
    expect(img.style.transform).not.toBe(zoomedTransform);
    expect(screen.getByRole("button", zoomedName)).toBeInTheDocument();
  });

  it("shows Reset view only while zoomed", () => {
    const { button, img } = setup();
    expect(screen.queryByRole("button", { name: "Reset photo view" })).toBeNull();
    fireEvent.click(button, { clientX: 50, clientY: 50 });
    fireEvent.click(screen.getByRole("button", { name: "Reset photo view" }));
    expect(screen.queryByRole("button", { name: "Reset photo view" })).toBeNull();
    expect(img.style.transform).toBe("translate(0px, 0px) scale(1)");
  });

  it("explains what to do when the photo can't load", () => {
    render(<PhotoViewer src="https://example.org/missing.jpg" roundKey="b" />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("alert")).toHaveTextContent("didn't load");
  });

  it("asks for a failed photo again, and keeps the keyboard on it", () => {
    const onShown = vi.fn();
    render(<PhotoViewer src="https://example.org/flaky.jpg" roundKey="b" onShown={onShown} />);
    const first = screen.getByRole("img");
    fireEvent.error(first);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    const second = screen.getByRole("img");
    expect(second).not.toBe(first); // a new element, so the browser fetches it anew
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Zoom in on the photo" })).toHaveFocus();

    // It can fail again and still be retried; a Blitz clock is started once only.
    fireEvent.error(second);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.load(screen.getByRole("img"));
    expect(screen.getByRole("img")).toHaveClass("opacity-100");
    expect(onShown).toHaveBeenCalledTimes(1);
  });

  it("asks again by itself when the connection comes back, for a failed photo only", () => {
    render(<PhotoViewer src="https://example.org/p.jpg" roundKey="b" />);
    const first = screen.getByRole("img");
    fireEvent(window, new Event("online"));
    expect(screen.getByRole("img")).toBe(first);
    fireEvent.error(first);
    fireEvent(window, new Event("online"));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("img")).not.toBe(first);
  });

  it("resets the zoom for the next round's photo", () => {
    const { rerender } = render(<PhotoViewer src="https://example.org/1.jpg" roundKey="1" />);
    fireEvent.click(screen.getByRole("button"));
    rerender(<PhotoViewer src="https://example.org/2.jpg" roundKey="2" />);
    expect(screen.getByRole("button", { name: "Zoom in on the photo" })).toBeInTheDocument();
  });
});

describe("RevealCard shortlist", () => {
  function withTop(top: { country: string; p: number }[], truth: string): RoundResult {
    const r = result(5, 100, 4900);
    return {
      ...r,
      reveal: { ...r.reveal, answer: { ...r.reveal.answer, country: truth } },
      atlas: { ...r.atlas!, topCountries: top },
    };
  }

  it("lists Atlas's likeliest countries and marks the right one", () => {
    render(
      <RevealCard
        result={withTop(
          [
            { country: "VN", p: 0.16 },
            { country: "LA", p: 0.81 },
            { country: "KH", p: 0.004 },
          ],
          "LA",
        )}
        isLast={false}
        onNext={() => {}}
      />,
    );
    const list = screen.getByRole("list", { name: "Atlas's shortlist" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([
      "Laos 81% (the right country)",
      "Vietnam 16%",
    ]);
  });

  it("says when the right country wasn't on it", () => {
    render(
      <RevealCard
        result={withTop(
          [
            { country: "FR", p: 0.6 },
            { country: "ES", p: 0.3 },
          ],
          "PT",
        )}
        isLast={false}
        onNext={() => {}}
      />,
    );
    expect(screen.getByText(/Portugal wasn't on it/)).toBeInTheDocument();
  });

  it("stays quiet with fewer than two countries", () => {
    render(
      <RevealCard
        result={withTop([{ country: "FR", p: 0.9 }], "FR")}
        isLast={false}
        onNext={() => {}}
      />,
    );
    expect(screen.queryByText(/shortlist/)).toBeNull();
  });
});

describe("RevealCard on phones", () => {
  function thinking(r: RoundResult): RoundResult {
    return {
      ...r,
      atlas: {
        ...r.atlas!,
        guessedPlace: "Hanoi, VN",
        topCountries: [
          { country: "VN", p: 0.6 },
          { country: "LA", p: 0.3 },
        ],
        clues: [{ label: "Rice paddies", p: 0.8 }],
      },
    };
  }

  it("folds Atlas's reasoning behind a toggle so the globe stays in view", () => {
    render(<RevealCard result={thinking(result(5, 100, 4900))} isLast={false} onNext={() => {}} />);
    const toggle = screen.getByRole("button", { name: "How Atlas guessed" });
    const panel = screen.getByTestId("atlas-thinking");
    // Hidden on phones, always shown from the md breakpoint up.
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveClass("hidden", "md:block");
    expect(within(panel).getByText("Rice paddies")).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAccessibleName("Hide how Atlas guessed");
    expect(panel).not.toHaveClass("hidden");
  });

  it("keeps the score and Atlas's line outside the fold", () => {
    render(<RevealCard result={thinking(result(5, 100, 4900))} isLast={false} onNext={() => {}} />);
    const panel = screen.getByTestId("atlas-thinking");
    expect(panel).not.toContainElement(screen.getByTestId("atlas-line"));
    expect(panel).not.toContainElement(screen.getByRole("button", { name: "Next photo" }));
  });

  it("folds again for the next round", () => {
    const first = thinking(result(5, 100, 4900));
    const { rerender } = render(<RevealCard result={first} isLast={false} onNext={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "How Atlas guessed" }));
    const second = { ...thinking(result(7, 200, 4000)) };
    rerender(<RevealCard result={second} isLast={false} onNext={() => {}} />);
    expect(screen.getByRole("button", { name: "How Atlas guessed" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("has no toggle when Atlas did not play the photo", () => {
    render(<RevealCard result={result(5, 100)} isLast={false} onNext={() => {}} />);
    expect(screen.queryByRole("button", { name: /How Atlas guessed/ })).toBeNull();
  });
});

describe("RevealCard reality check", () => {
  const sure = (confidence: number): RoundResult => {
    const r = result(5, 100, 4900);
    return {
      ...r,
      atlas: {
        ...r.atlas!,
        confidence,
        guessedPlace: "Hanoi, VN",
        topCountries: [{ country: "VN", p: confidence }],
      },
    };
  };
  const bands = [
    { lo: 0, hi: 0.2, n: 3, right: 0 },
    { lo: 0.2, hi: 0.4, n: 40, right: 11 },
    { lo: 0.4, hi: 0.6, n: 30, right: 14 },
    { lo: 0.6, hi: 0.8, n: 20, right: 15 },
    { lo: 0.8, hi: 1, n: 9, right: 8 },
  ];

  it("says how often Atlas is right when it is this sure", () => {
    render(<RevealCard result={sure(0.62)} isLast={false} onNext={() => {}} sureness={bands} />);
    expect(screen.getByTestId("atlas-thinking")).toHaveTextContent(
      "62% sure of the country. When Atlas is 60–80% sure, it names the right country in 15 of 20 photos.",
    );
  });

  it("stays quiet when the band has too few photos to mean anything", () => {
    render(<RevealCard result={sure(0.9)} isLast={false} onNext={() => {}} sureness={bands} />);
    expect(screen.getByTestId("atlas-thinking")).toHaveTextContent("90% sure of the country.");
    expect(screen.queryByTestId("atlas-sureness")).toBeNull();
  });
});

describe("RevealCard real clues", () => {
  function withClues(r: RoundResult): RoundResult {
    return {
      ...r,
      reveal: {
        ...r.reveal,
        answer: {
          ...r.reveal.answer,
          clues: { drivingSide: "left", climateGroup: "Arid", landCover: "Permanent water bodies" },
        },
      },
    };
  }

  it("shows each real clue next to Atlas's read, marked right or wrong", () => {
    const r = withClues(result(5, 100, 4900));
    r.atlas = {
      ...r.atlas!,
      topCountries: [{ country: "GB", p: 0.6 }],
      clues: [{ label: "Temperate climate", p: 0.7 }],
    };
    render(<RevealCard result={r} isLast={false} onNext={() => {}} />);
    const list = screen.getByRole("list", { name: "The real clues, and what Atlas read" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Drives on the left✓ Atlas read it right: Atlas: drives on the left (its pick, United Kingdom)",
      "Arid climate✗ Atlas read it wrong: Atlas: temperate climate",
      "Mostly water around itAtlas didn’t say",
    ]);
    expect(rows.map((row) => row.dataset.right)).toEqual(["true", "false", "null"]);
    // Inside the fold on phones, with Atlas's own reasoning.
    expect(screen.getByTestId("atlas-thinking")).toContainElement(list);
  });

  it("shows the real clues alone when Atlas sat the photo out", () => {
    render(<RevealCard result={withClues(result(5, 100))} isLast={false} onNext={() => {}} />);
    expect(screen.getByRole("button", { name: "The real clues" })).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "The real clues" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual(["Drives on the left", "Arid climate", "Mostly water around it"]);
    expect(screen.queryByText(/Atlas didn’t say/)).toBeNull();
  });
});

describe("RevealCard learn from a miss", () => {
  function miss(distanceKm: number, country: string): RoundResult {
    const r = result(distanceKm, 0, 4900);
    return {
      ...r,
      // Near Brasília.
      pin: { lng: -47.9, lat: -15.8 },
      reveal: {
        ...r.reveal,
        answer: { ...r.reveal.answer, country, clues: { drivingSide: "left" } },
      },
    };
  }

  it("says what tells the two places apart, outside the fold so phones see it", () => {
    render(<RevealCard result={miss(17_700, "JP")} isLast={false} onNext={() => {}} />);
    const line = screen.getByTestId("miss-lesson");
    expect(line).toHaveTextContent(
      "Tell them apart: In Japan they drive on the left; in Brazil, where your pin landed, on the right.",
    );
    expect(line.dataset.kind).toBe("driving_side");
    expect(screen.getByTestId("atlas-thinking")).not.toContainElement(line);
    // A phone gives Atlas's line's room to the lesson and keeps the line in the fold.
    expect(screen.getByTestId("atlas-line")).toHaveClass("hidden", "md:block");
    expect(screen.getByTestId("atlas-thinking")).toContainElement(
      screen.getByTestId("atlas-line-folded"),
    );
    expect(screen.getByTestId("atlas-line-folded")).toHaveTextContent(/^Atlas: “.+”$/);
  });

  it("stays quiet on a near miss, a pin in the right country or one in the sea", () => {
    const { unmount } = render(
      <RevealCard result={miss(1200, "JP")} isLast={false} onNext={() => {}} />,
    );
    expect(screen.queryByTestId("miss-lesson")).toBeNull();
    expect(screen.getByTestId("atlas-line")).not.toHaveClass("hidden");
    expect(screen.queryByTestId("atlas-line-folded")).toBeNull();
    unmount();
    const home = render(<RevealCard result={miss(2500, "BR")} isLast={false} onNext={() => {}} />);
    expect(screen.queryByTestId("miss-lesson")).toBeNull();
    home.unmount();
    render(<RevealCard result={result(9000, 0, 4900)} isLast={false} onNext={() => {}} />);
    expect(screen.queryByTestId("miss-lesson")).toBeNull();
  });

  it("says a friend's score and the lesson in one short block on a phone", () => {
    render(
      <RevealCard
        result={miss(17_700, "JP")}
        isLast={false}
        onNext={() => {}}
        friend={3100}
        friendSeconds={12}
      />,
    );
    const brief = screen.getByTestId("reveal-brief");
    expect(brief).toHaveTextContent(
      "Your friend: 3,100, 12s left. They got closer. Tell them apart: Japan drives on the left, Brazil on the right.",
    );
    expect(brief).toHaveClass("md:hidden");
    expect(brief.dataset.kind).toBe("driving_side");
    expect(screen.getByTestId("atlas-thinking")).not.toContainElement(brief);
    // The full lines stay for wider screens, and give the phone's room to the block.
    expect(screen.getByTestId("friend-line")).toHaveClass("hidden", "md:block");
    expect(screen.getByTestId("miss-lesson")).toHaveClass("hidden", "md:block");
    expect(screen.getByTestId("friend-line")).toHaveTextContent(
      "Your friend scored 3,100 here with 12 seconds left. They got closer.",
    );
  });

  it("moves the postcard into the fold on a phone when the card carries the short block", () => {
    const r = miss(17_700, "JP");
    const postcard = { description: "A bridge over the river." };
    const withNote = { ...r, reveal: { ...r.reveal, answer: { ...r.reveal.answer, postcard } } };
    render(<RevealCard result={withNote} isLast={false} onNext={() => {}} friend={3100} />);
    const outside = screen.getByTestId("postcard");
    const folded = screen.getByTestId("postcard-folded");
    expect(outside).toHaveClass("hidden", "md:block");
    expect(screen.getByTestId("atlas-thinking")).not.toContainElement(outside);
    expect(screen.getByTestId("atlas-thinking")).toContainElement(folded);
    expect(folded).toHaveClass("md:hidden");
    expect(folded).toHaveTextContent("A bridge over the river.");
  });

  it("says a first try's score and the lesson in one short block on a phone", () => {
    render(
      <RevealCard result={miss(17_700, "JP")} isLast={false} onNext={() => {}} firstTry={0} />,
    );
    expect(screen.getByTestId("reveal-brief")).toHaveTextContent(
      "First try: 0. Same again. Tell them apart: Japan drives on the left, Brazil on the right.",
    );
    expect(screen.getByTestId("first-try-line")).toHaveClass("hidden", "md:block");
  });

  it("keeps the friend's line whole when there is no lesson, and no block without a score", () => {
    const { unmount } = render(
      <RevealCard result={miss(1200, "JP")} isLast={false} onNext={() => {}} friend={3100} />,
    );
    expect(screen.queryByTestId("reveal-brief")).toBeNull();
    expect(screen.getByTestId("friend-line")).not.toHaveClass("hidden");
    unmount();
    render(<RevealCard result={miss(17_700, "JP")} isLast={false} onNext={() => {}} />);
    expect(screen.queryByTestId("reveal-brief")).toBeNull();
    expect(screen.getByTestId("miss-lesson")).not.toHaveClass("hidden");
  });
});

describe("RevealCard comparison lines", () => {
  it("say the friend's score in full and in fewer words", () => {
    expect(friendLine(4000, 3100)).toBe("Your friend scored 3,100 here. You beat them.");
    expect(friendShort(4000, 3100)).toBe("Your friend: 3,100. You beat them.");
    expect(friendShort(100, 3100, 1)).toBe("Your friend: 3,100, 1s left. They got closer.");
    expect(friendShort(3100, 3100, 0)).toBe("Your friend: 3,100 as time ran out. Level with them.");
  });

  it("say the first try's score in full and in fewer words", () => {
    expect(firstTryLine(2000, 1200)).toBe("Your first try scored 1,200 here. You did better.");
    expect(firstTryShort(2000, 1200)).toBe("First try: 1,200. You did better.");
    expect(firstTryShort(100, 1200)).toBe("First try: 1,200. That was closer.");
  });
});

describe("RevealCard postcard", () => {
  function withPostcard(postcard: NonNullable<RoundResult["reveal"]["answer"]["postcard"]>) {
    const r = result(5, 100, 4900);
    return {
      ...r,
      reveal: {
        ...r.reveal,
        answer: {
          ...r.reveal.answer,
          place: "Nyköping, Sweden",
          credit: {
            author: "Ann",
            license: "CC BY-SA 4.0",
            sourceUrl: "https://commons.wikimedia.org/wiki/File:Nykopingshus.jpg",
          },
          postcard,
        },
      },
    };
  }

  it("teaches the place under its name: the description, credited, and the article", () => {
    render(
      <RevealCard
        result={withPostcard({
          description: "Nyköping Castle, partly in ruins.",
          article: { title: "Nyköping", url: "https://en.wikipedia.org/wiki/Nyk%C3%B6ping" },
        })}
        isLast={false}
        onNext={() => {}}
      />,
    );
    const postcard = screen.getByTestId("postcard");
    expect(postcard).toHaveTextContent("Nyköping Castle, partly in ruins.");
    expect(
      within(postcard).getByRole("link", { name: "Read about Nyköping on Wikipedia" }),
    ).toHaveAttribute("href", "https://en.wikipedia.org/wiki/Nyk%C3%B6ping");
    expect(
      within(postcard).getByRole("link", { name: "Description: Wikimedia Commons, CC BY-SA 4.0" }),
    ).toHaveAttribute("href", "https://commons.wikimedia.org/wiki/File:Nykopingshus.jpg");
    // Outside the phone fold: every round shows it without a tap.
    expect(screen.getByTestId("atlas-thinking")).not.toContainElement(postcard);
    // Right under the place it describes.
    expect(screen.getByRole("heading", { name: "Nyköping, Sweden" }).nextElementSibling).toBe(
      postcard,
    );
  });

  it("keeps a long article link to one line on a phone, with More to read it whole", () => {
    // jsdom has no layout: report the link as wider than the room it has.
    const widths = vi
      .spyOn(HTMLElement.prototype, "scrollWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.tagName === "A" && this.textContent?.startsWith("Read about") ? 480 : 0;
      });
    const room = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    try {
      const title = "Robberg Nature Reserve and Marine Protected Area";
      render(
        <RevealCard
          result={withPostcard({
            article: { title, url: "https://en.wikipedia.org/wiki/Robberg" },
          })}
          isLast={false}
          onNext={() => {}}
        />,
      );
      // The cut is only visual: the link's name is still the whole title.
      const link = screen.getByRole("link", { name: `Read about ${title} on Wikipedia` });
      expect(link).toHaveClass("truncate");
      expect(link.parentElement).not.toHaveClass("flex-wrap");
      const more = screen.getByRole("button", { name: "More" });
      expect(more).toHaveClass("shrink-0");
      fireEvent.click(more);
      expect(link).not.toHaveClass("truncate");
      expect(link.parentElement).toHaveClass("flex-wrap");
      fireEvent.click(screen.getByRole("button", { name: "Less" }));
      expect(link).toHaveClass("truncate");
    } finally {
      widths.mockRestore();
      room.mockRestore();
    }
  });

  it("offers no More when the link and the description both fit", () => {
    render(
      <RevealCard
        result={withPostcard({
          description: "A bridge over the river.",
          article: { title: "Kourou", url: "https://en.wikipedia.org/wiki/Kourou" },
        })}
        isLast={false}
        onNext={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: "Read about Kourou on Wikipedia" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  });

  it("shows whichever half the photo has", () => {
    const { unmount } = render(
      <RevealCard
        result={withPostcard({
          article: { title: "Kourou", url: "https://en.wikipedia.org/wiki/Kourou" },
        })}
        isLast={false}
        onNext={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: "Read about Kourou on Wikipedia" })).toBeVisible();
    expect(screen.queryByRole("link", { name: /^Description:/ })).toBeNull();
    unmount();
    render(
      <RevealCard
        result={withPostcard({ description: "Karst peaks above the rice fields at sunrise." })}
        isLast={false}
        onNext={() => {}}
      />,
    );
    expect(screen.getByTestId("postcard")).toHaveTextContent("Karst peaks");
    expect(screen.queryByRole("link", { name: /on Wikipedia$/ })).toBeNull();
  });

  it("never links an address that isn't English Wikipedia", () => {
    render(
      <RevealCard
        result={withPostcard({
          description: "A harbour at dusk.",
          article: { title: "Evil", url: "javascript:alert(1)" },
        })}
        isLast={false}
        onNext={() => {}}
      />,
    );
    expect(screen.queryByRole("link", { name: /on Wikipedia$/ })).toBeNull();
    expect(screen.getByTestId("postcard")).toHaveTextContent("A harbour at dusk.");
  });

  it("has no postcard when the photo has none", () => {
    render(<RevealCard result={result(5, 100, 4900)} isLast={false} onNext={() => {}} />);
    expect(screen.queryByTestId("postcard")).toBeNull();
  });
});

describe("RevealCard Atlas's line", () => {
  it("shows Atlas's verdict from the round's numbers, and announces it once", () => {
    // Player 5 km out with 100 points (hints), Atlas 10 km out with 4,900: Atlas wins on points.
    const r = { ...result(5, 100, 4900) };
    r.reveal = { ...r.reveal, hintsUsed: 3 };
    render(<RevealCard result={r} isLast={false} onNext={() => {}} />);
    const line = screen.getByTestId("atlas-line");
    expect(line).toHaveTextContent(
      "Atlas: “You were 5.0 km closer, but your hints cost you: I take it on points.”",
    );
    expect(line).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText(/Atlas says: You were 5\.0 km closer/)).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("has no line when Atlas sat the photo out", () => {
    render(<RevealCard result={result(5, 100)} isLast={false} onNext={() => {}} />);
    expect(screen.queryByTestId("atlas-line")).toBeNull();
  });
});
