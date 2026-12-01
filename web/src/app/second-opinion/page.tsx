import type { Metadata } from "next";

import SecondOpinion from "@/components/SecondOpinion";
import { bundledDeck, bundledSecondIds } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Second opinion — Whereabout",
  description:
    "Atlas pins first and says how sure it was. Keep its pin, or move yours to where you think the photo really is. Five photos, your pins against Atlas's.",
};

// The game is dealt in the browser from the photos Atlas pinned (src/lib/game/secondOpinion.ts),
// and each photo's record, with Atlas's pin, is fetched as it comes up.
export default function SecondOpinionPage() {
  return <SecondOpinion deck={bundledDeck} ids={bundledSecondIds} />;
}
