import { describe, it, expect, vi, afterEach } from "vitest";
import { chooseBotAction } from "../Bot";
import { calculateShanten } from "../Advisor";
import { MahjongGame } from "../MahjongGame";
import { hand, t } from "./testUtils";
import { LegalAction } from "@mahjong/shared";

function freshGame() {
  const g = new MahjongGame(["East", "South", "West", "North"]);
  g.startHand({ dealerSeat: 0, roundWind: 1, handNumber: 1 });
  return g;
}

describe("chooseBotAction", () => {
  it("always takes a winning hand instead of discarding", () => {
    const g = freshGame();
    g.players[0].hand = hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p6p 9p9p");
    const action = chooseBotAction(g, 0);
    expect(action).toEqual({ type: "hu" });
  });

  it("always claims an available kong over passing", () => {
    const g = freshGame();
    g.players[0].hand = [...hand("3s3s3s3s"), ...hand("1m1m1m 2m2m2m 3m3m3m 4m4m4m")];
    const action = chooseBotAction(g, 0);
    expect(action.type).toBe("kong");
  });

  it("discards a lone honor tile before an isolated numbered tile or a paired tile", () => {
    const g = freshGame();
    // 1w is a lone honor (worst to keep), 5m is isolated (no neighbors), 9m9m is a pair (best to keep).
    g.players[0].hand = [t("wind", 1), t("man", 5), t("man", 9), t("man", 9), ...hand("1p2p3p 4p5p6p 7p8p9p")];
    const action = chooseBotAction(g, 0);
    expect(action).toEqual({ type: "discard", tileId: g.players[0].hand[0].id });
    expect(g.players[0].hand[0].suit).toBe("wind");
  });

  it("prefers to keep a tile with run-potential neighbors over a fully isolated one", () => {
    const g = freshGame();
    // 5m has a neighbor (4m) giving it run-potential; 1m/9m style isolated pin (no neighbors) should go first.
    g.players[0].hand = [t("pin", 1), t("man", 4), t("man", 5), t("man", 9), t("man", 9), ...hand("1s2s3s 4s5s6s")];
    const action = chooseBotAction(g, 0);
    expect(action.type).toBe("discard");
    if (action.type === "discard") {
      const discarded = g.players[0].hand.find((x) => x.id === action.tileId)!;
      expect(discarded.suit).toBe("pin");
      expect(discarded.value).toBe(1);
    }
  });

  it("falls back to pass when no legal action exists for that seat", () => {
    const g = freshGame();
    // Seat 1 hasn't drawn/discarded and there's no pending claim window - nothing to do.
    const action = chooseBotAction(g, 1);
    expect(action).toEqual({ type: "pass" });
  });

  describe("hard difficulty", () => {
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("never discards a worse tile than the plain heuristic would, across varied hand shapes", () => {
      // hard always asks suggestDiscard for the literal minimum-shanten discard over every
      // candidate - the plain heuristic (used by normal/easy) is just one specific candidate
      // out of that same search space, so hard can never land on a strictly worse result. This
      // checks that guarantee holds across several differently-shaped 17-tile hands rather than
      // relying on one hand-picked example (a lone-honor-vs-partial case was tried here, but on
      // this shanten model a spare single is never worse to cut than any other spare single, so
      // no strict divergence actually exists for that shape - see the chi-call tests below for
      // a case where hard really does play differently, and provably better).
      const sampleHands = [
        hand("1m2m3m 4m5m6m 7m8m9m 1p2p3p 4p5p 6s7s 1w"),
        [t("wind", 1), t("man", 5), t("man", 9), t("man", 9), ...hand("1p2p3p 4p5p6p 7p8p9p")],
        [t("pin", 1), t("man", 4), t("man", 5), t("man", 9), t("man", 9), ...hand("1s2s3s 4s5s6s")],
        [t("dragon", 1), t("dragon", 2), ...hand("1m2m3m 4m5m6m 1p2p3p 4p5p6p 7s8s")],
      ];

      function shantenAfterDiscard(g: MahjongGame, tileId: string) {
        const remaining = g.players[0].hand.filter((x) => x.id !== tileId);
        return calculateShanten(remaining, []);
      }

      for (const sampleHand of sampleHands) {
        const g = freshGame();
        g.players[0].hand = sampleHand;
        const normalAction = chooseBotAction(g, 0, "normal");
        const hardAction = chooseBotAction(g, 0, "hard");
        expect(normalAction.type).toBe("discard");
        expect(hardAction.type).toBe("discard");
        const normalShanten = normalAction.type === "discard" ? shantenAfterDiscard(g, normalAction.tileId) : Infinity;
        const hardShanten = hardAction.type === "discard" ? shantenAfterDiscard(g, hardAction.tileId) : Infinity;
        expect(hardShanten).toBeLessThanOrEqual(normalShanten);
      }
    });

    it("calls chi when doing so provably shortens the road to tenpai", () => {
      const g = freshGame();
      g.players[0].hand = [t("man", 5), ...hand("1p1p1p 2p2p2p 3p3p3p 4p4p4p")];
      // 3 complete runs + a pair + an unrelated 1s2s partial already fill this hand's set/partial
      // budget, so the 4m/6m kanchan shape sits unused (merely isolated weight) until it's
      // actually called - calling it converts straight to tenpai (1-shanten -> tenpai).
      g.players[1].hand = [t("man", 4), t("man", 6), t("wind", 1), ...hand("1p2p3p 4p5p6p 7p8p9p 1s2s 9s9s")];
      g.players[2].hand = [];
      g.players[3].hand = [];

      g.handleAction(0, { type: "discard", tileId: g.players[0].hand[0].id });
      const chiAction = g.getLegalActionsFor(1).find((a) => a.type === "chi") as Extract<LegalAction, { type: "chi" }>;
      expect(chiAction).toBeTruthy();

      vi.spyOn(Math, "random").mockReturnValue(0); // always below the "it helps" call threshold
      const action = chooseBotAction(g, 1, "hard");
      expect(action).toEqual({ type: "chi", tileIds: chiAction.groups[0] });
    });

    it("skips a chi call that wouldn't actually improve on the wait it already has", () => {
      const g = freshGame();
      g.players[0].hand = [t("man", 5), ...hand("1p1p1p 2p2p2p 3p3p3p 4p4p4p")];
      // Here the 4m/6m kanchan is the hand's ONLY remaining wait (3 sets + a pair already fill
      // the rest), so it's already counted as tenpai before the call - calling just swaps a
      // concealed wait for an identical exposed one, no shanten improvement at all.
      g.players[1].hand = [t("man", 4), t("man", 6), ...hand("1p2p3p 4p5p6p 7p8p9p 1s2s3s 9s9s")];
      g.players[2].hand = [];
      g.players[3].hand = [];

      g.handleAction(0, { type: "discard", tileId: g.players[0].hand[0].id });
      const chiAction = g.getLegalActionsFor(1).find((a) => a.type === "chi") as Extract<LegalAction, { type: "chi" }>;
      expect(chiAction).toBeTruthy();

      vi.spyOn(Math, "random").mockReturnValue(0.5); // below neither the 0.95 nor the 0.2 threshold
      const action = chooseBotAction(g, 1, "hard");
      expect(action.type).not.toBe("chi");
    });
  });
});
