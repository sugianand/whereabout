"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

import {
  NO_BESTS,
  bestLine,
  loadQuickBests,
  type QuickBests,
  type QuickMode,
} from "@/lib/game/quickBests";

type QuickGamesProps = {
  /** Start a Blitz game; omitted (the API backend plays untimed), Blitz isn't offered. */
  onPlayBlitz?: () => void;
  /** Where Country Streak opens; omitted when the deck has no photos it can deal. */
  streakHref?: string;
  /** The best Blitz just set or kept, when the game on the summary was a Blitz. */
  blitzBest?: number;
  /**
   * Where Blitz opens when this screen can't start one itself (`/?blitz` from another mode's
   * page); `onPlayBlitz` wins when both are given.
   */
  blitzHref?: string;
  /** The mode being played on this screen: its card says so and isn't a link to itself. */
  current?: QuickMode;
  /**
   * Called when Blitz's button is picked, so a menu holding the cards can close; a link card
   * leaves the page instead, which closes it.
   */
  onPicked?: () => void;
  /** Tighter cards with the heading left to the caller, for the Games menu. */
  compact?: boolean;
};

const BLURBS: Record<QuickMode, { name: string; blurb: string }> = {
  blitz: {
    name: "Blitz",
    blurb: "Five photos, 30 seconds each: your pin goes in when time runs out.",
  },
  streak: {
    name: "Country Streak",
    blurb: "Name the country each photo was taken in, one after another, until your first miss.",
  },
  survival: {
    name: "Survival",
    blurb:
      "One photo after another until your misses empty a 5,000-point health bar. A pin within 25 km heals.",
  },
  "further-north": {
    name: "Further North",
    blurb:
      "Two photos, one question: which was taken further north? Call pairs until your first miss, and see if Atlas would have got them.",
  },
  "odd-one-out": {
    name: "Odd one out",
    blurb:
      "Four photos, three from one continent: tap the one from somewhere else, until your first miss.",
  },
  "how-far": {
    name: "How far apart?",
    blurb:
      "Two photos and a slider: set how far apart they were taken. Five pairs, scored by how many times off you were, against Atlas.",
  },
  "which-way": {
    name: "Which way?",
    blurb:
      "Two photos, eight compass points: which way would you set off from the first to reach the second? Travel on until your first miss.",
  },
  "hot-cold": {
    name: "Hot and cold",
    blurb:
      "One photo, three pins to find its country: every miss says how far off you were and which way to head. Five photos against Atlas's single pin.",
  },
  bullseye: {
    name: "Bullseye",
    blurb:
      "Pin each photo and bet a ring around your pin: the tighter the ring, the more it pays, but only if the photo is inside. Five photos against Atlas's own bets.",
  },
  "think-like-atlas": {
    name: "Think like Atlas",
    blurb:
      "Atlas got these photos wrong: pin where it guessed, not where they were taken. Five photos, against what a pin on the right place would score.",
  },
  "spot-the-clue": {
    name: "Spot the clue",
    blurb:
      "Atlas names a country: tap the part of the photo you think told it most, then see Atlas's own map of where it looked. Five photos.",
  },
  "trust-atlas": {
    name: "Trust Atlas?",
    blurb:
      "Atlas names a country and says how sure it is: call whether it got it right. Ten photos, against Atlas's own sureness.",
  },
  hedge: {
    name: "Hedge your bets",
    blurb:
      "Four countries and ten chips: spread them the way you rate the odds, scored by a rule that pays an honest hedge. Five photos against Atlas's own probabilities.",
  },
  "match-up": {
    name: "Match up",
    blurb:
      "Five photos from one continent and the five places they were taken: pair them up. Three boards, against Atlas pairing them by its own pins.",
  },
  "fooled-atlas": {
    name: "Which fooled Atlas?",
    blurb:
      "Two photos: pick the one Atlas placed further from home. Keep going until your first miss, against Atlas's own sureness.",
  },
  "push-your-luck": {
    name: "Push your luck",
    blurb:
      "Name the continent, then bank it or go on to the country, then to a pin. Each step pays more, a wrong one loses the pot. Five photos against Atlas betting on its own sureness.",
  },
  "second-opinion": {
    name: "Second opinion",
    blurb:
      "Atlas pins first and says how sure it was: keep its pin, or move yours to where you think the photo really is. Five photos, your pins against Atlas's.",
  },
  "same-country": {
    name: "Same country?",
    blurb:
      "Two photos: one country, or two from the same continent? Eight quick calls against Atlas's own reads of the photos.",
  },
  "find-country": {
    name: "Find the country",
    blurb:
      "One country named, four photos from its continent: tap the one taken there. Eight rounds against Atlas's own reads of the photos.",
  },
  "next-door": {
    name: "Next door",
    blurb:
      "One photo and three more: tap the one taken nearest to it. Eight rounds against Atlas's own pins.",
  },
  "to-the-sea": {
    name: "How far to the sea?",
    blurb:
      "One photo and four bands, from the coast to far inland: how far is it from the sea? Six photos against Atlas's own pins.",
  },
  equator: {
    name: "How far from the equator?",
    blurb:
      "One photo and four bands of latitude, from the tropics to the high latitudes: how far from the equator was it taken? Six photos against Atlas's own pins.",
  },
  "four-corners": {
    name: "Four corners",
    blurb:
      "One photo, four answers: north-west, north-east, south-west or south-east of where the equator meets Greenwich? Call photos until your first miss, against Atlas's own pins.",
  },
  "east-or-west": {
    name: "East or west?",
    blurb:
      "One photo, two answers: was it taken east or west of Greenwich? Call photos until your first miss, against Atlas's own pins.",
  },
  "north-or-south": {
    name: "North or south?",
    blurb:
      "One photo, two answers: was it taken north or south of the equator? Call photos until your first miss, against Atlas's own pins.",
  },
  "photo-by-photo": {
    name: "Photo by photo",
    blurb:
      "One country, up to four of its photos: name it after the first for 4 points, or see another for one less. Five countries against Atlas pooling its reads.",
  },
  "name-country": {
    name: "Name the country",
    blurb:
      "One photo, four countries from the same continent: tap the right one, and keep going until your first miss. Atlas picks too.",
  },
  "line-up": {
    name: "Line them up",
    blurb:
      "Four photos to put in order from west to east, by drag or by tap. Five rows against the order of Atlas's own pins.",
  },
  "close-up": {
    name: "Close-up",
    blurb:
      "A tight crop of a photo and four country names: each wrong name zooms out and costs a point. Five photos against Atlas.",
  },
  "left-right": {
    name: "Left or right?",
    blurb:
      "One photo: do they drive on the left or the right where it was taken? Swipe or tap your call until your first miss, against Atlas's read of the road.",
  },
  "which-climate": {
    name: "Which climate?",
    blurb:
      "One photo and the five Köppen climates: tropical, arid, temperate, continental or polar? Five photos against Atlas's read of the climate.",
  },
  "clue-mix": {
    name: "Clue mix",
    blurb:
      "Each photo asks a different clue in turn: the side of the road, the climate, the continent, then the ground. Read them right until your first miss, against Atlas's reads.",
  },
  "on-the-ground": {
    name: "What's on the ground?",
    blurb:
      "One photo and five land covers: built-up, trees, grassland, water or bare ground? Five photos against Atlas's read of the scene.",
  },
};

