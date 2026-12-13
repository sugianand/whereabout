/**
 * The catalog and Atlas's guesses as built into the site. Server-only: the home page passes the
 * deck (just ids) to the browser and the records are written out as static files, so these
 * JSON files never reach a client bundle (see ./deck.ts).
 */

import { mesh } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import land50m from "world-atlas/land-50m.json";

import atlasData from "@/data/atlas.json";
import catalog from "@/data/photos.json";
import { kmToSea, type Coastline } from "@/lib/seaDistance";

import { continentMap } from "./clueMix";
import { buildDeck, gameRecords } from "./deck";
import { eastWestMap } from "./eastWest";
import { equatorMap } from "./equator";
import { fourCornersMap } from "./fourCorners";
import { hemisphereMap } from "./hemisphere";
import { fooledIds } from "./fooledAtlas";
import { hedgeIds } from "./hedge";
import { matchCountries } from "./matchUp";
import { nameIds } from "./nameCountry";
import { nextDoorSets } from "./nextDoor";
import { groundMap } from "./onTheGround";
import { pbpCountries } from "./photoByPhoto";
import { luckIds } from "./pushLuck";
import { sameCountries } from "./sameCountry";
import { secondIds } from "./secondOpinion";
import { spotIds } from "./spotClue";
import { thinkIds } from "./thinkAtlas";
import { seaMap } from "./toTheSea";
import { trustIds } from "./trustAtlas";
import type { AtlasData, CatalogPhoto } from "./types";
import { climateMap } from "./whichClimate";

export const bundledRecords = gameRecords(catalog as CatalogPhoto[], atlasData as AtlasData);
export const bundledDeck = buildDeck(bundledRecords);
export const bundledById = new Map(bundledRecords.map((r) => [r.photo.id, r]));

/**
 * Each photo Name the country can deal, by its country: what a practice run of your mix-ups needs
 * to pick photos in the browser (`nameMixUps.ts`), a few bytes a photo.
 */
export const bundledPhotoCountries: Record<string, string> = Object.fromEntries(
  nameIds(bundledDeck.streakIds, bundledDeck.regions).map((id) => [
    id,
    bundledById.get(id)!.photo.country,
  ]),
);

/**
 * Each photo Left or right? can deal, by its country's driving side: what the browser needs to
 * deal an even run of left and right photos without fetching every record (`leftRight.ts`).
 */
export const bundledDrivingSides: Record<string, "left" | "right"> = Object.fromEntries(
  bundledRecords.flatMap((r) => (r.photo.drivingSide ? [[r.photo.id, r.photo.drivingSide]] : [])),
);

/**
 * Each photo Which climate? can deal, by its Köppen group: what the browser needs to deal an even
 * game across the five groups without fetching every record (`whichClimate.ts`).
 */
export const bundledClimateGroups = climateMap(bundledRecords.map((r) => r.photo));

/**
 * Each playable photo's continent, from its catalog country: with the driving sides and climate
 * groups above, what Clue mix needs to deal every clue evenly in the browser (`clueMix.ts`).
 */
export const bundledContinents = continentMap(bundledRecords.map((r) => r.photo));

/**
 * Each photo What's on the ground? can deal, by its WorldCover class: what the browser needs to
 * deal an even game across the five covers without fetching every record (`onTheGround.ts`).
 */
export const bundledGroundCovers = groundMap(bundledRecords.map((r) => r.photo));

/**
 * The photos Spot the clue can deal: those whose "where Atlas looked" map has a square that
 * mattered (`spotIds`). Ids only; each map arrives with its photo's record.
 */
export const bundledSpotIds = spotIds(bundledRecords);

/**
 * The photos Trust Atlas? can deal: those Atlas named a country for (`trustIds`). Ids only; each
 * answer arrives with its photo's record.
 */
export const bundledTrustIds = trustIds(bundledRecords);

/**
 * The photos Hedge your bets can deal: those Atlas weighed another country for (`hedgeIds`).
 * Ids only; the countries offered and Atlas's belief arrive with each photo's record.
 */
export const bundledHedgeIds = hedgeIds(bundledRecords);

/**
 * The photos Which fooled Atlas? can deal: those Atlas pinned (`fooledIds`). Ids only; how far
 * off Atlas was arrives with each photo's record, so the page never carries the answers.
 */
export const bundledFooledIds = fooledIds(bundledRecords);

