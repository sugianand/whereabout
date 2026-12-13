import type { Metadata } from "next";

import FourCorners from "@/components/FourCorners";
import { bundledDeck, bundledFourCorners } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Four corners, near the cross — Whereabout",
  description:
    "Four corners with every photo close to the equator or to Greenwich, where one of the two lines is hard to tell. Call photos until your first miss, against Atlas's own pins.",
};

// Dealt in the browser from the photos near the equator or Greenwich (src/lib/game/fourCorners.ts),
// with a best kept apart from the free runs'.
export default function FourCornersNearTheCrossPage() {
  return <FourCorners deck={bundledDeck} corners={bundledFourCorners} nearCross />;
}