const CARD =
  "block w-full rounded-2xl border border-flare/40 p-5 text-left transition hover:border-flare hover:bg-flare/5";
const COMPACT_CARD =
  "block w-full rounded-xl border border-flare/40 px-4 py-3 text-left transition hover:border-flare hover:bg-flare/5";
const CURRENT_CARD =
  "block w-full rounded-xl border border-chalk/30 bg-chalk/5 px-4 py-3 text-left";

function CardBody({
  mode,
  best,
  compact = false,
  current = false,
}: {
  mode: QuickMode;
  best: string | null;
  compact?: boolean;
  current?: boolean;
}) {
  const { name, blurb } = BLURBS[mode];
  return (
    <>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span
          className={`font-sign font-bold ${compact ? "text-xl" : "text-2xl"} ${current ? "text-chalk" : "text-flare"}`}
        >
          {name}
          {current && (
            <span className="ml-2 align-middle font-sans text-xs font-semibold text-chalk-dim">
              Playing now
            </span>
          )}
        </span>
        <span
          data-testid={`best-${mode}`}
          className={`tabular text-sm ${best ? "font-semibold text-gold" : "text-chalk-dim"}`}
        >
          {best ?? "No best yet"}
        </span>
      </span>
      <span className={`mt-1 block text-chalk-dim ${compact ? "text-sm" : ""}`}>{blurb}</span>
    </>
  );
}

