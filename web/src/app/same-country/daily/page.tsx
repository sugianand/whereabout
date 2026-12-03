import type { Metadata } from "next";

import SameCountry from "@/components/SameCountry";
import { bundledDeck, bundledSameCountries } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Today's Same country? — Whereabout",
  description:
    "Today's eight pairs, the same for everyone: were the two photos taken in one country, or in two of one continent? Against Atlas's own reads. One try a day.",
};

// The day's pairs are dealt in the browser from the UTC date (src/lib/game/sameDaily.ts).
export default function SameCountryDailyPage() {
  return <SameCountry deck={bundledDeck} countries={bundledSameCountries} daily />;
}
