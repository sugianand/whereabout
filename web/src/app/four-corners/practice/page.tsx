import type { Metadata } from "next";

import FourCorners from "@/components/FourCorners";
import { bundledDeck, bundledFourCorners } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Four corners, practice — Whereabout",
  description:
    "A Four corners run weighted to the quarter of the globe you miss most, against Atlas's own pins. Dealt from the calls kept in your browser.",
};

// Dealt in the browser from the calls this browser keeps (src/lib/game/quarterSense.ts), so the
// static page is the same for everyone.
export default function FourCornersPracticePage() {
  return <FourCorners deck={bundledDeck} corners={bundledFourCorners} practice />;
}
