import type { Metadata } from "next";

import EastOrWest from "@/components/EastOrWest";
import { bundledDeck, bundledEastWest } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "East or west?, practice — Whereabout",
  description:
    "An East or west? run weighted to the side of Greenwich you miss most, against Atlas's own pins. Dealt from the calls kept in your browser.",
};

// Dealt in the browser from the calls this browser keeps (src/lib/game/meridianSense.ts), so the
// static page is the same for everyone.
export default function EastOrWestPracticePage() {
  return <EastOrWest deck={bundledDeck} eastWest={bundledEastWest} practice />;
}
