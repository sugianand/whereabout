import type { Metadata } from "next";

import Equator from "@/components/Equator";
import { bundledDeck, bundledEquator } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "How far from the equator?, practice — Whereabout",
  description:
    "Six photos from the band of latitude you miss most in How far from the equator? and the band you call it instead, against Atlas's own pins. Dealt from the calls kept in your browser.",
};

// Dealt in the browser from the calls this browser keeps (src/lib/game/latSense.ts), so the static
// page is the same for everyone.
export default function EquatorPracticePage() {
  return <Equator deck={bundledDeck} equator={bundledEquator} practice />;
}
