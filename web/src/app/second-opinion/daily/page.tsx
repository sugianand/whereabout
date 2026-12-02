import type { Metadata } from "next";

import SecondOpinion from "@/components/SecondOpinion";
import { bundledDeck, bundledSecondIds } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Today's Second opinion — Whereabout",
  description:
    "Today's five photos, the same for everyone: Atlas pins first and says how sure it was. Keep its pin, or move yours to where you think the photo really is. One try a day.",
};

// The day's photos are dealt in the browser from the UTC date (src/lib/game/secondDaily.ts).
export default function SecondOpinionDailyPage() {
  return <SecondOpinion deck={bundledDeck} ids={bundledSecondIds} daily />;
}
