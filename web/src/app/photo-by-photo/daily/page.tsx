import type { Metadata } from "next";

import PhotoByPhoto from "@/components/PhotoByPhoto";
import { bundledDeck, bundledPbpCountries } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Today's Photo by photo — Whereabout",
  description:
    "Today's five countries, the same for everyone: name each from as few of its photos as you dare, against Atlas pooling its reads. One try a day.",
};

// The day's countries and photos are dealt in the browser from the UTC date
// (src/lib/game/pbpDaily.ts).
export default function PhotoByPhotoDailyPage() {
  return <PhotoByPhoto deck={bundledDeck} countries={bundledPbpCountries} daily />;
}
