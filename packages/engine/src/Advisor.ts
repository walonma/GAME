import { Tile, Suit, Meld, isSameTileType, isNumbered, tileLabel } from "@mahjong/shared";
import { getWaitingTiles } from "./WinChecker";

const SUIT_ORDER: Record<Suit, number> = { man: 0, pin: 1, sou: 2, wind: 3, dragon: 4, flower: 9 };

function sortKey(suit: Suit, value: number): number {
  return SUIT_ORDER[suit] * 100 + value;
}

type CountMap = Map<number, { suit: Suit; value: number; count: number }>;

function buildCounts(tiles: Tile[]): CountMap {
  const m: CountMap = new Map();
  for (const t of tiles) {
    if (t.suit === "flower") continue;
    const k = sortKey(t.suit, t.value);
    const existing = m.get(k);
    if (existing) existing.count++;
    else m.set(k, { suit: t.suit, value: t.value, count: 1 });
  }
  return m;
}

function isNumberedSuit(suit: Suit): boolean {
  return suit === "man" || suit === "pin" || suit === "sou";
}

/**
 * Minimum number of tile exchanges needed to reach tenpai (0 = already tenpai), using the
 * standard "sets + partial-sets + one pair" decomposition, generalized from 4 sets (riichi)
 * to the 5 sets this 16-tile variant needs. Explores every way of grouping the tiles into
 * complete sets, partial sets (pairs, two-sided/closed runs, pair-as-eye) via backtracking,
 * memoized on (remaining tile counts, whether a pair's already been secured) - without this,
 * a scattered hand with several repeated/symmetric tile groups can revisit the same leftover
 * state through many different branch orderings, which was measured taking up to ~1s on a
 * worst-case 17-tile hand; memoizing collapses that back down to low single-digit milliseconds.
 */
export function calculateShanten(concealedTiles: Tile[], melds: Meld[]): number {
  const setsNeeded = 5 - melds.length;
  if (setsNeeded < 0) return 99;
  const counts = buildCounts(concealedTiles);
  const handSize = concealedTiles.filter((t) => t.suit !== "flower").length;

  // Memoized per (counts snapshot, pair-already-secured?) -> set of reachable
  // "deltaSets,deltaPartials,finalHasPair" triples achievable from this state onward.
  const memo = new Map<string, Set<string>>();

  function countsKey(): string {
    const parts: string[] = [];
    for (const [k, v] of counts) if (v.count > 0) parts.push(`${k}:${v.count}`);
    parts.sort();
    return parts.join(",");
  }

  function explore(pairAlreadyFound: boolean): Set<string> {
    const memoKey = (pairAlreadyFound ? "P|" : "N|") + countsKey();
    const cached = memo.get(memoKey);
    if (cached) return cached;

    let smallestKey: number | undefined;
    for (const [k, v] of counts) {
      if (v.count > 0 && (smallestKey === undefined || k < smallestKey)) smallestKey = k;
    }

    const results = new Set<string>();
    function record(deltaSets: number, deltaPartials: number, finalHasPair: boolean) {
      results.add(`${deltaSets},${deltaPartials},${finalHasPair ? 1 : 0}`);
    }

    if (smallestKey === undefined) {
      record(0, 0, pairAlreadyFound);
      memo.set(memoKey, results);
      return results;
    }

    const entry = counts.get(smallestKey)!;

    function withBranch(deduct: () => void, restore: () => void, addSets: number, addPartials: number, becomesPair: boolean) {
      deduct();
      const child = explore(becomesPair || pairAlreadyFound);
      for (const s of child) {
        const [cs, cp, chp] = s.split(",").map(Number);
        record(cs + addSets, cp + addPartials, chp === 1);
      }
      restore();
    }

    if (entry.count >= 3) {
      entry.count -= 3;
      withBranch(
        () => {},
        () => {},
        1,
        0,
        false
      );
      entry.count += 3;
    }

    if (isNumberedSuit(entry.suit) && entry.value <= 7) {
      const e2 = counts.get(sortKey(entry.suit, entry.value + 1));
      const e3 = counts.get(sortKey(entry.suit, entry.value + 2));
      if (e2 && e2.count > 0 && e3 && e3.count > 0) {
        withBranch(
          () => {
            entry.count -= 1;
            e2.count -= 1;
            e3.count -= 1;
          },
          () => {
            entry.count += 1;
            e2.count += 1;
            e3.count += 1;
          },
          1,
          0,
          false
        );
      }
    }

    if (entry.count >= 2 && !pairAlreadyFound) {
      withBranch(
        () => (entry.count -= 2),
        () => (entry.count += 2),
        0,
        0,
        true
      );
    }

    if (entry.count >= 2) {
      withBranch(
        () => (entry.count -= 2),
        () => (entry.count += 2),
        0,
        1,
        false
      );
    }

    if (isNumberedSuit(entry.suit) && entry.value <= 8) {
      const e2 = counts.get(sortKey(entry.suit, entry.value + 1));
      if (e2 && e2.count > 0) {
        withBranch(
          () => {
            entry.count -= 1;
            e2.count -= 1;
          },
          () => {
            entry.count += 1;
            e2.count += 1;
          },
          0,
          1,
          false
        );
      }
    }

    if (isNumberedSuit(entry.suit) && entry.value <= 7) {
      const e3 = counts.get(sortKey(entry.suit, entry.value + 2));
      if (e3 && e3.count > 0) {
        withBranch(
          () => {
            entry.count -= 1;
            e3.count -= 1;
          },
          () => {
            entry.count += 1;
            e3.count += 1;
          },
          0,
          1,
          false
        );
      }
    }

    // skip: consume one copy and treat it as an isolated/leftover tile.
    withBranch(
      () => (entry.count -= 1),
      () => (entry.count += 1),
      0,
      0,
      false
    );

    memo.set(memoKey, results);
    return results;
  }

  let best = Infinity;
  for (const s of explore(false)) {
    const [sets, partials, hp] = s.split(",").map(Number);
    const hasPair = hp === 1;
    const effSets = Math.min(sets, setsNeeded);
    const effPartials = Math.min(partials, setsNeeded - effSets);
    let shanten = 2 * (setsNeeded - effSets) - effPartials - (hasPair ? 1 : 0);
    // A lone leftover tile can always serve as a free tanki (pair-wait) candidate - it costs
    // nothing extra since it's already sitting in the hand. The "need one more exchange for a
    // pair" penalty only applies when every tile got fully absorbed into sets/partials/the pair
    // and NONE are left spare to serve that role.
    const leftover = handSize - 3 * sets - 2 * partials - (hasPair ? 2 : 0);
    if (!hasPair && leftover <= 0) shanten += 1;
    if (shanten < best) best = shanten;
  }
  return Math.max(0, best);
}

