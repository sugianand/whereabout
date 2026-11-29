import type { Metadata } from "next";

import MatchUp from "@/components/MatchUp";
import { bundledDeck, bundledMatchCountries } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Match up — Whereabout",
  description:
    "Five photos from one continent and the five places they were taken: pair each photo with its place, three boards, against Atlas, the AI, pairing them by its own pins.",
};

// The game is dealt in the browser from the photos Atlas pinned (src/lib/game/matchUp.ts), and
// each photo's record, with its place and Atlas's pin, is fetched as its board comes up.
export default function MatchUpPage() {
  return <MatchUp deck={bundledDeck} pool={bundledMatchCountries} />;
}
