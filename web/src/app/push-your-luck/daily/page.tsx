import type { Metadata } from "next";

import PushYourLuck from "@/components/PushYourLuck";
import { bundledDeck, bundledLuckIds } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Today's Push your luck — Whereabout",
  description:
    "Today's five photos, the same for everyone: name the continent, bank or go on to the country, then to a pin, against Atlas betting on its own sureness. One try a day.",
};

// The day's photos are dealt in the browser from the UTC date (src/lib/game/luckDaily.ts).
export default function PushYourLuckDailyPage() {
  return <PushYourLuck deck={bundledDeck} ids={bundledLuckIds} daily />;
}
