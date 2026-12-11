import type { Metadata } from "next";

import NorthOrSouth from "@/components/NorthOrSouth";
import { bundledDeck, bundledHemisphere } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "North or south?, today's run — Whereabout",
  description:
    "Today's North or south?: everyone plays the same photos today. Call which side of the equator each was taken on until your first miss, then share how far you got.",
};

// Today's run is dealt in the browser from the UTC date and each photo's latitude
// (src/lib/game/hemiDaily.ts), so the static page is the same every day.
export default function NorthOrSouthDailyPage() {
  return <NorthOrSouth deck={bundledDeck} hemisphere={bundledHemisphere} daily />;
}
