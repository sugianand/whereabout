import type { Metadata } from "next";

import NorthOrSouth from "@/components/NorthOrSouth";
import { bundledDeck, bundledHemisphere } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "North or south? — Whereabout",
  description:
    "One photo, two answers: was it taken north or south of the equator? Call photos until your first miss, against Atlas's own pins.",
};

// The run is dealt in the browser from each photo's latitude, read at build time
// (src/lib/game/hemisphere.ts), and each photo's record is fetched as it comes up.
export default function NorthOrSouthPage() {
  return <NorthOrSouth deck={bundledDeck} hemisphere={bundledHemisphere} />;
}
