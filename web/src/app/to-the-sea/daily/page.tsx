import type { Metadata } from "next";

import ToTheSea from "@/components/ToTheSea";
import { bundledDeck, bundledSea } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Today's How far to the sea? — Whereabout",
  description:
    "Today's six photos, the same for everyone: call how far each spot is from the sea, from the coast to far inland, against Atlas's own pins. One try a day.",
};

// Today's game is dealt in the browser from the UTC date and each photo's distance to the sea,
// measured at build time (src/lib/game/seaDaily.ts), so the static page is the same every day.
export default function ToTheSeaDailyPage() {
  return <ToTheSea deck={bundledDeck} sea={bundledSea} daily />;
}
