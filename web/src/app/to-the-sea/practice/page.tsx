import type { Metadata } from "next";

import ToTheSea from "@/components/ToTheSea";
import { bundledDeck, bundledSea } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "How far to the sea?, practice — Whereabout",
  description:
    "Six photos from the band you miss most in How far to the sea? and the band you call it instead, against Atlas's own pins. Dealt from the calls kept in your browser.",
};

// Dealt in the browser from the calls this browser keeps (src/lib/game/seaSense.ts), so the static
// page is the same for everyone.
export default function ToTheSeaPracticePage() {
  return <ToTheSea deck={bundledDeck} sea={bundledSea} practice />;
}
