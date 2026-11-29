import type { Metadata } from "next";

import MatchUp from "@/components/MatchUp";
import { bundledDeck, bundledMatchCountries } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Match up, today's game — Whereabout",
  description:
    "Today's Match up: everyone pairs the same three boards of five photos with the places they were taken today, against Atlas pairing them by its own pins. One try, then share your pairs.",
};

// Today's game is dealt in the browser from the UTC date (src/lib/game/matchDaily.ts), so the
// static page is the same every day.
export default function MatchUpDailyPage() {
  return <MatchUp deck={bundledDeck} pool={bundledMatchCountries} daily />;
}
