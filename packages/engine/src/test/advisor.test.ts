import { describe, it, expect } from "vitest";
import { calculateShanten, suggestDiscard } from "../Advisor";
import { hand } from "./testUtils";
import { Meld } from "@mahjong/shared";

describe("calculateShanten", () => {
  it("recognizes tenpai via a two-sided run wait", () => {
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p 9s9s");
    expect(tiles.length).toBe(16);
    expect(calculateShanten(tiles, [])).toBe(0);
  });

  it("recognizes tenpai via a tanki (single leftover tile) pair-wait", () => {
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p6p 9s");
    expect(tiles.length).toBe(16);
    expect(calculateShanten(tiles, [])).toBe(0);
  });

  it("is 1-shanten when a partial run and two separate isolated tiles remain (not tenpai)", () => {
    // 4 complete sets + one partial run (4p5p) + two isolated singles (9s, 1w) - completing
    // the partial reaches tenpai via a tanki wait on whichever single is kept, so this is
    // exactly 1 exchange away from tenpai, not 2 (the leftover singles are free tanki fodder).
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p 9s 1w");
    expect(tiles.length).toBe(16);
    expect(calculateShanten(tiles, [])).toBe(1);
  });

  it("counts multiple exchanges needed when several sets still need completing", () => {
    // 2 complete sets + 3 partials (1 of which is the pair) + 2 isolated singles.
    const tiles = hand("1m2m3m 4m5m6m 1p2p 4p5p 7s8s 9s9s 1w 2w");
    expect(tiles.length).toBe(16);
    expect(calculateShanten(tiles, [])).toBe(2);
  });

  it("accounts for exposed melds reducing the sets needed", () => {
    const melds: Meld[] = [
      { type: "pon", tiles: hand("1d1d1d") },
      { type: "chi", tiles: hand("1m2m3m") },
    ];
    // 5 - 2 melds = 3 sets needed + pair => tenpai needs 3*3+1 = 10 concealed tiles.
    const tiles = hand("4m5m6m 7m8m9m 1p2p 9s9s");
    expect(tiles.length).toBe(10);
    expect(calculateShanten(tiles, melds)).toBe(0);
  });

  it("treats an already-complete hand as shanten 0, not negative", () => {
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p6p 9s9s");
    expect(tiles.length).toBe(17);
    expect(calculateShanten(tiles, [])).toBe(0);
  });
});

describe("suggestDiscard", () => {
  it("recommends the discard that reaches tenpai over ones that don't", () => {
    // Drop the useless 1w and keep the tenpai shape (waiting on 3p/6p).
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p 9s9s 1w");
    expect(tiles.length).toBe(17);
    const advice = suggestDiscard(tiles, []);
    expect(advice).not.toBeNull();
    expect(advice!.suit).toBe("wind");
    expect(advice!.value).toBe(1);
    expect(advice!.shantenAfter).toBe(0);
    const waitKeys = advice!.waitingTiles.map((w) => `${w.suit}${w.value}`).sort();
    expect(waitKeys).toEqual(["pin3", "pin6"]);
    expect(advice!.reason).toContain("聽牌");
  });

  it("flags an isolated tile in the reasoning", () => {
    const tiles = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p 9s9s 1w");
    const advice = suggestDiscard(tiles, []);
    expect(advice!.isIsolated).toBe(true);
  });
});
