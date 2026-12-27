// Explicit named re-exports (not `export *`) - see packages/shared/src/index.ts for why:
// TS compiles `export *` to a dynamic helper that breaks Rollup's CJS interop for named
// imports in the client's production build.

export { MahjongGame } from "./MahjongGame";
export type { ServerPlayer } from "./MahjongGame";

export { Wall } from "./Wall";

export { isWinningHand, decomposeWinningHand, getWaitingTiles } from "./WinChecker";
export type { DecomposedHand } from "./WinChecker";

export { computeTai, taiTotal, pointsForTai, MIN_TAI_TO_WIN, POINTS_PER_TAI } from "./Scoring";
export type { ScoringInput, TaiEntry } from "./Scoring";

export { chooseBotAction } from "./Bot";

export { calculateShanten, suggestDiscard } from "./Advisor";
export type { DiscardAdvice } from "./Advisor";
