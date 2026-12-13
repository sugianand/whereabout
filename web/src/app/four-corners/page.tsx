import type { Metadata } from "next";

import FourCorners from "@/components/FourCorners";
import { bundledDeck, bundledFourCorners } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Four corners — Whereabout",
  description:
    "One photo, four answers: north-west, north-east, south-west or south-east of where the equator meets Greenwich? Call photos until your first miss, against Atlas's own pins.",
};

// The run is dealt in the browser from each photo's place, read at build time
// (src/lib/game/fourCorners.ts), and each photo's record is fetched as it comes up.
export default function FourCornersPage() {
  return <FourCorners deck={bundledDeck} corners={bundledFourCorners} />;
}
