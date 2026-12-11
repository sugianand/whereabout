import type { Metadata } from "next";

import NorthOrSouth from "@/components/NorthOrSouth";
import { bundledDeck, bundledHemisphere } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "North or south?, near the line — Whereabout",
  description:
    "North or south? with every photo inside the tropics, where the sun and the seasons tell least. Call photos until your first miss, against Atlas's own pins.",
};

// Dealt in the browser from the photos inside the tropics (src/lib/game/hemisphere.ts), with a
// best kept apart from the free runs'.
export default function NorthOrSouthNearTheLinePage() {
  return <NorthOrSouth deck={bundledDeck} hemisphere={bundledHemisphere} nearTheLine />;
}
