/**
 * Match up: five photos and the five places they were taken, and the player pairs each photo with
 * its place. Three boards a game, a point a right pair.
 *
 * A board's five photos come from five different countries of one continent, so the places can't
 * be told apart by continent alone (Sweden against Italy, not Sweden against Peru). Only photos
 * Atlas pinned are dealt, so Atlas plays every board: it pairs the photos with the places by its
 * own pins, choosing the pairing that puts its five pins nearest the five places in total (an
 * optimal assignment, `atlasMatch`, worked out over all 120 pairings). Atlas never sees the
 * places' names, only where they are, so a board shows whether its pins land closer to the right
 * place than to the other four.
 *
 * The rules live here as a pure reducer so they can be tested without photos. The best game is
 * kept in this browser only, best effort.
 */

import { CONTINENTS, continentOf, type Continent } from "@/lib/continents";
import { haversineKm, type LngLat } from "@/lib/geo";

import type { GameRecord } from "./deck";
import { atlasMissKm } from "./fooledAtlas";

/** Photos on a board. */
export const BOARD = 5;
/** Boards in a game. */
export const BOARDS = 3;
/** The most a game can score: every pair right on every board. */
export const MATCH_MAX = BOARD * BOARDS;
export const BEST_MATCH_KEY = "whereabout:match-up-best";
/** Keys that pair the selected photo with the 1st to 5th place. */
export const PLACE_KEYS = ["a", "b", "c", "d", "e"] as const;

/**
 * The photos Match up can deal, by their country: those Atlas pinned, taken in a country with a
 * continent. Read at build time (bundled.ts), a few bytes a photo; each photo's place and Atlas's
 * pin arrive with its record.
 */
