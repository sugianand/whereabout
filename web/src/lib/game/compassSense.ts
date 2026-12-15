/**
 * The three compass games side by side, for Your map: North or south?, East or west? and Four
 * corners, each with your share of right calls beside Atlas's, from the calls each game already
 * keeps (`hemiSense.ts`, `meridianSense.ts`, `quarterSense.ts`). Nothing new is stored.
 *
 * A raw share would flatter the two-sided games, where a coin toss is right half the time and a
 * guess at the quarter only a quarter of the time, so the games are set against each other by
 * your edge over Atlas on the photos it pinned: how many points your share of right calls sits
 * above or below its share on those same photos.
 */

import { latSenseTotals, type LatCallLog, type LatTally } from "./latSense";

export type CompassGame = "north-or-south" | "east-or-west" | "four-corners";

export interface CompassGameInfo {
  game: CompassGame;
  name: string;
  /** Marks the game in a share, the same as on Today. */
  icon: string;
  /** How often a blind guess is right: one side in two, one quarter in four. */
  chance: number;
}

/** The games in the order Your map lists them: the equator, Greenwich, then both at once. */
export const COMPASS_GAMES: readonly CompassGameInfo[] = [
  { game: "north-or-south", name: "North or south?", icon: "🌐", chance: 1 / 2 },
  { game: "east-or-west", name: "East or west?", icon: "🧭", chance: 1 / 2 },
  { game: "four-corners", name: "Four corners", icon: "➕", chance: 1 / 4 },
];

export interface CompassRow extends CompassGameInfo {
  tally: LatTally;
  /**
   * Your share of right calls minus Atlas's, in whole points, over the photos Atlas pinned; null
   * when it pinned none of them.
   */
  edge: number | null;
}

/** Points your share sits above (or below) Atlas's on the photos it pinned. */
export function compassEdge(t: LatTally): number | null {
  if (t.atlasPlayed === 0) return null;
  return Math.round(((t.rightWhereAtlas - t.atlasRight) / t.atlasPlayed) * 100);
}

/** Each game with at least one call, in `COMPASS_GAMES` order. */
export function compassRows(logs: Record<CompassGame, readonly LatCallLog[]>): CompassRow[] {
  return COMPASS_GAMES.map((info) => {
    const tally = latSenseTotals(logs[info.game]);
    return { ...info, tally, edge: compassEdge(tally) };
  }).filter((r) => r.tally.calls > 0);
}

/** An edge in words: "+12 points", "−8 points", "level". */
export function edgeWords(edge: number): string {
  if (edge === 0) return "level";
  const n = Math.abs(edge);
  return `${edge > 0 ? "+" : "−"}${n} ${n === 1 ? "point" : "points"}`;
}

/**
 * Where you stand against Atlas across the games, or null until two games have photos Atlas
 * pinned: "Against Atlas you do best in East or west? (+12 points) and worst in Four corners
 * (−8 points)." Ties go to the earlier game; when every game's edge is the same it says so.
 */
export function compassLine(rows: readonly CompassRow[]): string | null {
  const judged = rows.filter((r): r is CompassRow & { edge: number } => r.edge !== null);
  if (judged.length < 2) return null;
  const best = judged.reduce((a, b) => (b.edge > a.edge ? b : a));
  const worst = judged.reduce((a, b) => (b.edge < a.edge ? b : a));
  if (best.edge === worst.edge) {
    return `Against Atlas you stand the same in every game: ${edgeWords(best.edge)}.`;
  }
  return `Against Atlas you do best in ${best.name} (${edgeWords(best.edge)}) and worst in ${worst.name} (${edgeWords(worst.edge)}).`;
}

/**
 * The game to practise: the one where Atlas beats you by the most points on the photos it pinned,
 * ties to the earlier game, or null when you stand level with it or ahead everywhere.
 */
export function compassWeakest(rows: readonly CompassRow[]): CompassRow | null {
  const behind = rows.filter((r) => r.edge !== null && r.edge < 0);
  if (behind.length === 0) return null;
  return behind.reduce((a, b) => (b.edge! < a.edge! ? b : a));
}

/** Your share of right calls as a whole percentage. */
const rightPct = (t: LatTally) => Math.round((t.right / t.calls) * 100);

/**
 * The games side by side as one line to send: "🌐 62%, +12 points · 🧭 50%, level", what the
 * numbers are, and Four corners to play, since Your map would open on the friend's own calls.
 * Shares and edges only, so it names no place, side or photo.
 */
export function compassShare(rows: readonly CompassRow[], href: string): string {
  const url = new URL(href);
  url.search = "";
  url.hash = "";
  url.pathname = url.pathname.replace(/\/map(\/?)$/, "/four-corners$1");
  const against = rows.some((r) => r.edge !== null);
  return [
    "Whereabout · The compass games",
    rows
      .map(
        (r) => `${r.icon} ${rightPct(r.tally)}%${r.edge === null ? "" : `, ${edgeWords(r.edge)}`}`,
      )
      .join(" · "),
    `My share of right calls${against ? ", and my edge over Atlas" : ""}`,
    url.toString(),
  ].join("\n");
}
