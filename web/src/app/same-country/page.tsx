import type { Metadata } from "next";

import SameCountry from "@/components/SameCountry";
import { bundledDeck, bundledSameCountries } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Same country? — Whereabout",
  description:
    "Two photos: were they taken in the same country, or in two countries of one continent? Eight pairs a game, against Atlas's own reads of the photos.",
};

// Same country? deals its pairs in the browser from each photo's country, a few bytes a photo;
// it fetches each pair's records as they come up (src/lib/game/deck.ts).
export default function SameCountryPage() {
  return <SameCountry deck={bundledDeck} countries={bundledSameCountries} />;
}
