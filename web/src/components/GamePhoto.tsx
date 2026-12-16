"use client";

import { useEffect, useRef, useState } from "react";

import { sources } from "@/lib/photoSources";

type GamePhotoProps = {
  photo: { id: string; imageUrl: string; width?: number };
  /** The `sizes` for its frame, so the browser picks a source that wide. */
  sizes: string;
  alt: string;
  /** What the notice calls it when it doesn't load, where that isn't the alt text ("Photo 2"). */
  name?: string;
};

/**
 * A quick game's photo, filling the frame it sits in (which must be positioned). One that doesn't
 * load says so in the middle of its frame and can be tried again there, over whatever button
 * covers the photo; it also tries itself again when the connection comes back.
 */
export default function GamePhoto(props: GamePhotoProps) {
  // Keyed by photo so a failure never carries over to the next one dealt to the same frame.
  return <GamePhotoInner key={props.photo.id} {...props} />;
}

function GamePhotoInner({ photo, sizes, alt, name = alt }: GamePhotoProps) {
  const { src, srcSet } = sources(photo);
  const [failed, setFailed] = useState(false);
  // Counts the tries: a new one mounts a new <img>, so the browser asks again.
  const [attempt, setAttempt] = useState(0);
  const imgRef = useRef<HTMLImageElement>(null);
  const refocus = useRef(false);

  function retry() {
    setFailed(false);
    setAttempt((n) => n + 1);
  }

  useEffect(() => {
    if (!failed) return;
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [failed]);

  // "Try again" goes away as it is pressed: hand its focus to the photo, not to the page's top.
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    imgRef.current?.focus({ preventScroll: true });
  }, [attempt]);

  if (failed) {
    return (
      <div
        data-photo-failed
        className="pointer-events-none absolute inset-0 z-10 flex flex-wrap content-center items-center justify-center gap-1.5"
      >
        <p
          role="alert"
          className="rounded-full bg-ocean-deep/85 px-2.5 py-0.5 text-xs text-chalk md:text-sm"
        >
          {/* The frame's own number says which photo to the eye, and small frames need the room. */}
          <span className="sr-only">{name} didn&apos;t load</span>
          <span aria-hidden="true">Didn&apos;t load</span>
        </p>
        <button
          type="button"
          // In a frame that can be swiped (Left or right?), a press here doesn't start a swipe.
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            refocus.current = true;
            retry();
          }}
          aria-label={`Try again: ${name.toLowerCase()}`}
          className="pointer-events-auto rounded-full border border-chalk/40 bg-ocean-deep/85 px-4 py-1 text-sm font-semibold text-chalk transition hover:border-chalk"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    // Wikimedia thumbnails, already sized; next/image can't optimise a static export.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={attempt}
      ref={imgRef}
      src={src}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      tabIndex={-1}
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className="absolute inset-0 h-full w-full select-none object-cover outline-none"
    />
  );
}
