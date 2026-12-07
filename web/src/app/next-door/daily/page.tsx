import type { Metadata } from "next";

import NextDoor from "@/components/NextDoor";
import { bundledDeck, bundledNextDoorSets } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Today's Next door — Whereabout",
  description:
    "Today's eight rounds, the same for everyone: one photo and three more, tap the one taken nearest to it. Against Atlas's own pins. One try a day.",
};

// The day's rounds are dealt in the browser from the UTC date (src/lib/game/nextDoorDaily.ts),
// from sets of ids only: the page carries no coordinates.
export default function NextDoorDailyPage() {
  return <NextDoor deck={bundledDeck} sets={bundledNextDoorSets} daily />;
}
