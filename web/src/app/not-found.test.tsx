import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import NotFound from "./not-found";

afterEach(() => localStorage.clear());

describe("the page at a wrong address", () => {
  it("leads back to the game and to the pages worth knowing", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Off the map");
    expect(screen.getByRole("link", { name: "Play five rounds" })).toHaveAttribute("href", "/");
    const places = screen.getByRole("list", { name: "Other places to go" });
    expect(
      within(places)
        .getAllByRole("link")
        .map((a) => a.getAttribute("href")),
    ).toEqual(["/today", "/map", "/atlas"]);
  });

  it("opens every way to play from the Games button, with none marked as this page", () => {
    render(<NotFound />);
    fireEvent.click(screen.getByRole("button", { name: "Games" }));
    const sheet = screen.getByRole("dialog", { name: "Ways to play" });
    expect(sheet.querySelector("[aria-current]")).toBeNull();
    for (const [name, href] of [
      [/^Five rounds/, "/"],
      [/^Today/, "/today"],
      [/^Country Streak/, "/streak"],
    ] as const) {
      expect(within(sheet).getByRole("link", { name })).toHaveAttribute("href", href);
    }
  });
});
