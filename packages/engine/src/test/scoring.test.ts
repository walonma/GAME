import { describe, it, expect } from "vitest";
import { computeTai, taiTotal, dealerBonusTai, ScoringInput } from "../Scoring";
import { hand, t } from "./testUtils";

function baseInput(overrides: Partial<ScoringInput>): ScoringInput {
  return {
    seat: 1,
    dealerSeat: 0,
    roundWind: 1,
    dealerStreak: 0,
    concealedTiles: [],
    melds: [],
    winningTile: t("man", 1),
    selfDrawn: false,
    flowers: [],
    isUniqueWait: false,
    wonOnKongReplacement: false,
    wonOnLastTile: false,
    wonByRobbingKong: false,
    wonAsHeavenlyHand: false,
    wonAsEarthlyHand: false,
    wonAsHumanHand: false,
    ...overrides,
  };
}

function names(entries: ReturnType<typeof computeTai>): string[] {
  return entries.map((e) => e.name);
}

// 5 sequences (all man/pin), numbered pair, ron: should qualify for 平胡.
const ALL_SEQUENCE_HAND = "1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p6p 9p9p";

describe("computeTai", () => {
  it("scores a concealed all-sequence ron hand as 門清 + 平胡", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    expect(names(entries)).toContain("門清");
    expect(names(entries)).toContain("平胡");
    expect(names(entries)).not.toContain("碰碰胡");
  });

  it("平胡 does not apply to a self-drawn win (needs 非自摸)", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    const entries = computeTai(baseInput({ concealedTiles: tiles, selfDrawn: true }));
    expect(names(entries)).not.toContain("平胡");
    expect(names(entries)).toContain("不求人");
  });

  it("平胡 does not apply when the pair is an honor tile (需要無字)", () => {
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p6p 1w1w"); // pair = East wind
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    expect(names(entries)).not.toContain("平胡");
  });

  it("平胡 does not apply when holding any flower (需要無花)", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    const entries = computeTai(baseInput({ concealedTiles: tiles, flowers: [t("flower", 1)] }));
    expect(names(entries)).not.toContain("平胡");
  });

  it("平胡 does not apply to a unique wait (需要非獨聽)", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    const entries = computeTai(baseInput({ concealedTiles: tiles, isUniqueWait: true }));
    expect(names(entries)).not.toContain("平胡");
    expect(names(entries)).toContain("獨聽");
  });

  it("scores an all-triplet concealed hand as 碰碰胡 plus 五暗刻 (8台, not 16)", () => {
    const tiles = hand("1m1m1m 5p5p5p 9s9s9s 2w2w2w 3d3d3d 7m7m");
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    expect(names(entries)).toContain("碰碰胡");
    const wuAnKe = entries.find((e) => e.name === "五暗刻");
    expect(wuAnKe?.tai).toBe(8);
  });

  it("三暗刻 is worth 2 tai (not 3)", () => {
    // 3 concealed triplets (man1, pin5, sou9) + 1 sequence (sou1-3) + pair.
    const tiles = hand("1m1m1m 4m5m6m 5p5p5p 9s9s9s 1s2s3s 7p7p");
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    const sanAnKe = entries.find((e) => e.name === "三暗刻");
    expect(sanAnKe?.tai).toBe(2);
  });

  it("scores 清一色 for a single-suit hand with no honors", () => {
    const tiles = hand("1s2s3s 4s5s6s 7s8s9s 2s3s4s 5s6s7s 9s9s");
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    expect(names(entries)).toContain("清一色");
  });

  it("scores 混一色 for a single suit plus honors", () => {
    const tiles = hand("1s2s3s 4s5s6s 7s8s9s 2s3s4s 1w1w1w 9s9s");
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    expect(names(entries)).toContain("混一色");
  });

  it("scores 三元刻 (1 tai per triplet) when below the 小/大三元 threshold", () => {
    // Only 1 dragon triplet (中), not enough for 小三元.
    const tiles = hand("1d1d1d 4m5m6m 1p2p3p 7p8p9p 1s2s3s 9p9p");
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    const sanYuanKe = entries.find((e) => e.name === "三元刻");
    expect(sanYuanKe?.tai).toBe(1);
    expect(names(entries)).not.toContain("小三元");
    expect(names(entries)).not.toContain("大三元");
  });

  it("小三元 does not also stack the base 三元刻", () => {
    const tiles = hand("1d1d1d 2d2d2d 4m5m6m 1p2p3p 7p8p9p 3d3d");
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    expect(names(entries)).toContain("小三元");
    expect(names(entries)).not.toContain("三元刻");
  });

  it("scores 大三元 for three dragon triplets", () => {
    const tiles = hand("1d1d1d 2d2d2d 3d3d3d 4m5m6m 7p8p9p 9p9p");
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    expect(names(entries)).toContain("大三元");
  });

  it("scores 門風刻 and 圈風刻 independently, stacking when seat wind == round wind", () => {
    // Seat 0 (East) during East round holding an East-wind triplet gets both bonuses.
    const tiles = hand("1w1w1w 4m5m6m 1p2p3p 7p8p9p 1s2s3s 3d3d");
    expect(tiles.length).toBe(17);
    const entries = computeTai(baseInput({ concealedTiles: tiles, seat: 0, roundWind: 1 }));
    expect(names(entries)).toContain("門風刻");
    expect(names(entries)).toContain("圈風刻");
  });

  it("小四喜 stacks with 門風刻/圈風刻 for whichever triplet matches", () => {
    const tiles = hand("1w1w1w 2w2w2w 3w3w3w 4m5m6m 7p8p9p 4w4w");
    expect(tiles.length).toBe(17);
    // Seat 0 = East (matches the 1w triplet); round wind = East too.
    const entries = computeTai(baseInput({ concealedTiles: tiles, seat: 0, roundWind: 1 }));
    expect(names(entries)).toContain("小四喜");
    expect(names(entries)).toContain("門風刻");
    expect(names(entries)).toContain("圈風刻");
  });

  it("不求人 adds on top of 門清+自摸 for a concealed self-draw", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    const entries = computeTai(baseInput({ concealedTiles: tiles, selfDrawn: true, seat: 1, dealerSeat: 0 }));
    expect(names(entries)).toEqual(expect.arrayContaining(["門清", "自摸", "不求人"]));
  });

  it("全求人 (2台) only applies to a ron win with all 5 sets melded; 半求人 (1台) is its self-draw counterpart", () => {
    const melds = [
      { type: "pon" as const, tiles: [t("dragon", 1), t("dragon", 1), t("dragon", 1)] },
      { type: "pon" as const, tiles: [t("wind", 1), t("wind", 1), t("wind", 1)] },
      { type: "chi" as const, tiles: [t("man", 1), t("man", 2), t("man", 3)] },
      { type: "chi" as const, tiles: [t("pin", 4), t("pin", 5), t("pin", 6)] },
      { type: "chi" as const, tiles: [t("sou", 7), t("sou", 8), t("sou", 9)] },
    ];
    const pair = [t("man", 9), t("man", 9)];

    const ron = computeTai(baseInput({ concealedTiles: pair, melds, selfDrawn: false }));
    expect(names(ron)).toContain("全求人");
    expect(names(ron)).not.toContain("半求人");

    const tsumo = computeTai(baseInput({ concealedTiles: pair, melds, selfDrawn: true }));
    expect(names(tsumo)).toContain("半求人");
    expect(names(tsumo)).not.toContain("全求人");
  });

  it("槓上開花 / 海底撈月 / 河底撈魚 / 搶槓 are named correctly", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    const kongFlower = computeTai(baseInput({ concealedTiles: tiles, selfDrawn: true, wonOnKongReplacement: true }));
    expect(names(kongFlower)).toContain("槓上開花");

    const seaBottomTsumo = computeTai(baseInput({ concealedTiles: tiles, selfDrawn: true, wonOnLastTile: true }));
    expect(names(seaBottomTsumo)).toContain("海底撈月");

    const seaBottomRon = computeTai(baseInput({ concealedTiles: tiles, selfDrawn: false, wonOnLastTile: true }));
    expect(names(seaBottomRon)).toContain("河底撈魚");

    const robbed = computeTai(baseInput({ concealedTiles: tiles, selfDrawn: false, wonByRobbingKong: true }));
    expect(names(robbed)).toContain("搶槓");
  });

  it("scores 天胡/地胡/人胡 when flagged", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    const tian = computeTai(baseInput({ concealedTiles: tiles, selfDrawn: true, wonAsHeavenlyHand: true }));
    expect(tian.find((e) => e.name === "天胡")?.tai).toBe(24);

    const di = computeTai(baseInput({ concealedTiles: tiles, selfDrawn: true, wonAsEarthlyHand: true }));
    expect(di.find((e) => e.name === "地胡")?.tai).toBe(16);

    const ren = computeTai(baseInput({ concealedTiles: tiles, selfDrawn: false, wonAsHumanHand: true }));
    expect(ren.find((e) => e.name === "人胡")?.tai).toBe(16);
  });

  it("莊家 tai follows the 2n+1 streak formula", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    for (const streak of [0, 1, 2, 3]) {
      const entries = computeTai(baseInput({ concealedTiles: tiles, seat: 0, dealerSeat: 0, dealerStreak: streak }));
      expect(entries.find((e) => e.name === "莊家")?.tai).toBe(dealerBonusTai(streak));
    }
    expect(dealerBonusTai(0)).toBe(1);
    expect(dealerBonusTai(1)).toBe(3);
    expect(dealerBonusTai(2)).toBe(5);
  });

  it("only seat-matching flowers (正花) count, not every flower held", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    // Flower value 1 (梅) and 5 (春) both belong to seat 0 (East).
    const matching = computeTai(baseInput({ concealedTiles: tiles, seat: 0, flowers: [t("flower", 1), t("flower", 5)] }));
    expect(matching.find((e) => e.name === "正花")?.tai).toBe(2);

    // Same two flowers, but held by seat 1 (South) - neither matches, so no 正花 at all.
    const nonMatching = computeTai(baseInput({ concealedTiles: tiles, seat: 1, flowers: [t("flower", 1), t("flower", 5)] }));
    expect(names(nonMatching)).not.toContain("正花");
  });

  it("花槓 awards a bonus for collecting a complete flower set regardless of seat match", () => {
    const tiles = hand(ALL_SEQUENCE_HAND);
    const entries = computeTai(
      baseInput({ concealedTiles: tiles, seat: 1, flowers: [t("flower", 1), t("flower", 2), t("flower", 3), t("flower", 4)] })
    );
    expect(names(entries)).toContain("花槓（梅蘭竹菊）");
  });

  it("returns an empty breakdown (0 tai) for a non-winning hand", () => {
    const tiles = hand("1m2m4m 5m5m6m 7m8m9m 1p2p3p 5s5s5s 9p9p");
    const entries = computeTai(baseInput({ concealedTiles: tiles }));
    expect(taiTotal(entries)).toBe(0);
  });
});
