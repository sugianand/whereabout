import type { Metadata } from "next";

import ThinkLikeAtlas from "@/components/ThinkLikeAtlas";
import { bundledDeck, bundledThinkIds } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Today's Think like Atlas — Whereabout",
  description:
    "Today's five photos Atlas got wrong, the same for everyone: pin where Atlas guessed, against what a pin on the right place would score. One try a day.",
};

// The day's photos are picked in the browser from the UTC date (src/lib/game/thinkDaily.ts).
export default function ThinkLikeAtlasDailyPage() {
  return <ThinkLikeAtlas deck={bundledDeck} ids={bundledThinkIds} daily />;
}