/**
 * The photos Match up can deal, by their country: those Atlas pinned (`matchCountries`), so a
 * board can be five countries of one continent. Each photo's place and Atlas's pin arrive with
 * its record.
 */
export const bundledMatchCountries = matchCountries(bundledRecords);

/**
 * The photos Think like Atlas can deal: those Atlas pinned far from where they were taken
 * (`thinkIds`). Ids only; Atlas's pin and the real place arrive with each photo's record.
 */
export const bundledThinkIds = thinkIds(bundledRecords);

/**
 * The countries Photo by photo can deal, each with its photos Atlas guessed (`pbpCountries`).
 * Ids only; each photo, and Atlas's read of it, arrive with its record.
 */
export const bundledPbpCountries = pbpCountries(
  bundledRecords,
  bundledDeck.streakIds,
  bundledDeck.regions,
);

/**
 * The photos Push your luck can deal: those Name the country could deal that Atlas guessed
 * (`luckIds`). Ids only; the real place and Atlas's read arrive with each photo's record.
 */
export const bundledLuckIds = luckIds(bundledRecords, bundledDeck.streakIds, bundledDeck.regions);

/**
 * The photos Second opinion can deal: every one Atlas pinned (`secondIds`). Ids only; the real
 * place and Atlas's pin arrive with each photo's record.
 */
export const bundledSecondIds = secondIds(bundledRecords);

/**
 * The photos Same country? can deal, by their country: those Atlas named a country for
 * (`sameCountries`), so a pair can be dealt from one country or from two of one continent. The
 * place and Atlas's pick arrive with each photo's record.
 */
export const bundledSameCountries = sameCountries(bundledRecords);

/**
 * The rounds Next door can deal: for each photo Atlas pinned, a near neighbour and two photos
 * clearly further off, in id order (`nextDoorSets`). Ids only, so the page carries no answer;
 * where each photo was taken, and Atlas's pin, arrive with its record.
 */
export const bundledNextDoorSets = nextDoorSets(bundledRecords);

/**
 * Every coastline of Natural Earth's 1:50m land, for measuring how far photos are from the sea.
 * Server-only like the rest of this file, so the 0.5 MB of shapes never reach the browser.
 */
const coasts = (() => {
  const topology = land50m as unknown as Topology;
  return mesh(topology, topology.objects.land as GeometryCollection)
    .coordinates as unknown as Coastline[];
})();

/**
 * The photos How far to the sea? can deal, each with its distance to the sea and Atlas's pin's
 * (`seaMap`), measured here at build time; photos too near a band's edge are left out.
 */
export const bundledSea = seaMap(
  bundledRecords.map((r) => ({
    id: r.photo.id,
    km: kmToSea(r.photo, coasts),
    atlasKm: r.atlas ? kmToSea(r.atlas, coasts) : null,
  })),
);

/**
 * The photos How far from the equator? can deal, each with its latitude and Atlas's pin's
 * (`equatorMap`); photos too near a band's edge are left out.
 */
export const bundledEquator = equatorMap(
  bundledRecords.map((r) => ({
    id: r.photo.id,
    lat: r.photo.lat,
    atlasLat: r.atlas ? r.atlas.lat : null,
  })),
);

/**
 * The photos North or south? can deal, each with its latitude and Atlas's pin's
 * (`hemisphereMap`); photos within a degree of the equator are left out.
 */
export const bundledHemisphere = hemisphereMap(
  bundledRecords.map((r) => ({
    id: r.photo.id,
    lat: r.photo.lat,
    atlasLat: r.atlas ? r.atlas.lat : null,
  })),
);

/**
 * The photos East or west? can deal, each with its longitude and Atlas's pin's (`eastWestMap`);
 * photos within a degree of Greenwich or the 180th meridian are left out.
 */
export const bundledEastWest = eastWestMap(
  bundledRecords.map((r) => ({
    id: r.photo.id,
    lng: r.photo.lng,
    atlasLng: r.atlas ? r.atlas.lng : null,
  })),
);

/**
 * The photos Four corners can deal, each with its place and Atlas's pin (`fourCornersMap`);
 * photos within a degree of the equator, Greenwich or the 180th meridian are left out.
 */
export const bundledFourCorners = fourCornersMap(
  bundledRecords.map((r) => ({
    id: r.photo.id,
    lat: r.photo.lat,
    lng: r.photo.lng,
    atlas: r.atlas ? { lat: r.atlas.lat, lng: r.atlas.lng } : null,
  })),
);