function removeOneInstance(tiles: Tile[], target: Tile): Tile[] {
  const idx = tiles.findIndex((t) => t.id === target.id);
  if (idx < 0) return tiles;
  return [...tiles.slice(0, idx), ...tiles.slice(idx + 1)];
}

const ALL_TILE_TYPES: { suit: Suit; value: number }[] = [
  ...(["man", "pin", "sou"] as const).flatMap((suit) => Array.from({ length: 9 }, (_, i) => ({ suit, value: i + 1 }))),
  ...Array.from({ length: 4 }, (_, i) => ({ suit: "wind" as const, value: i + 1 })),
  ...Array.from({ length: 3 }, (_, i) => ({ suit: "dragon" as const, value: i + 1 })),
];

function uniqueCandidates(hand: Tile[]): Tile[] {
  const seen = new Set<string>();
  const out: Tile[] = [];
  for (const t of hand) {
    const key = `${t.suit}${t.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

/** Tile types that, if drawn next, would let some discard reduce shanten below `baseShanten`.
 * calculateShanten already finds the globally optimal set/partial/pair decomposition over
 * whatever tiles it's given, leaving any excess as "leftover" exactly as a discard would -
 * so checking the 17-tile shanten directly is equivalent to (and much cheaper than) trying
 * every possible discard back down to 16 and taking the best, which is what this used to do. */
function ukeireTiles(hand16: Tile[], melds: Meld[], baseShanten: number): { suit: Suit; value: number }[] {
  const out: { suit: Suit; value: number }[] = [];
  for (const cand of ALL_TILE_TYPES) {
    const trial17 = [...hand16, { id: "probe", suit: cand.suit, value: cand.value }];
    const after = calculateShanten(trial17, melds);
    if (after < baseShanten) out.push(cand);
  }
  return out;
}

function isIsolatedTile(rep: Tile, hand: Tile[]): boolean {
  const sameType = hand.filter((t) => isSameTileType(t, rep));
  if (sameType.length >= 2) return false;
  if (!isNumbered(rep)) return true;
  return !hand.some((t) => t.suit === rep.suit && t.value !== rep.value && Math.abs(t.value - rep.value) <= 2);
}

export interface DiscardAdvice {
  tileId: string;
  suit: Suit;
  value: number;
  shantenAfter: number;
  /** Meaningful only when shantenAfter === 0: the tile types that would complete the hand. */
  waitingTiles: { suit: Suit; value: number }[];
  /** Meaningful only when shantenAfter > 0: tile types that would advance the hand further. */
  ukeireTiles: { suit: Suit; value: number }[];
  isIsolated: boolean;
  reason: string;
}

function buildReason(best: { suit: Suit; value: number; shantenAfter: number; waitingTiles: { suit: Suit; value: number }[]; ukeireTiles: { suit: Suit; value: number }[]; isIsolated: boolean }): string {
  const label = tileLabel(best);
  if (best.shantenAfter === 0) {
    const waitLabels = best.waitingTiles.map((w) => tileLabel(w)).join("、");
    const kinds = best.waitingTiles.length;
    let text = `打出 ${label} 後就聽牌了！聽 ${waitLabels}${kinds > 1 ? `（共 ${kinds} 種牌都能胡）` : ""}。`;
    if (best.isIsolated) text += `這張在手上也是孤張，留著組不成任何搭子，兩個理由都支持打這張。`;
    return text;
  }
  let text = `打出 ${label} 後，手牌還差 ${best.shantenAfter} 巡才能聽牌，是目前效率最高的選擇`;
  if (best.ukeireTiles.length > 0) {
    text += `（接下來摸到 ${best.ukeireTiles.length} 種牌都能讓手牌更進一步）`;
  }
  text += "。";
  if (best.isIsolated) {
    text += `這張跟手上其他牌湊不成對子、順子或搭子，留著也幫不上忙。`;
  } else {
    text += `手上其他牌已經有更好的搭子值得優先留著。`;
  }
  return text;
}

/**
 * Suggests the best tile to discard right now, with a human-readable explanation covering
 * both the resulting shanten/wait (probability-flavored: how many tile kinds would complete
 * or advance the hand) and simple hand-shape reasoning (e.g. "this tile is isolated").
 * Pure hand-shape reasoning only - it has no notion of what's visible on the table, so it
 * can't say how many of a given tile are still "live"; callers can combine its `waitingTiles`
 * / `ukeireTiles` lists with their own visibility info for that.
 */
export function suggestDiscard(hand: Tile[], melds: Meld[]): DiscardAdvice | null {
  if (hand.length === 0) return null;
  const candidates = uniqueCandidates(hand);

  const withShanten = candidates.map((rep) => {
    const after = removeOneInstance(hand, rep);
    return { rep, after, shantenAfter: calculateShanten(after, melds) };
  });

  const minShanten = Math.min(...withShanten.map((c) => c.shantenAfter));
  const tied = withShanten.filter((c) => c.shantenAfter === minShanten);

  const detailed = tied.map((c) => {
    const waitingTiles = minShanten === 0 ? getWaitingTiles(c.after, melds) : [];
    const ukeire = minShanten > 0 ? ukeireTiles(c.after, melds, minShanten) : [];
    const isIsolated = isIsolatedTile(c.rep, hand);
    return { ...c, waitingTiles, ukeireTiles: ukeire, isIsolated };
  });

  detailed.sort((a, b) => {
    if (minShanten === 0) {
      if (a.waitingTiles.length !== b.waitingTiles.length) return b.waitingTiles.length - a.waitingTiles.length;
    } else {
      if (a.ukeireTiles.length !== b.ukeireTiles.length) return b.ukeireTiles.length - a.ukeireTiles.length;
    }
    if (a.isIsolated !== b.isIsolated) return a.isIsolated ? -1 : 1;
    return sortKey(a.rep.suit, a.rep.value) - sortKey(b.rep.suit, b.rep.value);
  });

  const best = detailed[0];
  const summary = {
    suit: best.rep.suit,
    value: best.rep.value,
    shantenAfter: best.shantenAfter,
    waitingTiles: best.waitingTiles,
    ukeireTiles: best.ukeireTiles,
    isIsolated: best.isIsolated,
  };
  return {
    tileId: best.rep.id,
    ...summary,
    reason: buildReason(summary),
  };
}
