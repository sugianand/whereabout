import type { Metadata } from "next";

import EastOrWest from "@/components/EastOrWest";
import { bundledDeck, bundledEastWest } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "East or west?, near Greenwich — Whereabout",
  description:
    "East or west? with every photo close to the prime meridian, where Britain, Spain and Ghana sit west and France and Nigeria east. Call photos until your first miss, against Atlas's own pins.",
};

// Dealt in the browser from the photos near the prime meridian (src/lib/game/eastWest.ts), with a
// best kept apart from the free runs'.
export default function EastOrWestNearGreenwichPage() {
  return <EastOrWest deck={bundledDeck} eastWest={bundledEastWest} nearGreenwich />;
}
