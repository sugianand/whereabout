import type { Metadata } from "next";

import FindCountry from "@/components/FindCountry";
import { bundledDeck, bundledSameCountries } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Find the country — Whereabout",
  description:
    "One country named, four photos from its continent: tap the one taken there. Eight rounds a game, against Atlas's own reads of the photos.",
};

// Find the country deals from the same pool as Same country?, photo id → country, a few bytes a
// photo: photos Atlas named a country for, so it always has a read to tap from. Each round's
// records are fetched as it comes up (src/lib/game/deck.ts).
export default function FindCountryPage() {
  return <FindCountry deck={bundledDeck} countries={bundledSameCountries} />;
}
