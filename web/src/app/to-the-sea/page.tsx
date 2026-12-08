import type { Metadata } from "next";

import ToTheSea from "@/components/ToTheSea";
import { bundledDeck, bundledSea } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "How far to the sea? — Whereabout",
  description:
    "One photo and four bands, from the coast to far inland: how far is it from the sea? Six photos a game against Atlas's own pins.",
};

// The game is dealt in the browser from each photo's distance to the sea, measured at build time
// (src/lib/game/toTheSea.ts), and each photo's record is fetched as it comes up.
export default function ToTheSeaPage() {
  return <ToTheSea deck={bundledDeck} sea={bundledSea} />;
}
