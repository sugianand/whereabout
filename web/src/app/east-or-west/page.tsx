import type { Metadata } from "next";

import EastOrWest from "@/components/EastOrWest";
import { bundledDeck, bundledEastWest } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "East or west? — Whereabout",
  description:
    "One photo, two answers: was it taken east or west of Greenwich? Call photos until your first miss, against Atlas's own pins.",
};

// The run is dealt in the browser from each photo's longitude, read at build time
// (src/lib/game/eastWest.ts), and each photo's record is fetched as it comes up.
export default function EastOrWestPage() {
  return <EastOrWest deck={bundledDeck} eastWest={bundledEastWest} />;
}
