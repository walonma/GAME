import { Tile, Meld, flowerOwnerSeat } from "@mahjong/shared";
import { decomposeWinningHand } from "./WinChecker";

export interface ScoringInput {
  seat: number;
  dealerSeat: number;
  roundWind: number; // 1 = East (圈風); this engine only ever plays East round
  /** Prior consecutive hands the current dealer has already defended (0 on a dealer's first hand). */
  dealerStreak: number;
  concealedTiles: Tile[]; // hand including the winning tile
  melds: Meld[];
  winningTile: Tile;
  selfDrawn: boolean;
  flowers: Tile[];
  /** True if, just before the winning tile, the hand was waiting on exactly one tile type (獨聽). */
  isUniqueWait: boolean;
  wonOnKongReplacement: boolean; // 槓上開花 (also covers a flower-reveal replacement, but never an exposed kong's)
  wonOnLastTile: boolean; // 海底撈月 (self-draw) / 河底撈魚 (ron) - named by selfDrawn
  wonByRobbingKong: boolean; // 搶槓
  wonAsHeavenlyHand: boolean; // 天胡
  wonAsEarthlyHand: boolean; // 地胡
  wonAsHumanHand: boolean; // 人胡
}

export interface TaiEntry {
  name: string;
  tai: number;
}

/** 總分 = 底 + 台分 × 台數 (a common convention; see README for why these specific values). */
const BASE_POINTS = 100;
const POINTS_PER_TAI = 20;
/** House rule: a hand needs at least this many tai (excluding flowers) to be declared. */
export const MIN_TAI_TO_WIN = 1;

function isOpenMeld(m: Meld): boolean {
  return m.type === "chi" || m.type === "pon" || m.type === "kong-exposed" || m.type === "kong-added";
}

/** The current dealer's bonus tai: 莊家 alone = 1 (streak 0), 連n拉n = 2n+1. */
export function dealerBonusTai(dealerStreak: number): number {
  return 2 * dealerStreak + 1;
}

/**
 * Computes the tai (台) breakdown for a winning hand, from the winner's own perspective
 * (i.e. including the 莊家 bonus only when the winner themselves is the dealer - a payer who
 * happens to be the dealer while someone else wins pays an additional dealer-bonus amount
 * that MahjongGame adds directly to that payer's point total, not shown here).
 *
 * Implements the common/major patterns of Taiwan (16-tile) mahjong scoring per the rule
 * reference used for this engine; obscure/regional patterns are intentionally out of scope
 * for this MVP (see README) - notably no 天聽/地聽/Migi declared-ready system, and no
 * 七搶一/八仙過海 (collecting 7-8 flowers triggering an automatic win).
 */
