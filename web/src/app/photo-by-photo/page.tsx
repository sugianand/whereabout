import type { Metadata } from "next";

import PhotoByPhoto from "@/components/PhotoByPhoto";
import { bundledDeck, bundledPbpCountries } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Photo by photo — Whereabout",
  description:
    "One country, up to four of its photos: name it after the first for 4 points, or see another for one less. Five countries against Atlas pooling its reads of the same photos.",
};

// The game is dealt in the browser from the countries with four or more photos Atlas guessed
// (src/lib/game/photoByPhoto.ts), and each country's records are fetched as it comes up.
export default function PhotoByPhotoPage() {
  return <PhotoByPhoto deck={bundledDeck} countries={bundledPbpCountries} />;
}
