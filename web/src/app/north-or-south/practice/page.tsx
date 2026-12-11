import type { Metadata } from "next";

import NorthOrSouth from "@/components/NorthOrSouth";
import { bundledDeck, bundledHemisphere } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "North or south?, practice — Whereabout",
  description:
    "A North or south? run weighted to the side of the equator you miss most, against Atlas's own pins. Dealt from the calls kept in your browser.",
};

// Dealt in the browser from the calls this browser keeps (src/lib/game/hemiSense.ts), so the
// static page is the same for everyone.
export default function NorthOrSouthPracticePage() {
  return <NorthOrSouth deck={bundledDeck} hemisphere={bundledHemisphere} practice />;
}
