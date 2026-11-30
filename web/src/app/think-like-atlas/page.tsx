import type { Metadata } from "next";

import ThinkLikeAtlas from "@/components/ThinkLikeAtlas";
import { bundledDeck, bundledThinkIds } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Think like Atlas — Whereabout",
  description:
    "Atlas got these photos wrong: pin where it guessed, not where they were taken. Five photos, scored by how near you land to Atlas's pin, against what a pin on the right place would score.",
};

// The game is dealt in the browser from the photos Atlas pinned far from where they were taken
// (src/lib/game/thinkAtlas.ts), and each photo's record is fetched as it comes up.
export default function ThinkLikeAtlasPage() {
  return <ThinkLikeAtlas deck={bundledDeck} ids={bundledThinkIds} />;
}
