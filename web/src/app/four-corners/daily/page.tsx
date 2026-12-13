import type { Metadata } from "next";

import FourCorners from "@/components/FourCorners";
import { bundledDeck, bundledFourCorners } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Four corners, today's run — Whereabout",
  description:
    "Today's Four corners: everyone plays the same photos today. Call which quarter of the globe each was taken in until your first miss, then share how far you got.",
};

// Today's run is dealt in the browser from the UTC date and each photo's place
// (src/lib/game/fcDaily.ts), so the static page is the same every day.
export default function FourCornersDailyPage() {
  return <FourCorners deck={bundledDeck} corners={bundledFourCorners} daily />;
}
