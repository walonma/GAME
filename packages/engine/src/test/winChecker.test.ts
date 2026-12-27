import { describe, it, expect } from "vitest";
import { isWinningHand, getWaitingTiles } from "../WinChecker";
import { hand, t } from "./testUtils";
import { Meld } from "@mahjong/shared";

describe("isWinningHand", () => {
  it("accepts a standard hand: 4 sequences + 1 triplet + pair (17 tiles, no melds)", () => {
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 5s5s5s 9p9p");
    expect(tiles.length).toBe(17);
    expect(isWinningHand(tiles, [])).toBe(true);
  });

  it("accepts all-triplets (碰碰胡) hand", () => {
    const tiles = hand("1m1m1m 5p5p5p 9s9s9s 2w2w2w 3d3d3d 7m7m");
    expect(isWinningHand(tiles, [])).toBe(true);
  });

  it("rejects a hand that is one tile short", () => {
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 5s5s 9p9p");
    expect(tiles.length).toBe(16);
    expect(isWinningHand(tiles, [])).toBe(false);
  });

  it("rejects a non-decomposable hand", () => {
    const tiles = hand("1m2m4m 5m5m6m 7m8m9m 1p2p3p 5s5s5s 9p9p");
    expect(isWinningHand(tiles, [])).toBe(false);
  });

  it("accounts for exposed melds reducing the sets needed from the concealed hand", () => {
    const melds: Meld[] = [
      { type: "pon", tiles: [t("dragon", 1), t("dragon", 1), t("dragon", 1)] },
      { type: "chi", tiles: [t("man", 1), t("man", 2), t("man", 3)] },
    ];
    // 5 - 2 melds = 3 sets needed + pair = 11 concealed tiles
    const tiles = hand("4m5m6m 7m8m9m 1p2p3p 9p9p");
    expect(tiles.length).toBe(11);
    expect(isWinningHand(tiles, melds)).toBe(true);
  });

  it("honors cannot form sequences", () => {
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 1w2w3w 9s9s");
    expect(tiles.length).toBe(17);
    expect(isWinningHand(tiles, [])).toBe(false);
  });

  it("flowers can never be part of a winning decomposition", () => {
    const tiles = [...hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 5s5s 9p9p"), t("flower", 1)];
    expect(tiles.length).toBe(17);
    expect(isWinningHand(tiles, [])).toBe(false);
  });
});

describe("getWaitingTiles", () => {
  it("finds a single edge-wait tile (邊張), e.g. 1m2m waiting on 3m", () => {
    // 4 complete sets + 1m2m (edge wait) + a pair.
    const preWinHand = hand("1m2m 4m5m6m 7m8m9m 1p2p3p 1s2s3s 9p9p");
    expect(preWinHand.length).toBe(16);
    const waits = getWaitingTiles(preWinHand, []);
    expect(waits).toEqual([{ suit: "man", value: 3 }]);
  });

  it("finds every waiting tile for a run wait, including a non-obvious re-chaining option", () => {
    // 2m3m looks like a simple two-sided wait (1m or 4m), but with 4m5m6m7m8m9m already in
    // hand, drawing a second 7m also completes it by re-chaining into 2-3-4 / 5-6-7 / 7-8-9.
    const preWinHand = hand("2m3m 4m5m6m 7m8m9m 1p2p3p 1s2s3s 9p9p");
    const waits = getWaitingTiles(preWinHand, []);
    const keys = waits.map((w) => `${w.suit}${w.value}`).sort();
    expect(keys).toEqual(["man1", "man4", "man7"]);
  });

  it("a shape that looks single-wait but isn't (小螺絲: 1m + 3x3m) actually waits on two tiles", () => {
    // 1m + 3m3m3m looks like it only waits on 2m, but it also completes via 1m1m (pair) +
    // 3m3m3m (triplet) - the classic non-unique-wait trap.
    const preWinHand = hand("1m 3m3m3m 4m5m6m 7m8m9m 1p2p3p 1s2s3s");
    expect(preWinHand.length).toBe(16);
    const waits = getWaitingTiles(preWinHand, []);
    expect(waits.length).toBeGreaterThan(1);
  });

  it("recognizes a tanki (單吊) pair-wait as a single tile", () => {
    const preWinHand = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 1s2s3s 9p");
    expect(preWinHand.length).toBe(16);
    const waits = getWaitingTiles(preWinHand, []);
    expect(waits).toEqual([{ suit: "pin", value: 9 }]);
  });
});
