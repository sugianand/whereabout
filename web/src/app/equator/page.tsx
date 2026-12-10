import type { Metadata } from "next";

import Equator from "@/components/Equator";
import { bundledDeck, bundledEquator } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "How far from the equator? — Whereabout",
  description:
    "One photo and four bands of latitude, from the tropics to the high latitudes: how far from the equator was it taken? Six photos a game against Atlas's own pins.",
};

// The game is dealt in the browser from each photo's latitude, read at build time
// (src/lib/game/equator.ts), and each photo's record is fetched as it comes up.
export default function EquatorPage() {
  return <Equator deck={bundledDeck} equator={bundledEquator} />;
}
