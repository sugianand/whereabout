import type { Metadata } from "next";
import Link from "next/link";

import GamesMenu from "@/components/GamesMenu";

export const metadata: Metadata = {
  title: "Off the map — Whereabout",
  description: "There is no page at this address. Play a game of Whereabout instead.",
};

const PLACES = [
  {
    href: "/today",
    name: "Today",
    blurb: "Every daily game on one page, the same deal for everyone.",
  },
  { href: "/map", name: "Your map", blurb: "Where you've pinned, and how close you came." },
  { href: "/atlas", name: "How Atlas guesses", blurb: "The AI you play against, step by step." },
];

/**
 * An address with no page: a mistyped or cut-off link. The static export writes it to 404.html,
 * which the host serves at the address that was asked for, so every link here is from the root.
 */
export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="font-sign text-3xl font-extrabold tracking-tight">
          Whereabout
        </Link>
        <GamesMenu screen="not-found" streakHref="/streak" />
      </div>
      <h1 className="mt-8 font-sign text-6xl font-extrabold leading-none tracking-tight">
        Off the map
      </h1>
      <p className="mt-3 text-lg text-chalk-dim">
        There&apos;s no page at this address. If a link brought you here, part of it may have been
        cut off.
      </p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-full bg-flare px-5 py-3 font-semibold text-ocean-deep transition hover:brightness-110"
      >
        Play five rounds
      </Link>
      <ul className="mt-8 space-y-3" aria-label="Other places to go">
        {PLACES.map(({ href, name, blurb }) => (
          <li key={href}>
            <Link
              href={href}
              className="block rounded-2xl border border-graticule p-4 transition hover:border-chalk/50 sm:p-5"
            >
              <span className="block font-sign text-2xl font-bold">{name}</span>
              <span className="mt-1 block text-chalk-dim">{blurb}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
