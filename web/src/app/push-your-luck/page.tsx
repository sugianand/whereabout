import type { Metadata } from "next";

import PushYourLuck from "@/components/PushYourLuck";
import { bundledDeck, bundledLuckIds } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Push your luck — Whereabout",
  description:
    "Name the continent, then bank the pot or go on to the country, then to a pin. Each step pays more and a wrong one loses it all. Five photos against Atlas betting on its own sureness.",
};

// The game is dealt in the browser from the photos Atlas guessed (src/lib/game/pushLuck.ts), and
// each photo's record is fetched as it comes up.
export default function PushYourLuckPage() {
  return <PushYourLuck deck={bundledDeck} ids={bundledLuckIds} />;
}
