import type { Metadata } from "next";

import EastOrWest from "@/components/EastOrWest";
import { bundledDeck, bundledEastWest } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "East or west?, today's run — Whereabout",
  description:
    "Today's East or west?: everyone plays the same photos today. Call which side of Greenwich each was taken on until your first miss, then share how far you got.",
};

// Today's run is dealt in the browser from the UTC date and each photo's longitude
// (src/lib/game/ewDaily.ts), so the static page is the same every day.
export default function EastOrWestDailyPage() {
  return <EastOrWest deck={bundledDeck} eastWest={bundledEastWest} daily />;
}