export function matchCountries(records: readonly GameRecord[]): Record<string, string> {
  return Object.fromEntries(
    records
      .filter((r) => atlasMissKm(r) !== null && continentOf(r.photo.country) !== null)
      .map((r) => [r.photo.id, r.photo.country.toUpperCase()]),
  );
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** One board: the continent it was dealt from (null when dealt from the whole world). */
export interface MatchBoard {
  continent: Continent | null;
  ids: string[];
}

/**
 * Deal a game: `BOARDS` boards, each five photos from five different countries of one continent,
 * a different continent a board while enough have five countries, never a photo twice. A pool
 * with no such continent deals from the whole world, five countries a board; a pool too small for
 * even that deals as many boards as it can.
 */
export function dealMatch(
  pool: Readonly<Record<string, string>>,
  random: () => number = Math.random,
): MatchBoard[] {
  const used = new Set<string>();
  const byContinent = new Map<Continent, string[]>();
  for (const [id, country] of Object.entries(pool)) {
    const c = continentOf(country);
    if (!c) continue;
    if (!byContinent.has(c)) byContinent.set(c, []);
    byContinent.get(c)!.push(id);
  }

  /** Five photos of five different countries from `ids`, none used yet, or null. */
  const pick = (ids: readonly string[]): string[] | null => {
    const byCountry = new Map<string, string[]>();
    for (const id of ids) {
      if (used.has(id)) continue;
      const country = pool[id];
      if (!byCountry.has(country)) byCountry.set(country, []);
      byCountry.get(country)!.push(id);
    }
    if (byCountry.size < BOARD) return null;
    const countries = shuffle([...byCountry.keys()].sort(), random).slice(0, BOARD);
    return countries.map((c) => {
      const photos = byCountry.get(c)!;
      return photos[Math.floor(random() * photos.length)];
    });
  };

  const continents = shuffle(
    CONTINENTS.filter(
      (c) => new Set((byContinent.get(c) ?? []).map((id) => pool[id])).size >= BOARD,
    ),
    random,
  );
  const boards: MatchBoard[] = [];
  const everyId = Object.keys(pool);
  for (let b = 0; b < BOARDS; b++) {
    let board: MatchBoard | null = null;
    // A continent no board has had yet first, then one again while it still has five countries'
    // photos unused.
    const had = new Set(boards.map((x) => x.continent));
    const tries = [
      ...continents.filter((c) => !had.has(c)),
      ...continents.filter((c) => had.has(c)),
    ];
    for (const c of tries) {
      const ids = pick(byContinent.get(c)!);
      if (ids) {
        board = { continent: c, ids };
        break;
      }
    }
    if (!board) {
      const ids = pick(everyId);
      if (ids) board = { continent: null, ids };
    }
    if (!board) break;
    board.ids.forEach((id) => used.add(id));
    boards.push(board);
  }
  return boards;
}

/** The places of a board in the order they are listed: by name, so A to E reads alphabetically. */
export function placeOrder(records: readonly GameRecord[]): string[] {
  return [...records]
    .sort(
      (a, b) =>
        a.photo.place.localeCompare(b.photo.place, "en") || a.photo.id.localeCompare(b.photo.id),
    )
    .map((r) => r.photo.id);
}

/** Every ordering of `0..n-1`, in lexicographic order. */
function permutations(n: number): number[][] {
  if (n === 0) return [[]];
  const out: number[][] = [];
  for (const rest of permutations(n - 1)) {
    for (let i = 0; i <= rest.length; i++) out.push([...rest.slice(0, i), n - 1, ...rest.slice(i)]);
  }
  return out.sort((a, b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  });
}

/**
 * Atlas's pairing: for each pin, the index of the place it is paired with, choosing the pairing
 * whose pins lie nearest their places in total. Ties go to the first pairing in order. `pins`
 * and `places` must be the same length (a board's five).
 */
export function atlasMatch(pins: readonly LngLat[], places: readonly LngLat[]): number[] {
  if (pins.length !== places.length) throw new Error("atlasMatch: pins and places differ");
  const km = pins.map((p) => places.map((q) => haversineKm(p, q)));
  let best: number[] = [];
  let bestKm = Infinity;
  for (const perm of permutations(pins.length)) {
    const total = perm.reduce((sum, place, pin) => sum + km[pin][place], 0);
    // A hair's difference in floating point isn't a better pairing.
    if (total < bestKm - 1e-9) {
      bestKm = total;
      best = perm;
    }
  }
  return best;
}

/** Pairs: photo id → the place (a photo id too) it is paired with. */
export type Pairs = Readonly<Record<string, string>>;

/** How many photos are paired with their own place. */
export function rightPairs(pairs: Pairs): number {
  return Object.entries(pairs).filter(([photo, place]) => photo === place).length;
}

/**
 * Atlas's pairs for a board's records, in the order shown: each photo with the place its pin is
 * paired with by `atlasMatch`, over the places in the order listed (`placeOrder`). Every record
 * must carry Atlas's pin.
 */
export function atlasPairs(records: readonly GameRecord[]): Pairs {
  const places = placeOrder(records);
  const byId = new Map(records.map((r) => [r.photo.id, r.photo]));
  const own = atlasMatch(
    records.map((r) => r.atlas!),
    places.map((id) => byId.get(id)!),
  );
  return Object.fromEntries(records.map((r, i) => [r.photo.id, places[own[i]]]));
}

/** A board once locked: its photos in the order shown, your pairs and Atlas's. */
export interface LockedBoard {
  ids: readonly string[];
  pairs: Pairs;
  atlas: Pairs;
}

interface Game {
  boards: readonly MatchBoard[];
  /** The board on screen. */
  board: number;
  /** Right pairs on the boards locked so far, yours and Atlas's. */
  total: number;
  atlasTotal: number;
  /** Right pairs on each board locked so far, yours and Atlas's. */
  scores: readonly { you: number; atlas: number }[];
  /** Each board locked so far, with both sides' pairs. */
  locked: readonly LockedBoard[];
}

export type MatchState =
  | { phase: "idle" }
  | (Game & {
      phase: "matching";
      pairs: Pairs;
      /** The photo the next place tapped goes to, or null when none is selected. */
      selected: string | null;
    })
  | (Game & {
      /** The board's pairs are locked and the answers shown. */
      phase: "revealed";
      pairs: Pairs;
      atlas: Pairs;
      right: number;
      atlasRight: number;
    })
  | (Game & { phase: "over" });

export type MatchAction =
  | { type: "start"; boards: readonly MatchBoard[]; from?: readonly LockedBoard[] }
  | { type: "select"; photo: string }
  | { type: "place"; place: string }
  | { type: "lock"; atlas: Pairs }
  | { type: "next" };

export const initialMatch: MatchState = { phase: "idle" };

function matching(game: Game): MatchState {
  const board = game.boards[game.board];
  return { ...game, phase: "matching", pairs: {}, selected: board.ids[0] };
}

/** The first photo after `from`, going round the board, not yet paired, or null when all are. */
function nextUnpaired(ids: readonly string[], pairs: Pairs, from: string): string | null {
  const start = ids.indexOf(from);
  for (let k = 1; k <= ids.length; k++) {
    const id = ids[(start + k) % ids.length];
    if (!(id in pairs)) return id;
  }
  return null;
}

export function matchReducer(state: MatchState, action: MatchAction): MatchState {
  switch (action.type) {
    case "start": {
      // `from` picks a game back up: today's boards locked before a reload, the first of the deal.
      const locked = (action.from ?? []).slice(0, action.boards.length);
      const scores = locked.map((b) => ({ you: rightPairs(b.pairs), atlas: rightPairs(b.atlas) }));
      const game: Game = {
        boards: action.boards,
        board: locked.length,
        total: scores.reduce((sum, s) => sum + s.you, 0),
        atlasTotal: scores.reduce((sum, s) => sum + s.atlas, 0),
        scores,
        locked,
      };
      return game.board >= action.boards.length ? { ...game, phase: "over" } : matching(game);
    }
    case "select": {
      if (state.phase !== "matching") return state;
      if (!state.boards[state.board].ids.includes(action.photo)) return state;
      return state.selected === action.photo ? state : { ...state, selected: action.photo };
    }
    case "place": {
      if (state.phase !== "matching" || state.selected === null) return state;
      const ids = state.boards[state.board].ids;
      if (!ids.includes(action.place)) return state;
      // A place goes to one photo: pairing it again takes it from the photo it was on.
      const pairs: Record<string, string> = {};
      for (const [photo, place] of Object.entries(state.pairs)) {
        if (place !== action.place) pairs[photo] = place;
      }
      pairs[state.selected] = action.place;
      return { ...state, pairs, selected: nextUnpaired(ids, pairs, state.selected) };
    }
    case "lock": {
      if (state.phase !== "matching") return state;
      const ids = state.boards[state.board].ids;
      if (!ids.every((id) => id in state.pairs)) return state;
      const right = rightPairs(state.pairs);
      const atlasRight = rightPairs(action.atlas);
      const { boards, board, pairs } = state;
      return {
        boards,
        board,
        locked: [...state.locked, { ids, pairs, atlas: action.atlas }],
        phase: "revealed",
        pairs,
        atlas: action.atlas,
        right,
        atlasRight,
        total: state.total + right,
        atlasTotal: state.atlasTotal + atlasRight,
        scores: [...state.scores, { you: right, atlas: atlasRight }],
      };
    }
    case "next": {
      if (state.phase !== "revealed") return state;
      const { boards, total, atlasTotal, scores, locked } = state;
      const game: Game = { boards, board: state.board + 1, total, atlasTotal, scores, locked };
      return game.board >= boards.length ? { ...game, phase: "over" } : matching(game);
    }
  }
}

/** "1 pair", "4 pairs". */
export function pairsWord(n: number): string {
  return `${n} pair${n === 1 ? "" : "s"}`;
}

/** The answer card's verdict for a board of `right` pairs against Atlas's `atlasRight`. */
export function boardVerdict(right: number, atlasRight: number): string {
  const all = right === BOARD ? "Every pair right" : `${right} of ${BOARD} right`;
  if (right > atlasRight) return `${all}, ahead of Atlas`;
  if (right < atlasRight) return `${all}, behind Atlas`;
  return `${all}, level with Atlas`;
}

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The best whole game this browser has kept, or 0 when none is stored or it can't be read. */
export function loadBestMatch(): number {
  try {
    const raw = storage()?.getItem(BEST_MATCH_KEY);
    if (!raw) return 0;
    const value: unknown = JSON.parse(raw);
    return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= MATCH_MAX
      ? value
      : 0;
  } catch {
    return 0;
  }
}

/** Keep a whole game's `right` pairs if they beat the stored best, and return the best after. */
export function rememberMatch(right: number): number {
  const best = loadBestMatch();
  if (right <= best) return best;
  try {
    storage()?.setItem(BEST_MATCH_KEY, JSON.stringify(right));
  } catch {
    // Private mode or full storage: the game still counts for this visit.
  }
  return right;
}