/**
 * The quick modes, each with its best kept in this browser beside its name, so a player sees
 * what to beat before opening one (src/lib/game/quickBests.ts). The bests are read after
 * hydration: the static page is built with none, and storage only exists in the browser.
 */
/** The three compass games, set under one Compass heading in the list. */
export const COMPASS_MODES = ["north-or-south", "east-or-west", "four-corners"] as const;

export default function QuickGames({
  onPlayBlitz,
  streakHref,
  blitzBest,
  blitzHref,
  current,
  onPicked,
  compact = false,
}: QuickGamesProps) {
  const [bests, setBests] = useState<QuickBests>(NO_BESTS);
  useEffect(() => {
    const id = requestAnimationFrame(() => setBests(loadQuickBests()));
    return () => cancelAnimationFrame(id);
  }, []);
  const shown = blitzBest === undefined ? bests : { ...bests, blitz: blitzBest };
  const cardClass = compact ? COMPACT_CARD : CARD;
  const compassId = useId();

  // Each mode's card: the one being played reads "Playing now" and goes nowhere; the others
  // are a link, or Blitz's button, which also tells a holding menu to close.
  const card = (mode: QuickMode, href: string | undefined, onClick?: () => void) => {
    const body = (
      <CardBody
        mode={mode}
        best={bestLine(mode, shown)}
        compact={compact}
        current={mode === current}
      />
    );
    if (mode === current) {
      return (
        <div className={CURRENT_CARD} aria-current="page">
          {body}
        </div>
      );
    }
    if (onClick) {
      return (
        <button
          type="button"
          onClick={() => {
            onPicked?.();
            onClick();
          }}
          className={cardClass}
        >
          {body}
        </button>
      );
    }
    return (
      <Link href={href!} className={cardClass}>
        {body}
      </Link>
    );
  };

  // The compass games sit together under their own heading, one level below the list's.
  const CompassHeading = compact ? "h4" : "h3";
  const offerBlitz = current === "blitz" || !!onPlayBlitz || !!blitzHref;
  const offerStreak = current === "streak" || !!streakHref;
  const list = (
    <ul className={compact ? "space-y-2" : "mt-3 space-y-4"}>
      {offerBlitz && <li>{card("blitz", blitzHref, onPlayBlitz)}</li>}
      {offerStreak && <li>{card("streak", streakHref)}</li>}
      {(
        [
          "survival",
          "further-north",
          "odd-one-out",
          "how-far",
          "which-way",
          "hot-cold",
          "bullseye",
          "think-like-atlas",
          "spot-the-clue",
          "trust-atlas",
          "hedge",
          "fooled-atlas",
          "match-up",
          "photo-by-photo",
          "push-your-luck",
          "second-opinion",
          "same-country",
          "find-country",
          "next-door",
          "to-the-sea",
          "equator",
        ] as const
      ).map((mode) => (
        <li key={mode}>{card(mode, `/${mode}`)}</li>
      ))}
      <li data-testid="quick-compass">
        <CompassHeading id={compassId} className="text-sm font-semibold text-gold">
          Compass
        </CompassHeading>
        <p className="text-xs text-chalk-dim">Which side of the equator and Greenwich?</p>
        <ul aria-labelledby={compassId} className={compact ? "mt-2 space-y-2" : "mt-2 space-y-4"}>
          {COMPASS_MODES.map((mode) => (
            <li key={mode}>{card(mode, `/${mode}`)}</li>
          ))}
        </ul>
      </li>
      {(
        [
          "name-country",
          "line-up",
          "close-up",
          "left-right",
          "which-climate",
          "clue-mix",
          "on-the-ground",
        ] as const
      ).map((mode) => (
        <li key={mode}>{card(mode, `/${mode}`)}</li>
      ))}
    </ul>
  );

  if (compact) return list;
  return (
    <section aria-labelledby="quick-games" className="mt-10">
      <h2 id="quick-games" className="font-sign text-xl font-bold">
        Quick games
      </h2>
      {list}
    </section>
  );
}
