import { MahjongGame, chooseBotAction } from "@mahjong/engine";
import { BotDifficulty, ClientAction, GameStateView, sortTiles } from "@mahjong/shared";

// Drives a fully offline, single-player game: seat 0 is the human, seats 1-3 are bots.
// Mirrors packages/server/src/socket/index.ts's claim-timer / bot-scheduling logic, but
// running entirely in the browser with no network - this is what makes the standalone
// single-HTML build possible.

const BOT_MIN_DELAY_MS = 800;
const BOT_MAX_DELAY_MS = 1700;

export type Listener = (view: GameStateView) => void;

export class LocalGameRunner {
  readonly game: MahjongGame;
  private listeners = new Set<Listener>();
  private claimTimer?: ReturnType<typeof setTimeout>;
  private botTimerSeats = new Set<number>();
  private disposed = false;
  botDifficulty: BotDifficulty;

  constructor(humanName: string, difficulty: BotDifficulty = "normal") {
    this.botDifficulty = difficulty;
    this.game = new MahjongGame([humanName || "你", "電腦南", "電腦西", "電腦北"]);
    this.game.setClaimWindowCallback((ms) => this.armClaimTimer(ms));
    this.game.startHand({ dealerSeat: 0, roundWind: 1, handNumber: 1 });
    this.scheduleBotTurnsIfNeeded();
  }

  setDifficulty(difficulty: BotDifficulty) {
    this.botDifficulty = difficulty;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.buildView());
    return () => this.listeners.delete(fn);
  }

  /** Stops any further bot/claim timers from acting once this runner is no longer in use. */
  dispose() {
    this.disposed = true;
    if (this.claimTimer) clearTimeout(this.claimTimer);
  }

  dispatch(action: ClientAction) {
    if (this.disposed) return;
    try {
      if (action.type === "next-hand") {
        if (this.game.phase === "hand-end") this.game.advanceToNextHand();
      } else if (action.type === "set-bot-difficulty") {
        this.setDifficulty(action.difficulty);
      } else {
        this.game.handleAction(0, action);
      }
    } catch {
      // Illegal action for the current state - mirror the online client, which never
      // surfaces these (the UI only ever offers currently-legal actions anyway).
    }
    this.notify();
    this.scheduleBotTurnsIfNeeded();
  }

  private notify() {
    if (this.disposed) return;
    const view = this.buildView();
    for (const fn of this.listeners) fn(view);
  }

  private armClaimTimer(ms: number) {
    if (this.claimTimer) clearTimeout(this.claimTimer);
    this.claimTimer = setTimeout(() => {
      if (this.disposed) return;
      this.game.forceResolveClaims();
      this.notify();
      this.scheduleBotTurnsIfNeeded();
    }, ms + 300);
  }

  private scheduleBotTurnsIfNeeded() {
    if (this.disposed || this.game.phase !== "playing") return;
    for (let seat = 1; seat < 4; seat++) {
      if (this.botTimerSeats.has(seat)) continue;
      if (this.game.getLegalActionsFor(seat).length === 0) continue;

      this.botTimerSeats.add(seat);
      const delay = BOT_MIN_DELAY_MS + Math.random() * (BOT_MAX_DELAY_MS - BOT_MIN_DELAY_MS);
      setTimeout(() => {
        this.botTimerSeats.delete(seat);
        if (this.disposed || this.game.getLegalActionsFor(seat).length === 0) return;
        try {
          this.game.handleAction(seat, chooseBotAction(this.game, seat, this.botDifficulty));
        } catch {
          // Stale decision (e.g. a claim window the human already resolved) - skip it.
        }
        this.notify();
        this.scheduleBotTurnsIfNeeded();
      }, delay);
    }
  }

  buildView(): GameStateView {
    const game = this.game;
    const players = game.players.map((gp) => ({
      seat: gp.seat,
      name: gp.name,
      connected: true,
      ready: true,
      handCount: gp.hand.length,
      melds: gp.melds,
      flowers: gp.flowers,
      isDealer: gp.seat === game.dealerSeat,
      score: gp.score,
      isBot: gp.seat !== 0,
    }));
    const lastEntry = game.discardPile[game.discardPile.length - 1];

    return {
      roomCode: "本機單人",
      phase: game.phase === "hand-end" ? "hand-end" : "playing",
      players,
      mySeat: 0,
      myHand: sortTiles(game.players[0].hand),
      wallRemaining: game.wall.remaining,
      discards: game.discardPile,
      currentTurnSeat: game.currentTurnSeat,
      dealerSeat: game.dealerSeat,
      roundWind: game.roundWind,
      handNumber: game.handNumber,
      myLegalActions: game.getLegalActionsFor(0),
      lastDiscard: lastEntry ? { tile: lastEntry.tile, fromSeat: lastEntry.fromSeat } : undefined,
      claimDeadline: game.getClaimDeadline(),
      log: game.log,
      handResult: game.handResult,
      hostSeat: 0,
      botDifficulty: this.botDifficulty,
    };
  }
}
