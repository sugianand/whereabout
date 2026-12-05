import type { Metadata } from "next";

import FindCountry from "@/components/FindCountry";
import { bundledDeck, bundledSameCountries } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Today's Find the country — Whereabout",
  description:
    "Today's eight rounds, the same for everyone: one country named, four photos from its continent, tap the one taken there. Against Atlas's own reads. One try a day.",
};

// The day's rounds are dealt in the browser from the UTC date (src/lib/game/findDaily.ts).
export default function FindCountryDailyPage() {
  return <FindCountry deck={bundledDeck} countries={bundledSameCountries} daily />;
}
