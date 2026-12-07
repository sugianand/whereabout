import type { Metadata } from "next";

import NextDoor from "@/components/NextDoor";
import { bundledDeck, bundledNextDoorSets } from "@/lib/game/bundled";

export const metadata: Metadata = {
  title: "Next door — Whereabout",
  description:
    "One photo and three more: tap the one taken nearest to it. Eight rounds a game, against Atlas's own pins.",
};

// Next door deals from sets made at build time, ids only (src/lib/game/nextDoor.ts): the page
// carries no coordinates, and each round's records are fetched as it comes up.
export default function NextDoorPage() {
  return <NextDoor deck={bundledDeck} sets={bundledNextDoorSets} />;
}