export function computeTai(input: ScoringInput): TaiEntry[] {
  const { melds, concealedTiles, seat, dealerSeat, selfDrawn, flowers } = input;
  const decomposed = decomposeWinningHand(concealedTiles, melds);
  const entries: TaiEntry[] = [];
  if (!decomposed) return entries; // not actually a winning hand

  const allSets = [
    ...decomposed.sets.map((s) => ({ suit: s.suit, value: s.value, type: s.type as "triplet" | "sequence" })),
    ...melds.map((m) => ({
      suit: m.tiles[0].suit,
      value: m.tiles[0].value,
      type: (m.type === "chi" ? "sequence" : "triplet") as "triplet" | "sequence",
    })),
  ];
  const concealedTripletCount =
    decomposed.sets.filter((s) => s.type === "triplet").length +
    melds.filter((m) => m.type === "kong-concealed").length;
  const totalTripletCount = allSets.filter((s) => s.type === "triplet").length;
  const totalSequenceCount = allSets.filter((s) => s.type === "sequence").length;
  const isFullyConcealed = melds.every((m) => !isOpenMeld(m));

  const suits = new Set(allSets.map((s) => s.suit));
  suits.add(decomposed.pair.suit);
  const numberedSuits = new Set([...suits].filter((s) => s === "man" || s === "pin" || s === "sou"));
  const honorSuits = new Set([...suits].filter((s) => s === "wind" || s === "dragon"));

  const dragonTriplets = allSets.filter((s) => s.type === "triplet" && s.suit === "dragon").length;
  const windTripletValues = allSets.filter((s) => s.type === "triplet" && s.suit === "wind").map((s) => s.value);
  const hasDragonPair = decomposed.pair.suit === "dragon";
  const hasWindPair = decomposed.pair.suit === "wind";

  // ---- Basic patterns ----
  const isPinfu =
    isFullyConcealed &&
    totalSequenceCount === 5 &&
    !selfDrawn &&
    !input.isUniqueWait &&
    flowers.length === 0 &&
    decomposed.pair.suit !== "wind" &&
    decomposed.pair.suit !== "dragon";

  if (isFullyConcealed) entries.push({ name: "門清", tai: 1 });
  if (selfDrawn) entries.push({ name: "自摸", tai: 1 });
  if (isFullyConcealed && selfDrawn) entries.push({ name: "不求人", tai: 1 });
  if (isPinfu) entries.push({ name: "平胡", tai: 2 });
  if (totalTripletCount === 5) entries.push({ name: "碰碰胡", tai: 4 });
  if (input.isUniqueWait) entries.push({ name: "獨聽", tai: 1 });

  // ---- Concealed triplet count ----
  if (concealedTripletCount === 5) entries.push({ name: "五暗刻", tai: 8 });
  else if (concealedTripletCount === 4) entries.push({ name: "四暗刻", tai: 5 });
  else if (concealedTripletCount === 3) entries.push({ name: "三暗刻", tai: 2 });

  // ---- Suit purity ----
  if (honorSuits.size > 0 && numberedSuits.size === 0) {
    entries.push({ name: "字一色", tai: 16 });
  } else if (numberedSuits.size === 1 && honorSuits.size === 0) {
    entries.push({ name: "清一色", tai: 8 });
  } else if (numberedSuits.size === 1 && honorSuits.size > 0) {
    entries.push({ name: "混一色", tai: 4 });
  }

  // ---- Dragons: 小/大三元 subsume the base 三元刻; otherwise count triplets individually ----
  if (dragonTriplets === 3) entries.push({ name: "大三元", tai: 8 });
  else if (dragonTriplets === 2 && hasDragonPair) entries.push({ name: "小三元", tai: 4 });
  else if (dragonTriplets >= 1) entries.push({ name: "三元刻", tai: dragonTriplets });

  // ---- Winds: 門風/圈風 stack on top of 小四喜 (but not 大四喜, which already includes both) ----
  if (windTripletValues.length === 4) {
    entries.push({ name: "大四喜", tai: 16 });
  } else {
    if (windTripletValues.length === 3 && hasWindPair) entries.push({ name: "小四喜", tai: 8 });
    const ownSeatWind = seat + 1;
    if (windTripletValues.includes(ownSeatWind)) entries.push({ name: "門風刻", tai: 1 });
    if (windTripletValues.includes(input.roundWind)) entries.push({ name: "圈風刻", tai: 1 });
  }

  // ---- Fully-called hand: all 5 sets exposed, only the pair was ever concealed (只剩一張) ----
  if (melds.length === 5) {
    if (!selfDrawn) entries.push({ name: "全求人", tai: 2 });
    else entries.push({ name: "半求人", tai: 1 });
  }

  // ---- Situational ----
  if (input.wonOnKongReplacement) entries.push({ name: "槓上開花", tai: 1 });
  if (input.wonOnLastTile) entries.push({ name: selfDrawn ? "海底撈月" : "河底撈魚", tai: 1 });
  if (input.wonByRobbingKong) entries.push({ name: "搶槓", tai: 1 });
  if (input.wonAsHeavenlyHand) entries.push({ name: "天胡", tai: 24 });
  if (input.wonAsEarthlyHand) entries.push({ name: "地胡", tai: 16 });
  if (input.wonAsHumanHand) entries.push({ name: "人胡", tai: 16 });
  if (seat === dealerSeat) entries.push({ name: "莊家", tai: dealerBonusTai(input.dealerStreak) });

  // ---- Flowers: only seat-matching ones count, plus a bonus for a complete set of 4 ----
  const ownFlowerCount = flowers.filter((f) => flowerOwnerSeat(f) === seat).length;
  if (ownFlowerCount > 0) entries.push({ name: "正花", tai: ownFlowerCount });
  const flowerValues = new Set(flowers.map((f) => f.value));
  if ([1, 2, 3, 4].every((v) => flowerValues.has(v))) entries.push({ name: "花槓（梅蘭竹菊）", tai: 1 });
  if ([5, 6, 7, 8].every((v) => flowerValues.has(v))) entries.push({ name: "花槓（春夏秋冬）", tai: 1 });

  return entries;
}

export function taiTotal(entries: TaiEntry[]): number {
  return entries.reduce((sum, e) => sum + e.tai, 0);
}

/** Points transferred per losing player, before any per-payer dealer adjustment. */
export function pointsForTai(tai: number): number {
  return BASE_POINTS + POINTS_PER_TAI * tai;
}

export { POINTS_PER_TAI, BASE_POINTS };
