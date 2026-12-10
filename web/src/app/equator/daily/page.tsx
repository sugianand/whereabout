import type { Metadata } from "next";

import Equator from "@/components/Equator";
import { bundledDeck, bundledEquator } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Today's How far from the equator? — Whereabout",
  description:
    "Today's six photos, the same for everyone: call how far from the equator each was taken, from the tropics to the high latitudes, against Atlas's own pins. One try a day.",
};

// Today's game is dealt in the browser from the UTC date and each photo's latitude, read at build
// time (src/lib/game/equatorDaily.ts), so the static page is the same every day.
export default function EquatorDailyPage() {
  return <Equator deck={bundledDeck} equator={bundledEquator} daily />;
}
