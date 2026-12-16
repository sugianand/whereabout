import type { Metadata } from "next";
import Link from "next/link";

import BordersRead from "@/components/BordersRead";
import BullseyeCalibration from "@/components/BullseyeCalibration";
import FindMixUps from "@/components/FindMixUps";
import FooledRead from "@/components/FooledRead";
import CompassSense from "@/components/CompassSense";
import GamesMenu from "@/components/GamesMenu";
import HemiSense from "@/components/HemiSense";
import HedgeOdds from "@/components/HedgeOdds";
import HeadToHeadLog from "@/components/HeadToHeadLog";
import MatchMixUps from "@/components/MatchMixUps";
import MeridianSense from "@/components/MeridianSense";
import QuarterSense from "@/components/QuarterSense";
import LatSense from "@/components/LatSense";
import LuckStops from "@/components/LuckStops";
import MixUps from "@/components/MixUps";
import NextDoorSense from "@/components/NextDoorSense";
import OverruleRead from "@/components/OverruleRead";
import PbpCalls from "@/components/PbpCalls";
import PlayedMap from "@/components/PlayedMap";
import QuickRecord from "@/components/QuickRecord";
import SeaSense from "@/components/SeaSense";
import SpotRead from "@/components/SpotRead";
import ThinkRead from "@/components/ThinkRead";
import TrustRead from "@/components/TrustRead";
import { CONTINENTS } from "@/lib/continents";
import {
  bundledClimateGroups,
  bundledDeck,
  bundledGroundCovers,
  bundledPhotoCountries,
  bundledSea,
  bundledEquator,
} from "@/lib/game/bundled";
import { photosByClimate } from "@/lib/game/climateMixUps";
import { photosByCover } from "@/lib/game/groundMixUps";
import { photosByCountry } from "@/lib/game/nameMixUps";
import { streakRegions } from "@/lib/game/regions";
import { seaBandCounts } from "@/lib/game/seaSense";
import { latBandCounts } from "@/lib/game/latSense";

// The continents a Country Streak can be dealt on, for the mix-ups' practice links.
const streakable = ((r) => CONTINENTS.filter((c) => r[c]))(
  streakRegions(bundledDeck.regions, bundledDeck.streakIds),
);

export const metadata: Metadata = {
  title: "Your map — Whereabout",
  description:
    "Every photo you've played in Whereabout on one globe, coloured by how close your pin landed, with the countries you've seen and how you stand against Atlas in the quick games, how often you read the road and the climate right, the climates and ground you misread, the countries you mix up, how often your Bullseye rings hold against Atlas's, how well you read where Atlas looks in Spot the clue, how well you call Atlas's answers in Trust Atlas? beside its own sureness, how well you read which photo fooled Atlas by how far apart its misses were, how true your Hedge your bets chips run beside Atlas's own odds, the countries you mix up in Match up beside Atlas's pins, how near your pins land to Atlas's guesses in Think like Atlas, how early you call a country in Photo by photo beside Atlas's pooled calls, when going on paid in Push your luck beside Atlas, when moving Atlas's pin paid in Second opinion beside keeping it, how often you and Atlas tell neighbouring countries apart in Same country?, the countries you and Atlas mistake for one another in Find the country, how often you and Atlas find the nearest photo in Next door by how far away it was, how often you and Atlas call how far a photo is from the sea, with a practice game of the band you miss most, how often you and Atlas call how far from the equator a photo was taken, with its own practice game, and every friend's challenge you've answered. Kept only in your browser.",
};

export default function YourMapPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-10 sm:px-6 md:pt-16">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="font-sign text-3xl font-extrabold tracking-tight">
          Whereabout
        </Link>
        <GamesMenu screen="map" streakHref="/streak" />
      </div>
      <h1 className="mt-10 font-sign text-6xl font-extrabold leading-none tracking-tight sm:text-7xl">
        Your map
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-chalk-dim">
        Every photo you&apos;ve played, where it was really taken, marked by how close your pin
        landed. It stays in this browser and nowhere else.{" "}
        <Link href="/album" className="font-semibold text-sonar underline-offset-2 hover:underline">
          Your album →
        </Link>
      </p>
      {/* Only what the closest calls need: where records live, which photos are dealt, and
          the continents a game can be played on. */}
      <PlayedMap
        deck={{ version: bundledDeck.version, ids: bundledDeck.ids, regions: bundledDeck.regions }}
      />
      <MixUps streakable={streakable} photoCounts={photosByCountry(bundledPhotoCountries)} />
      <QuickRecord
        climateCounts={photosByClimate(bundledClimateGroups)}
        groundCounts={photosByCover(bundledGroundCovers)}
      />
      <BullseyeCalibration />
      <SpotRead />
      <TrustRead />
      <FooledRead />
      <HedgeOdds />
      <MatchMixUps />
      <ThinkRead />
      <PbpCalls />
      <LuckStops />
      <OverruleRead />
      <BordersRead />
      <FindMixUps />
      <NextDoorSense />
      <SeaSense counts={seaBandCounts(bundledSea)} />
      <LatSense counts={latBandCounts(bundledEquator)} />
      <CompassSense />
      <HemiSense />
      <MeridianSense />
      <QuarterSense />
      <HeadToHeadLog />
    </main>
  );
}
