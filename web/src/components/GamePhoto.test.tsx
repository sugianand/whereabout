import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import GamePhoto, { RetryImage } from "./GamePhoto";

const photo = (id: string) => ({
  id,
  imageUrl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${id}.jpg/1280px-${id}.jpg`,
});

describe("GamePhoto", () => {
  it("says which photo didn't load, and asks for it afresh on Try again", () => {
    render(<GamePhoto photo={photo("a")} sizes="50vw" alt="Photo 2" />);
    const first = screen.getByAltText("Photo 2");
    fireEvent.error(first);

    expect(screen.getByRole("alert")).toHaveTextContent("Photo 2 didn't load");
    expect(screen.queryByAltText("Photo 2")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Try again: photo 2" }));
    const second = screen.getByAltText("Photo 2");
    expect(second).not.toBe(first);
    expect(second).toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("tries again by itself when the connection is back, without taking the focus", () => {
    render(<GamePhoto photo={photo("a")} sizes="50vw" alt="Photo 1: you stand here" name="Photo 1" />);
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("alert")).toHaveTextContent("Photo 1 didn't load");

    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByRole("img")).not.toHaveFocus();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps a press on Try again from starting a swipe of the frame around it", () => {
    const onPointerDown = vi.fn();
    render(
      <div onPointerDown={onPointerDown}>
        <GamePhoto photo={photo("a")} sizes="100vw" alt="The photo" />
      </div>,
    );
    fireEvent.error(screen.getByRole("img"));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Try again: the photo" }));
    expect(onPointerDown).not.toHaveBeenCalled();
  });

  it("leaves a photo that arrived alone when the connection comes back", () => {
    render(<GamePhoto photo={photo("a")} sizes="50vw" alt="Photo 1" />);
    const img = screen.getByRole("img");
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByRole("img")).toBe(img);
  });

  it("starts the next photo dealt to its frame clean", () => {
    const { rerender } = render(<GamePhoto photo={photo("a")} sizes="50vw" alt="Photo 1" />);
    fireEvent.error(screen.getByRole("img"));
    rerender(<GamePhoto photo={photo("b")} sizes="50vw" alt="Photo 1" />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("img")).toHaveAttribute("src", expect.stringContaining("b.jpg"));
  });
});

describe("RetryImage", () => {
  it("keeps the caller's crop through a retry, and says when the photo has loaded", () => {
    const onLoad = vi.fn();
    render(
      <RetryImage
        name="The photo"
        src="https://c/a.jpg"
        alt="A close-up"
        className="max-w-none"
        style={{ transform: "scale(3)" }}
        onLoad={onLoad}
      />,
    );
    fireEvent.error(screen.getByRole("img"));
    expect(screen.getByRole("alert")).toHaveTextContent("The photo didn't load");
    expect(onLoad).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Try again: the photo" }));
    const img = screen.getByAltText("A close-up");
    expect(img).toHaveFocus();
    expect(img).toHaveClass("max-w-none");
    expect(img).toHaveStyle({ transform: "scale(3)" });
    fireEvent.load(img);
    expect(onLoad).toHaveBeenCalledTimes(1);
  });
});
