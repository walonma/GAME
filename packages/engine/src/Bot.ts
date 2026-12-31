import { BotDifficulty, ClientAction, LegalAction, Meld, Tile } from "@mahjong/shared";
import { MahjongGame } from "./MahjongGame";
import { calculateShanten, suggestDiscard } from "./Advisor";

// Three difficulty tiers, not full solvers - good enough for a casual game against friends.
//
// easy/normal: the original heuristic bot (calls pon/chi at a flat random chance, discards by
// a simple "how flexible is this tile" score). easy adds a chance of an outright careless
// discard on top, so it visibly plays worse than normal.
//
// hard: reuses the engine's own shanten calculator (packages/engine/src/Advisor.ts, built for
// the "邊打邊教" teaching feature) to actually play well - it only calls pon/chi when doing so
// provably shortens the road to tenpai, and always discards the tile suggestDiscard rates best.

const PON_CALL_CHANCE: Record<BotDifficulty, number> = { easy: 0.35, normal: 0.6, hard: 0 };
const CHI_CALL_CHANCE: Record<BotDifficulty, number> = { easy: 0.3, normal: 0.5, hard: 0 };
const EASY_RANDOM_DISCARD_CHANCE = 0.35;

function tileKey(t: Tile): string {
  return `${t.suit}${t.value}`;
}

/** Higher score = more worth keeping. Ties are broken by picking the first lowest-scoring tile. */
function scoreTileToKeep(tile: Tile, counts: Map<string, number>): number {
  const count = counts.get(tileKey(tile))!;
  if (count >= 2) return 10; // already paired/tripled up - keep

  if (tile.suit !== "man" && tile.suit !== "pin" && tile.suit !== "sou") {
    return -1; // a lone honor/dragon tile is the least flexible thing to hold
  }

  // Numbered tile with only one copy: score by how much run-potential its neighbors give it.
  let neighborScore = 0;
  for (let d = 1; d <= 2; d++) {
    if (counts.has(`${tile.suit}${tile.value - d}`)) neighborScore += 3 - d;
    if (counts.has(`${tile.suit}${tile.value + d}`)) neighborScore += 3 - d;
  }
  return neighborScore; // 0 = fully isolated numbered tile
}

function pickDiscardTile(hand: Tile[]): Tile {
  const counts = new Map<string, number>();
  for (const t of hand) counts.set(tileKey(t), (counts.get(tileKey(t)) ?? 0) + 1);

  let worst = hand[0];
  let worstScore = Infinity;
  for (const t of hand) {
    const s = scoreTileToKeep(t, counts);
    if (s < worstScore) {
      worstScore = s;
      worst = t;
    }
  }
  return worst;
}

function find<T extends LegalAction["type"]>(actions: LegalAction[], type: T): Extract<LegalAction, { type: T }> | undefined {
  return actions.find((a) => a.type === type) as Extract<LegalAction, { type: T }> | undefined;
}

function withoutIds(hand: Tile[], ids: string[]): Tile[] {
  const idSet = new Set(ids);
  return hand.filter((t) => !idSet.has(t.id));
}

/** calculateShanten only ever reads melds.length, so a run of empty placeholders stands in fine
 * for "what if I already had N melds" without needing to construct real Meld objects. */
function shantenAfterCalling(concealedAfterCall: Tile[], meldCountAfterCall: number): number {
  const placeholders: Meld[] = Array.from({ length: meldCountAfterCall }, () => ({ type: "chi", tiles: [] }));
  return calculateShanten(concealedAfterCall, placeholders);
}

/** Only call pon/chi when it provably helps: always when it shortens the road to tenpai, and
 * only sometimes when it merely keeps pace (calling exposes the hand for no real gain). */
function shouldCallForHard(hand: Tile[], melds: Meld[], groupTileIds: string[]): boolean {
  const before = calculateShanten(hand, melds);
  const after = shantenAfterCalling(withoutIds(hand, groupTileIds), melds.length + 1);
  if (after < before) return Math.random() < 0.95;
  if (after === before) return Math.random() < 0.2;
  return false;
}

function pickBestChiGroup(hand: Tile[], melds: Meld[], groups: string[][]): string[] {
  let best = groups[0];
  let bestShanten = Infinity;
  for (const group of groups) {
    const shanten = shantenAfterCalling(withoutIds(hand, group), melds.length + 1);
    if (shanten < bestShanten) {
      bestShanten = shanten;
      best = group;
    }
  }
  return best;
}

export function chooseBotAction(game: MahjongGame, seat: number, difficulty: BotDifficulty = "normal"): ClientAction {
  const actions = game.getLegalActionsFor(seat);
  const hand = game.players[seat].hand;
  const melds = game.players[seat].melds;

  if (find(actions, "hu")) return { type: "hu" };

  const kong = find(actions, "kong");
  if (kong) return { type: "kong", tileIds: kong.groups[0] };

  const pon = find(actions, "pon");
  if (pon) {
    const willCall = difficulty === "hard" ? shouldCallForHard(hand, melds, pon.groups[0]) : Math.random() < PON_CALL_CHANCE[difficulty];
    if (willCall) return { type: "pon", tileIds: pon.groups[0] };
  }

  const chi = find(actions, "chi");
  if (chi) {
    if (difficulty === "hard") {
      const group = pickBestChiGroup(hand, melds, chi.groups);
      if (shouldCallForHard(hand, melds, group)) return { type: "chi", tileIds: group };
    } else if (Math.random() < CHI_CALL_CHANCE[difficulty]) {
      const group = chi.groups[Math.floor(Math.random() * chi.groups.length)];
      return { type: "chi", tileIds: group };
    }
  }

  if (find(actions, "discard")) {
    let tile: Tile;
    if (difficulty === "hard") {
      const advice = suggestDiscard(hand, melds);
      tile = (advice && hand.find((t) => t.id === advice.tileId)) || pickDiscardTile(hand);
    } else if (difficulty === "easy" && Math.random() < EASY_RANDOM_DISCARD_CHANCE) {
      tile = hand[Math.floor(Math.random() * hand.length)];
    } else {
      tile = pickDiscardTile(hand);
    }
    return { type: "discard", tileId: tile.id };
  }

  return { type: "pass" };
}
