import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { nextRunClock } from "@/lib/game/dailyRuns";
import { rememberEwDay } from "@/lib/game/ewDaily";
import { rememberFcDay } from "@/lib/game/fcDaily";
import { rememberHemiDay } from "@/lib/game/hemiDaily";
import { rememberNorthDay } from "@/lib/game/northDaily";
import { rememberNameDay } from "@/lib/game/nameDaily";
import { rememberOddDay } from "@/lib/game/oddDaily";
import { rememberWayDay } from "@/lib/game/wayDaily";

import Today from "./Today";

const IDS = ["a", "b", "c", "d", "e"];
const at = (iso: string) => () => new Date(iso);

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

describe("Today", () => {
  it("links every daily game, and offers no share before a game is finished", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-03T21:48:00Z")} />);
    const list = await screen.findByRole("list", { name: "Today's games" });
    expect(
      within(list)
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual([
      "/?daily",
      "/further-north/daily",
      "/odd-one-out/daily",
      "/which-way/daily",
      "/how-far/daily",
      "/name-country/daily",
      "/hot-cold/daily",
    ]);
    // Midnight UTC, told on the player's own clock as well.
    const clock = nextRunClock(new Date("2026-11-04T00:00:00Z"));
    expect(screen.getByRole("status").textContent).toBe(
      `0 of 7 played. The next deal is in 2h 12m, at ${clock}.`,
    );
    expect(screen.queryByRole("button", { name: "Share your day" })).toBeNull();
  });

  it("starts the bar under the count empty on a day nothing is played yet", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const empty = await screen.findByRole("meter", { name: "Today's games finished" });
    expect(empty).toHaveAttribute("aria-valuenow", "0");
    expect(empty).toHaveAttribute("aria-valuemax", "7");
    expect(empty).toHaveAttribute("aria-valuetext", "0 of 7 played");
    expect(empty.firstElementChild).toHaveStyle({ width: "0%" });
  });

  it("moves the bar on as a game is finished", async () => {
    rememberNorthDay("2026-11-03", { streak: 4, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const bar = await screen.findByRole("meter", { name: "Today's games finished" });
    expect(bar).toHaveAttribute("aria-valuenow", "1");
    expect(bar).toHaveAttribute("aria-valuetext", "1 of 7 played");
    expect(bar.firstElementChild).toHaveClass("bg-flare");
    expect((bar.firstElementChild as HTMLElement).style.width).toMatch(/^14\.28/);
  });

  it("says in the tab how far through the day the player is, and gives the tab back on leaving", async () => {
    document.title = "Today — Whereabout";
    rememberNorthDay("2026-11-03", { streak: 4, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    const { unmount } = render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByTestId("today-progress");
    expect(document.title).toBe("Today · 1 of 7 played — Whereabout");
    unmount();
    expect(document.title).toBe("Today — Whereabout");
  });

  it("lists a game that has joined the day, and counts it", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-06T21:48:00Z")} />);
    expect(await screen.findByTestId("today-line-up")).toHaveAttribute("href", "/line-up/daily");
    expect(screen.getByRole("status")).toHaveTextContent(/^0 of 8 played/);
    expect(screen.getByRole("button", { name: "Today: 0 of 8 finished" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "November 5: 0 of 7 finished" })).toBeInTheDocument();
  });

  it("lists Close-up from its first day, after Line them up", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-07T09:00:00Z")} />);
    expect(await screen.findByTestId("today-close-up")).toHaveAttribute("href", "/close-up/daily");
    expect(screen.getByRole("status")).toHaveTextContent(/^0 of 9 played/);
    expect(screen.getByRole("button", { name: "Today: 0 of 9 finished" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "November 6: 0 of 8 finished" })).toBeInTheDocument();
  });

  it("lists Left or right? from its first day, after Close-up", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-13T09:00:00Z")} />);
    expect(await screen.findByTestId("today-left-right")).toHaveAttribute(
      "href",
      "/left-right/daily",
    );
    expect(screen.getByRole("status")).toHaveTextContent(/^0 of 10 played/);
    expect(screen.getByRole("button", { name: "Today: 0 of 10 finished" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "November 12: 0 of 9 finished" }),
    ).toBeInTheDocument();
  });

  it("lists Which climate? from its first day, after Left or right?", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-14T09:00:00Z")} />);
    const card = await screen.findByTestId("today-which-climate");
    expect(card).toHaveAttribute("href", "/which-climate/daily");
    expect(card).toHaveTextContent("Which climate?");
    expect(screen.getByRole("status")).toHaveTextContent(/^0 of 11 played/);
    expect(screen.getByRole("button", { name: "Today: 0 of 11 finished" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "November 13: 0 of 10 finished" }),
    ).toBeInTheDocument();
  });

  it("shows a finished run's result and shares the day", async () => {
    rememberNorthDay("2026-11-03", { streak: 4, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);

    const card = await screen.findByTestId("today-further-north");
    expect(card).toHaveAttribute("data-status", "done");
    expect(card).toHaveTextContent("4 pairs in a row");
    expect(card).toHaveTextContent("Atlas: 2 of 3");

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Share your day" }));
    });
    expect(writeText).toHaveBeenCalledOnce();
    expect(writeText.mock.calls[0]).toEqual([
      expect.stringContaining("1 of 7 daily games\n⬆️ Further North: 4 pairs in a row\n"),
    ]);
  });

  it("narrows the list to the games still to play, and remembers it", async () => {
    rememberNorthDay("2026-11-03", { streak: 4, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    rememberOddDay("2026-11-03", { streak: 2, atlasRight: 2, atlasPlayed: 2, ended: null });
    const page = render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const listed = () =>
      within(screen.getByRole("list", { name: "Today's games" })).getAllByRole("listitem").length;
    const left = await screen.findByRole("button", { name: "Still to play: 6" });
    expect(screen.getByRole("button", { name: "All 7" })).toHaveAttribute("aria-pressed", "true");
    expect(listed()).toBe(7);

    fireEvent.click(left);
    expect(left).toHaveAttribute("aria-pressed", "true");
    expect(listed()).toBe(6);
    expect(screen.queryByTestId("today-further-north")).toBeNull();
    // A run under way isn't finished, so it stays.
    expect(screen.getByTestId("today-odd-one-out")).toHaveAttribute("data-status", "going");

    // Back from a game: the choice holds, and the game just finished is gone too.
    page.unmount();
    rememberOddDay("2026-11-03", { streak: 2, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    expect(await screen.findByRole("button", { name: "Still to play: 5" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(listed()).toBe(5);
    fireEvent.click(screen.getByRole("button", { name: "All 7" }));
    expect(listed()).toBe(7);
  });

  it("picks a game not started yet for the player", async () => {
    rememberNorthDay("2026-11-03", { streak: 4, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    rememberOddDay("2026-11-03", { streak: 2, atlasRight: 2, atlasPlayed: 2, ended: null });
    // Of the five games not started, a roll of 0 picks the first, 0.99 the last.
    const first = render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} random={() => 0} />);
    const named = await screen.findByTestId("today-pick");
    expect(named).toHaveAttribute("href", "/?daily");
    expect(named).toHaveTextContent("Play: Daily Five");
    first.unmount();
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} random={() => 0.99} />);
    const pick = await screen.findByTestId("today-pick");
    const notStarted = within(screen.getByRole("list", { name: "Today's games" }))
      .getAllByRole("link")
      .filter((a) => a.getAttribute("data-status") === "new")
      .map((a) => a.getAttribute("href"));
    expect(notStarted).toHaveLength(5);
    expect(pick).toHaveAttribute("href", notStarted[4]);
    expect(notStarted).not.toContain("/further-north/daily");
    expect(notStarted).not.toContain("/odd-one-out/daily");
  });

  it("picks another game without leaving the page, never the same one twice in a row", async () => {
    // Every roll drawn is 0: without rolling away from the game on show it would stay put.
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} random={() => 0} />);
    const pick = await screen.findByTestId("today-pick");
    const seen = [pick.getAttribute("href")];
    for (let i = 0; i < 6; i++) {
      fireEvent.click(screen.getByRole("button", { name: "Pick another" }));
      seen.push(screen.getByTestId("today-pick").getAttribute("href"));
    }
    for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
    expect(seen[0]).toBe("/?daily");
  });

  it("lists every game, with no switch, on a new day nothing has been played on", async () => {
    localStorage.setItem("whereabout:today-list", "left");
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByText("Tuesday, November 3");
    const list = screen.getByRole("list", { name: "Today's games" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(7);
    expect(screen.queryByRole("group", { name: "Games to list" })).toBeNull();
  });

  it("has no Atlas's day before a game is finished", async () => {
    rememberOddDay("2026-11-03", { streak: 2, atlasRight: 2, atlasPlayed: 2, ended: null });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByTestId("today-odd-one-out");
    expect(screen.queryByTestId("atlas-day")).toBeNull();
  });

  it("sets you against Atlas game by game, and says who took the day", async () => {
    // Atlas played every pair and stop; on Odd one out it sat out two of the quads.
    rememberNorthDay("2026-11-03", { streak: 4, atlasRight: 2, atlasPlayed: 5, ended: "miss" });
    rememberWayDay("2026-11-03", { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" });
    rememberOddDay("2026-11-03", { streak: 3, atlasRight: 1, atlasPlayed: 2, ended: "miss" });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);

    const card = await screen.findByRole("region", { name: "Atlas's day" });
    expect(within(card).getByTestId("atlas-day-call")).toHaveTextContent("Level with Atlas, 1–1.");
    const rows = within(card).getByRole("list", { name: "Game by game" });
    expect(
      within(rows)
        .getAllByRole("listitem")
        .map((li) => li.dataset.call),
    ).toEqual(["you", "atlas"]);
    expect(within(card).getByTestId("atlas-day-further-north")).toHaveTextContent(
      "Further NorthYou 4 · Atlas 2 rightYou",
    );
    expect(within(card).getByTestId("atlas-day-uncalled")).toHaveTextContent(
      "No call on Odd one out: Atlas played only some of the photos",
    );
  });

  it("asks for a whole game against Atlas when none can be called yet", async () => {
    rememberNorthDay("2026-11-03", { streak: 4, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const card = await screen.findByTestId("atlas-day");
    expect(card).not.toHaveAttribute("data-call");
    expect(card).toHaveTextContent("Finish a game Atlas played all the way through");
  });

  it("starts with an empty calendar and how to fill it", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    expect(await screen.findByTestId("full-day-streak")).toHaveTextContent(
      "Finish all 7 in one day to start a run of full days.",
    );
    const calendar = screen.getByRole("list", { name: "The last 4 weeks" });
    expect(within(calendar).getAllByRole("listitem")).toHaveLength(23);
    const today = screen.getByRole("button", { name: "Today: 0 of 7 finished" });
    expect(today).toHaveAttribute("aria-current", "date");
  });

  it("marks how much of each past day was finished, and what a run needs today", async () => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberNorthDay("2026-11-02", run);
    rememberOddDay("2026-11-02", run);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const cell = await screen.findByRole("button", { name: "November 2: 2 of 7 finished" });
    expect(cell).toHaveTextContent("2");
    // Atlas saw none of those photos, so the day wasn't taken from it.
    expect(within(cell).queryByTestId("took-day-dot")).toBeNull();
    expect(screen.getByTestId("full-day-streak")).toHaveTextContent(/^Finish all 7/);
  });

  it("explains the calendar's marks in a key, only while one is on it", async () => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberOddDay("2026-11-02", run);
    const before = render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByRole("button", { name: "November 2: 1 of 7 finished" });
    expect(screen.queryByTestId("calendar-key")).toBeNull();
    before.unmount();

    rememberNorthDay("2026-11-02", { ...run, atlasRight: 1, atlasPlayed: 3 });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const key = await screen.findByRole("list", { name: "Key" });
    expect(within(key).getByTestId("calendar-key-dot")).toHaveTextContent(
      "a day you took from Atlas",
    );
    // No run of full days to win back, so no gold line to explain.
    expect(within(key).queryByTestId("calendar-key-line")).toBeNull();
  });

  it("says a day's count under the calendar on a tap, and puts it away on a second", async () => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    // Atlas saw all three of Further North's photos, so that game can be called; Odd one out can't.
    rememberNorthDay("2026-11-02", { ...run, atlasRight: 1, atlasPlayed: 3 });
    rememberOddDay("2026-11-02", run);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    // Further North was beaten and nothing was lost to Atlas, so the day was taken from it.
    const words = "November 2: 2 of 7 finished, you took the day from Atlas";
    const day = await screen.findByRole("button", { name: words });
    expect(day).toHaveAttribute("title", words);
    expect(within(day).getByTestId("took-day-dot")).toBeInTheDocument();
    const said = screen.getByTestId("full-day-picked");
    expect(said).toHaveTextContent(/^$/);

    fireEvent.click(day);
    expect(day).toHaveAttribute("aria-pressed", "true");
    expect(said).toHaveTextContent(words);
    // The two it came to, named since fewer were played than missed.
    expect(screen.getByTestId("full-day-played")).toHaveTextContent(
      "Played: Further North and Odd one out.",
    );
    expect(screen.getByTestId("full-day-versus")).toHaveTextContent("You beat Atlas at 1 of 1.");

    // Another day takes its place; a second tap on it clears the line.
    const today = screen.getByRole("button", { name: "Today: 0 of 7 finished" });
    fireEvent.click(today);
    expect(day).toHaveAttribute("aria-pressed", "false");
    expect(said).toHaveTextContent("Today: 0 of 7 finished");
    expect(screen.queryByTestId("full-day-played")).toBeNull();
    expect(screen.queryByTestId("full-day-versus")).toBeNull();
    fireEvent.click(today);
    expect(said).toHaveTextContent(/^$/);
  });

  it("shares a tapped past day on its own, with that day's counts", async () => {
    rememberNorthDay("2026-11-02", { streak: 4, atlasRight: 2, atlasPlayed: 3, ended: "miss" });
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const day = await screen.findByRole("button", { name: /^November 2: 1 of 7 finished/ });
    expect(screen.queryByTestId("full-day-share")).toBeNull();

    fireEvent.click(day);
    const share = within(screen.getByTestId("full-day-share")).getByRole("button", {
      name: "Share November 2",
    });
    await act(async () => {
      fireEvent.click(share);
    });
    expect(writeText).toHaveBeenCalledOnce();
    const [text] = writeText.mock.calls[0] as unknown as [string];
    expect(text).toMatch(
      /^Whereabout · Today · 2026-11-02\n1 of 7 daily games\n⬆️ Further North: 4 pairs in a row\n/,
    );
    // That day's line, not today's.
    expect(text).not.toMatch(/2026-11-03/);

    // Today keeps its own share, and a day with nothing finished has nothing to share.
    fireEvent.click(screen.getByRole("button", { name: /^Today: / }));
    expect(screen.queryByTestId("full-day-share")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^November 1: 0 of/ }));
    expect(screen.queryByTestId("full-day-share")).toBeNull();
  });

  it("calls today's games still to play on a tap, not missed, once most are finished", async () => {
    const day = "2026-11-03";
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberNorthDay(day, run);
    rememberOddDay(day, run);
    rememberWayDay(day, run);
    rememberNameDay(day, run);
    render(<Today deckIds={IDS} now={at(`${day}T12:00:00Z`)} />);
    fireEvent.click(await screen.findByRole("button", { name: "Today: 4 of 7 finished" }));
    const played = screen.getByTestId("full-day-played");
    expect(played).toHaveTextContent(/^Still to play: /);
    expect(played).not.toHaveTextContent("Missed");
  });

  it("offers today's first game still to play on a tap, and no such button on a past day", async () => {
    const day = "2026-11-03";
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberNorthDay(day, run);
    render(<Today deckIds={IDS} now={at(`${day}T12:00:00Z`)} />);
    fireEvent.click(await screen.findByRole("button", { name: "Today: 1 of 7 finished" }));
    const next = screen.getByTestId("full-day-next");
    expect(next).toHaveTextContent("Play Daily Five");
    expect(next).toHaveAttribute("href", "/?daily");
    fireEvent.click(screen.getByRole("button", { name: /^November 2: / }));
    expect(screen.queryByTestId("full-day-next")).toBeNull();
  });

  it("counts the month so far under the calendar, once a game is finished", async () => {
    const day = "2026-11-03";
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberNorthDay("2026-10-31", run);
    rememberNorthDay("2026-11-02", run);
    rememberOddDay(day, run);
    render(<Today deckIds={IDS} now={at(`${day}T12:00:00Z`)} />);
    expect(await screen.findByTestId("full-day-month")).toHaveTextContent(
      "November so far: no full days yet, 2 games finished.",
    );
  });

  it("names the month's fullest day, and a tap on it opens that day", async () => {
    const day = "2026-11-03";
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberNorthDay("2026-11-02", run);
    rememberOddDay("2026-11-02", run);
    rememberOddDay(day, run);
    render(<Today deckIds={IDS} now={at(`${day}T12:00:00Z`)} />);
    const fullest = await screen.findByTestId("full-day-month-fullest");
    expect(screen.getByTestId("full-day-month")).toHaveTextContent(
      "November so far: no full days yet, 3 games finished. Most games in a day: 2, on November 2.",
    );
    fireEvent.click(fullest);
    expect(screen.getByTestId("full-day-picked")).toHaveTextContent(/^November 2: /);
    expect(fullest).toHaveAttribute("aria-pressed", "true");
  });

  it("names no fullest day while each day has one game", async () => {
    const day = "2026-11-03";
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberNorthDay("2026-11-02", run);
    rememberOddDay(day, run);
    render(<Today deckIds={IDS} now={at(`${day}T12:00:00Z`)} />);
    await screen.findByTestId("full-day-month");
    expect(screen.queryByTestId("full-day-month-fullest")).toBeNull();
  });

  it("says how the month's days went against Atlas, once one can be called", async () => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    // Odd one out alone can't be called; Further North with Atlas beaten takes the day.
    rememberOddDay("2026-11-01", run);
    const before = render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByTestId("full-day-month");
    expect(screen.queryByTestId("full-day-month-atlas")).toBeNull();
    before.unmount();
    rememberNorthDay("2026-11-02", { ...run, atlasRight: 1, atlasPlayed: 3 });
    rememberNorthDay("2026-10-31", { ...run, atlasRight: 1, atlasPlayed: 3 });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    expect(await screen.findByTestId("full-day-month-atlas")).toHaveTextContent(
      "Against Atlas: you took 1 day, Atlas took 0. You lead by 1.",
    );
    expect(screen.getByTestId("full-day-month-lead")).toHaveTextContent("You lead by 1.");
  });

  it("says how many days in a row were taken from Atlas, and asks for today", async () => {
    const run = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    rememberNorthDay("2026-11-02", run);
    const before = render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByTestId("full-day-month-atlas");
    expect(screen.queryByTestId("full-day-atlas-run")).toBeNull();
    before.unmount();
    rememberNorthDay("2026-11-01", run);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    expect(await screen.findByTestId("full-day-atlas-run")).toHaveTextContent(
      "2 days in a row taken from Atlas. Take today to make it 3.",
    );
  });

  it("names the games a tapped day was won on against Atlas", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" as const };
    rememberNorthDay("2026-11-01", won);
    rememberOddDay("2026-11-01", lost);
    rememberNorthDay("2026-11-02", lost);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    fireEvent.click(await screen.findByRole("button", { name: /^November 1: / }));
    expect(screen.getByTestId("full-day-wins")).toHaveTextContent("Beat Atlas at: Further North");
    fireEvent.click(screen.getByRole("button", { name: /^November 2: / }));
    expect(screen.queryByTestId("full-day-wins")).toBeNull();
  });

  it("names the month's best game against Atlas, linked to play it", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" as const };
    rememberNorthDay("2026-11-01", won);
    rememberOddDay("2026-11-01", won);
    rememberNorthDay("2026-11-02", won);
    rememberOddDay("2026-11-02", lost);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const line = await screen.findByTestId("full-day-month-best-game");
    expect(line).toHaveTextContent("Your best game against Atlas: Further North, 2 wins.");
    expect(screen.getByTestId("full-day-month-best-game-link")).toHaveAttribute(
      "href",
      "/further-north/daily",
    );
  });

  it("names no best game in a month with none won against Atlas", async () => {
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" as const };
    rememberNorthDay("2026-11-01", lost);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByTestId("full-day-month-atlas");
    expect(screen.queryByTestId("full-day-month-best-game")).toBeNull();
  });

  it("names last month's best game against Atlas in the new month's first week, linked", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    rememberNorthDay("2026-11-28", won);
    rememberNorthDay("2026-11-30", won);
    rememberOddDay("2026-11-30", won);
    render(<Today deckIds={IDS} now={at("2026-12-02T12:00:00Z")} />);
    const line = await screen.findByTestId("full-day-last-month-best-game");
    expect(line).toHaveTextContent(
      "Your best game against Atlas in November: Further North, 2 wins.",
    );
    expect(screen.getByTestId("full-day-last-month-best-game-link")).toHaveAttribute(
      "href",
      "/further-north/daily",
    );
  });

  it("names Atlas's best game last month in the new month's first week, linked", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" as const };
    rememberNorthDay("2026-11-29", won);
    rememberOddDay("2026-11-29", lost);
    rememberOddDay("2026-11-30", lost);
    render(<Today deckIds={IDS} now={at("2026-12-02T12:00:00Z")} />);
    const line = await screen.findByTestId("full-day-last-month-worst-game");
    expect(line).toHaveTextContent(
      "Atlas's best game against you in November: Odd one out, 2 wins.",
    );
    expect(screen.getByTestId("full-day-last-month-worst-game-link")).toHaveAttribute(
      "href",
      "/odd-one-out/daily",
    );
  });

  it("names no game of Atlas's from a last month it won none of", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    rememberNorthDay("2026-11-30", won);
    render(<Today deckIds={IDS} now={at("2026-12-02T12:00:00Z")} />);
    await screen.findByTestId("full-day-last-month-best-game");
    expect(screen.queryByTestId("full-day-last-month-worst-game")).toBeNull();
  });

  it("names no game from last month once the new month's first week is over", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    rememberNorthDay("2026-11-30", won);
    rememberNorthDay("2026-12-08", won);
    render(<Today deckIds={IDS} now={at("2026-12-08T12:00:00Z")} />);
    await screen.findByTestId("full-day-month-best-game");
    expect(screen.queryByTestId("full-day-last-month-best-game")).toBeNull();
  });

  it("shows each game's month against Atlas on its card", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" as const };
    rememberNorthDay("2026-10-31", lost);
    rememberNorthDay("2026-11-01", won);
    rememberNorthDay("2026-11-02", lost);
    rememberNorthDay("2026-11-03", won);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const score = await screen.findByTestId("today-further-north-month");
    expect(score).toHaveTextContent("This month: you 2, Atlas 1");
    expect(screen.queryByTestId("today-odd-one-out-month")).toBeNull();
  });

  it("names the game Atlas beats you at most this month, linked to win it back", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" as const };
    rememberNorthDay("2026-11-01", won);
    rememberOddDay("2026-11-01", lost);
    rememberOddDay("2026-11-02", lost);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const line = await screen.findByTestId("full-day-month-worst-game");
    expect(line).toHaveTextContent("Atlas's best game against you: Odd one out, 2 wins.");
    expect(screen.getByTestId("full-day-month-worst-game-link")).toHaveAttribute(
      "href",
      "/odd-one-out/daily",
    );
  });

  it("names no game of Atlas's in a month it has won none", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    rememberNorthDay("2026-11-01", won);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByTestId("full-day-month-best-game");
    expect(screen.queryByTestId("full-day-month-worst-game")).toBeNull();
  });

  it("names the games Atlas beat you at on a tapped day", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" as const };
    rememberNorthDay("2026-11-01", won);
    rememberOddDay("2026-11-01", lost);
    rememberNorthDay("2026-11-02", won);
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    fireEvent.click(await screen.findByRole("button", { name: /^November 1: / }));
    expect(screen.getByTestId("full-day-losses")).toHaveTextContent(
      "Atlas beat you at: Odd one out",
    );
    fireEvent.click(screen.getByRole("button", { name: /^November 2: / }));
    expect(screen.queryByTestId("full-day-losses")).toBeNull();
  });

  it("names the month's longest run against Atlas, and a tap opens its first day", async () => {
    const won = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" as const };
    rememberNorthDay("2026-11-01", won);
    rememberNorthDay("2026-11-02", won);
    rememberNorthDay("2026-11-03", lost);
    render(<Today deckIds={IDS} now={at("2026-11-04T12:00:00Z")} />);
    const first = await screen.findByTestId("full-day-atlas-best-run-day");
    expect(screen.getByTestId("full-day-atlas-best-run")).toHaveTextContent(
      "Longest run this month: 2 days taken from Atlas, from November 1.",
    );
    fireEvent.click(first);
    expect(screen.getByTestId("full-day-picked")).toHaveTextContent(/^November 1: /);
    expect(first).toHaveAttribute("aria-pressed", "true");
  });

  it("says when Atlas took the last days in a row, until today is taken back", async () => {
    const lost = { streak: 1, atlasRight: 2, atlasPlayed: 2, ended: "miss" as const };
    rememberNorthDay("2026-11-01", lost);
    rememberNorthDay("2026-11-02", lost);
    const before = render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    expect(await screen.findByTestId("full-day-atlas-run")).toHaveTextContent(
      "Atlas has taken 2 days in a row. Take today back.",
    );
    before.unmount();
    rememberNorthDay("2026-11-03", { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByTestId("full-day-month-atlas");
    expect(screen.queryByTestId("full-day-atlas-run")).toBeNull();
  });

  it("says on the month's last day what today decides against Atlas", async () => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberNorthDay("2026-11-28", { ...run, atlasRight: 1, atlasPlayed: 3 });
    const before = render(<Today deckIds={IDS} now={at("2026-11-29T12:00:00Z")} />);
    await screen.findByTestId("full-day-month-atlas");
    expect(screen.queryByTestId("full-day-month-last-day")).toBeNull();
    before.unmount();
    render(<Today deckIds={IDS} now={at("2026-11-30T12:00:00Z")} />);
    expect(await screen.findByTestId("full-day-month-last-day")).toHaveTextContent(
      "Last day of November: keep Atlas from taking it and the month is yours.",
    );
  });

  it("names the month's best day against Atlas, and a tap on it opens that day", async () => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberNorthDay("2026-11-02", { ...run, atlasRight: 1, atlasPlayed: 3 });
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const best = await screen.findByTestId("full-day-month-best");
    expect(screen.getByTestId("full-day-month-atlas")).toHaveTextContent(
      "Against Atlas: you took 1 day, Atlas took 0. You lead by 1. Best day: November 2.",
    );
    expect(screen.getByTestId("full-day-picked")).toHaveTextContent("");
    fireEvent.click(best);
    expect(screen.getByTestId("full-day-picked")).toHaveTextContent(/^November 2: /);
    expect(best).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^November 2: / })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("says how last month ended in a new month's first week, and not after it", async () => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    rememberNorthDay("2026-11-29", run);
    rememberNorthDay("2026-11-30", run);
    rememberOddDay("2026-11-30", run);
    const early = render(<Today deckIds={IDS} now={at("2026-12-02T12:00:00Z")} />);
    expect(await screen.findByTestId("full-day-last-month")).toHaveTextContent(
      "November: no full days, 3 games finished.",
    );
    early.unmount();
    render(<Today deckIds={IDS} now={at("2026-12-08T12:00:00Z")} />);
    await screen.findByRole("button", { name: /^Today: 0 of \d+ finished$/ });
    expect(screen.queryByTestId("full-day-last-month")).toBeNull();
  });

  it("says how last month went against Atlas beside how it ended", async () => {
    const run = { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: "miss" as const };
    // Odd one out alone can't be called, so last month has nothing against Atlas yet.
    rememberOddDay("2026-11-28", run);
    const before = render(<Today deckIds={IDS} now={at("2026-12-02T12:00:00Z")} />);
    await screen.findByTestId("full-day-last-month");
    expect(screen.queryByTestId("full-day-last-month-atlas")).toBeNull();
    before.unmount();
    rememberNorthDay("2026-11-29", { ...run, atlasRight: 1, atlasPlayed: 3 });
    render(<Today deckIds={IDS} now={at("2026-12-02T12:00:00Z")} />);
    expect(await screen.findByTestId("full-day-last-month")).toHaveTextContent(
      "November: no full days, 2 games finished. You took 1 day from Atlas, Atlas took 0.",
    );
  });

  it("counts last month's days the games have forgotten, from the days Today kept", async () => {
    const run = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    rememberNorthDay("2026-11-02", run);
    rememberOddDay("2026-11-03", run);
    // A visit while the games still keep November's first days copies them into the ledger.
    const kept = render(<Today deckIds={IDS} now={at("2026-11-05T12:00:00Z")} />);
    await screen.findByTestId("full-day-month");
    kept.unmount();
    // By December 6 the games keep only the days from November 7, but the ledger has the rest.
    render(<Today deckIds={IDS} now={at("2026-12-06T12:00:00Z")} />);
    expect(await screen.findByTestId("full-day-last-month")).toHaveTextContent(
      "November: no full days, 2 games finished. You took 2 days from Atlas, Atlas took 0.",
    );
    expect(screen.getByText(/^Your best game against Atlas in November: /)).toHaveTextContent(
      "Your best game against Atlas in November: Further North, 1 win.",
    );
  });

  it("says how last year went in a new year's first week, from the days Today kept", async () => {
    const run = { streak: 2, atlasRight: 1, atlasPlayed: 3, ended: "miss" as const };
    rememberNorthDay("2026-11-02", run);
    rememberNorthDay("2026-12-30", run);
    rememberOddDay("2026-12-30", run);
    const kept = render(<Today deckIds={IDS} now={at("2026-11-05T12:00:00Z")} />);
    await screen.findByTestId("full-day-month");
    kept.unmount();
    // November 2 is long gone from the games by January, but the ledger keeps it.
    const early = render(<Today deckIds={IDS} now={at("2027-01-03T12:00:00Z")} />);
    expect(await screen.findByTestId("full-day-last-year")).toHaveTextContent(
      "2026: no full days, 3 games finished. You took 2 days from Atlas, Atlas took 0.",
    );
    early.unmount();
    render(<Today deckIds={IDS} now={at("2027-01-08T12:00:00Z")} />);
    await screen.findByRole("button", { name: /^Today: 0 of \d+ finished$/ });
    expect(screen.queryByTestId("full-day-last-year")).toBeNull();
  });

  it("says nothing of the month before a game is finished in it", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    await screen.findByRole("button", { name: "Today: 0 of 7 finished" });
    expect(screen.queryByTestId("full-day-month")).toBeNull();
  });

  it("steps between days with the arrow keys, saying each one as a tap does", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const today = await screen.findByRole("button", { name: "Today: 0 of 7 finished" });
    const said = screen.getByTestId("full-day-picked");
    today.focus();

    fireEvent.keyDown(today, { key: "ArrowLeft" });
    const monday = screen.getByTestId("day-2026-11-02");
    expect(monday).toHaveFocus();
    expect(monday).toHaveAttribute("aria-pressed", "true");
    expect(said).toHaveTextContent("November 2: 0 of 7 finished");

    // A week up, then back down to the same weekday.
    fireEvent.keyDown(monday, { key: "ArrowUp" });
    expect(screen.getByTestId("day-2026-10-26")).toHaveFocus();
    expect(said).toHaveTextContent(/^October 26:/);
    fireEvent.keyDown(screen.getByTestId("day-2026-10-26"), { key: "ArrowDown" });
    expect(monday).toHaveFocus();

    // Today is the last day: there is nothing to its right, or below it.
    fireEvent.keyDown(monday, { key: "ArrowRight" });
    expect(today).toHaveFocus();
    fireEvent.keyDown(today, { key: "ArrowRight" });
    fireEvent.keyDown(today, { key: "ArrowDown" });
    expect(today).toHaveFocus();
    expect(said).toHaveTextContent("Today: 0 of 7 finished");
  });

  it("jumps to the first day shown with Home and back to today with End", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const today = await screen.findByRole("button", { name: "Today: 0 of 7 finished" });
    const said = screen.getByTestId("full-day-picked");
    // Four weeks from Monday, so the first day shown is Monday, October 12.
    const first = screen.getByTestId("day-2026-10-12");
    today.focus();

    fireEvent.keyDown(today, { key: "Home" });
    expect(first).toHaveFocus();
    expect(first).toHaveAttribute("aria-pressed", "true");
    expect(said).toHaveTextContent("October 12: 0 of 7 finished");

    fireEvent.keyDown(first, { key: "End" });
    expect(today).toHaveFocus();
    expect(said).toHaveTextContent("Today: 0 of 7 finished");
  });

  it("moves on to the new day's deal when the clock passes midnight UTC", async () => {
    vi.useFakeTimers();
    rememberNorthDay("2026-11-03", { streak: 4, atlasRight: 0, atlasPlayed: 0, ended: "miss" });
    let time = "2026-11-03T23:59:50Z";
    render(<Today deckIds={IDS} now={() => new Date(time)} />);
    await act(async () => {});
    expect(screen.getByTestId("today-further-north")).toHaveAttribute("data-status", "done");

    time = "2026-11-04T00:00:20Z";
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByTestId("today-further-north")).toHaveAttribute("data-status", "new");
    expect(screen.getByText("Wednesday, November 4")).toBeVisible();
  });

  it("reads the day again when the page comes back into view", async () => {
    render(<Today deckIds={IDS} now={at("2026-11-03T12:00:00Z")} />);
    const card = await screen.findByTestId("today-further-north");
    expect(card).toHaveAttribute("data-status", "new");

    rememberNorthDay("2026-11-03", { streak: 2, atlasRight: 0, atlasPlayed: 0, ended: null });
    act(() => {
      window.dispatchEvent(new Event("pageshow"));
    });
    expect(screen.getByTestId("today-further-north")).toHaveAttribute("data-status", "going");
    expect(screen.getByTestId("today-further-north")).toHaveTextContent("2 pairs in a row so far");
  });

  it("gathers the three compass games from the first day all three are dealt", async () => {
    const { unmount } = render(<Today deckIds={IDS} now={at("2026-12-13T12:00:00Z")} />);
    await screen.findByTestId("today-east-or-west");
    expect(screen.queryByTestId("compass-day")).toBeNull();
    unmount();

    // One run over, one under way, one to play.
    rememberHemiDay("2026-12-14", [{ id: "h", picked: "north", lat: -33, atlasLat: -30 }], 40);
    rememberEwDay("2026-12-14", [{ id: "w", picked: "west", lng: -74, atlasLng: -70 }], 40);
    render(<Today deckIds={IDS} now={at("2026-12-14T12:00:00Z")} />);
    const card = await screen.findByRole("region", { name: "The compass" });
    const tiles = within(within(card).getByRole("list")).getAllByRole("link");
    expect(tiles.map((a) => [a.getAttribute("href"), a.dataset.status])).toEqual([
      ["/north-or-south/daily", "done"],
      ["/east-or-west/daily", "going"],
      ["/four-corners/daily", "new"],
    ]);
    expect(tiles[0]).toHaveTextContent("North or south?0 in a row");
    expect(tiles[1]).toHaveTextContent("East or west?1 in a row so far");
    expect(tiles[2]).toHaveTextContent("Four cornersTo play");
    expect(card).toHaveTextContent("2 left to finish.");
    // The run under way comes before the one not started.
    const start = within(card).getByRole("link", { name: "Carry on: East or west?" });
    expect(start).toHaveAttribute("href", "/east-or-west/daily");
    expect(within(card).queryByRole("button", { name: "Share the compass" })).toBeNull();
  });

  it("names the compass game to play first, then the next once one has ended", async () => {
    const now = at("2026-12-14T12:00:00Z");
    const { unmount } = render(<Today deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("compass-day-start")).toHaveTextContent(
      "Start: North or south?",
    );
    unmount();
    rememberHemiDay("2026-12-14", [{ id: "h", picked: "north", lat: -33, atlasLat: -30 }], 40);
    render(<Today deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("compass-day-start")).toHaveTextContent("Next: East or west?");
  });

  it("says who took the compass and shares the three runs once all have ended", async () => {
    const day = "2026-12-14";
    const place = { lat: -33, lng: 151 };
    rememberHemiDay(
      day,
      [
        { id: "h0", picked: "north", lat: 48, atlasLat: -3 },
        { id: "h1", picked: "north", lat: -33, atlasLat: 4 },
      ],
      40,
    );
    rememberEwDay(day, [{ id: "w0", picked: "east", lng: -74, atlasLng: -70 }], 40);
    rememberFcDay(day, [{ id: "c0", picked: "se", ...place, atlas: { lat: 41, lng: 2 } }], 1);
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<Today deckIds={IDS} now={at(`${day}T12:00:00Z`)} />);

    expect(await screen.findByTestId("compass-day-line")).toHaveTextContent(
      "You took the compass from Atlas, 2–1.",
    );
    expect(screen.queryByTestId("compass-day-start")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Share the compass" }));
    });
    expect(writeText.mock.calls[0]).toEqual([
      expect.stringContaining(
        "Whereabout · The compass · 2026-12-14\n🌐 1 · 🧭 0 · ➕ 1 in a row\n🤖 You took the compass from Atlas, 2–1\n",
      ),
    ]);
  });

  it("looks back over the compass week once an earlier day has been played", async () => {
    const now = at("2026-12-16T12:00:00Z");
    const miss = [{ id: "h", picked: "north" as const, lat: -33, atlasLat: -30 }];
    rememberHemiDay("2026-12-16", miss, 40);
    const { unmount } = render(<Today deckIds={IDS} now={now} />);
    await screen.findByTestId("compass-day");
    expect(screen.queryByTestId("compass-week")).toBeNull();
    unmount();

    // Monday: all three missed at once, where Atlas called two of them right.
    const day = "2026-12-14";
    rememberHemiDay(day, miss, 40);
    rememberEwDay(day, [{ id: "w", picked: "east", lng: -74, atlasLng: -70 }], 40);
    const atlas = { lat: 41, lng: 3 };
    rememberFcDay(day, [{ id: "c", picked: "se", lat: 40.7, lng: -74, atlas }], 40);
    render(<Today deckIds={IDS} now={now} />);
    const week = await screen.findByRole("list", { name: "Last seven days" });
    expect(
      within(week)
        .getAllByRole("listitem")
        .map((li) => [li.getAttribute("aria-label"), li.textContent]),
    ).toEqual([
      ["Monday: Atlas took the compass, 2–0, 1 level", "MonAtlas"],
      ["Tuesday: not played", "Tue–"],
      ["Today: 1 of 3 finished", "Wed1/3"],
    ]);
    expect(screen.getByTestId("compass-week-line")).toHaveTextContent(
      "Days taken: You 0, Atlas 1.",
    );
  });

  it("counts the days in a row with all three compass games finished, and shares them", async () => {
    const play = (day: string) => {
      rememberHemiDay(day, [{ id: "h", picked: "north", lat: -33, atlasLat: -30 }], 40);
      rememberEwDay(day, [{ id: "w", picked: "east", lng: -74, atlasLng: -70 }], 40);
      const atlas = { lat: 41, lng: 3 };
      rememberFcDay(day, [{ id: "c", picked: "se", lat: 40.7, lng: -74, atlas }], 40);
    };
    const now = at("2026-12-16T12:00:00Z");
    play("2026-12-14");
    const { unmount } = render(<Today deckIds={IDS} now={now} />);
    await screen.findByTestId("compass-week");
    expect(screen.queryByTestId("compass-day-run")).toBeNull();
    unmount();

    play("2026-12-15");
    // Two days on, Wednesday went by unplayed: the week says what that ended.
    const later = render(<Today deckIds={IDS} now={at("2026-12-17T12:00:00Z")} />);
    expect(await screen.findByTestId("compass-week-broke")).toHaveTextContent(
      "Wednesday went unplayed and ended a run of 2 days.",
    );
    expect(screen.getByTestId("compass-week-2026-12-16")).toHaveAccessibleName(
      "Wednesday: not played, ended a run of 2 days",
    );
    later.unmount();

    const second = render(<Today deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("compass-day-run")).toHaveTextContent(
      "All three finished 2 days in a row. Finish today's to make it 3.",
    );
    expect(screen.queryByTestId("compass-week-broke")).toBeNull();
    second.unmount();

    play("2026-12-16");
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<Today deckIds={IDS} now={now} />);
    expect(await screen.findByTestId("compass-day-run")).toHaveTextContent(
      /^All three finished 3 days in a row\.$/,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Share the compass" }));
    });
    expect(writeText.mock.calls[0]).toEqual([
      expect.stringContaining("\n🔥 All three finished 3 days in a row\n"),
    ]);
  });
});
