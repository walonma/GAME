import { GameStateView } from "@mahjong/shared";
import { useState } from "react";
import { socket } from "../socket";
import { PlayerPanel } from "./PlayerPanel";
import { MahjongTile } from "./MahjongTile";
import { ActionBar } from "./ActionBar";
import { Countdown } from "./Countdown";
import { HandResultModal } from "./HandResultModal";
import { HelpModal } from "./HelpModal";
import { clearSession } from "../storage";

interface Props {
  view: GameStateView;
  onLeave: () => void;
  /** Overrides the topbar's "離開" button label (e.g. "重新開局" for the offline solo build). */
  leaveLabel?: string;
  /** Overrides the topbar's "房間 X" label (e.g. for the offline solo build, which has no real room). */
  topbarTitle?: string;
}

const SEAT_WIND = ["東", "南", "西", "北"];

export function GameBoard({ view, onLeave, leaveLabel = "離開", topbarTitle }: Props) {
  const mySeat = view.mySeat ?? 0;
  const canDiscard = view.myLegalActions.some((a) => a.type === "discard");
  const [showHelp, setShowHelp] = useState(false);
  const [showLog, setShowLog] = useState(false);

  function seatAt(offset: number) {
    return (mySeat + offset) % 4;
  }

  function discard(tileId: string) {
    if (!canDiscard) return;
    socket.emit("action", { type: "discard", tileId });
  }

  function leave() {
    clearSession();
    onLeave();
  }

  function renderOpponent(offset: 1 | 2 | 3, pos: "top" | "left" | "right") {
    const seat = seatAt(offset);
    const player = view.players.find((p) => p.seat === seat);
    if (!player) return null;
    return <PlayerPanel player={player} isMe={false} isCurrentTurn={view.currentTurnSeat === seat} position={pos} />;
  }

  const lastDiscardIndex = view.discards.length - 1;

  return (
    <div className="screen game-screen">
      <div className="game-topbar">
        <span>{topbarTitle ?? `房間 ${view.roomCode}`}</span>
        <span>牌堆剩餘 {view.wallRemaining}</span>
        <button className="btn btn-link" onClick={() => setShowLog((v) => !v)}>
          記錄
        </button>
        <button className="btn btn-link" onClick={() => setShowHelp(true)}>
          說明
        </button>
        <button className="btn btn-link" onClick={leave}>
          {leaveLabel}
        </button>
        {showLog && (
          <div className="log-drawer">
            {view.log
              .slice(-12)
              .reverse()
              .map((line, i) => (
                <div key={i} className="log-line">
                  {line}
                </div>
              ))}
          </div>
        )}
      </div>

      <div className="table-wrap">
        <div className="table-felt">
          <div className="zone-left">{renderOpponent(3, "left")}</div>

          <div className="zone-center-col">
            <div className="zone-top">{renderOpponent(2, "top")}</div>
            <div className="zone-center">
              {view.currentTurnSeat !== null && (
                <div className="turn-indicator">
                  {view.claimDeadline
                    ? "等待其他玩家回應（吃/碰/槓/胡）…"
                    : `輪到 ${view.players.find((p) => p.seat === view.currentTurnSeat)?.name} 行動`}
                  <Countdown deadline={view.claimDeadline} />
                </div>
              )}
              <div className="discard-pond">
                {view.discards.map((d, i) => (
                  <div key={i} className={`pond-tile ${i === lastDiscardIndex ? "is-latest" : ""}`}>
                    <span className="pond-seat-tag">{SEAT_WIND[d.fromSeat]}</span>
                    <MahjongTile tile={d.tile} small />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="zone-right">{renderOpponent(1, "right")}</div>
        </div>
      </div>

      <div className="me-panel">
        <PlayerPanel
          player={view.players.find((p) => p.seat === mySeat)!}
          isMe
          isCurrentTurn={view.currentTurnSeat === mySeat}
          position="bottom"
        />
        <div className="hand-scroll">
          <div className="my-hand">
            {view.myHand.map((tile) => (
              <MahjongTile key={tile.id} tile={tile} onClick={canDiscard ? () => discard(tile.id) : undefined} />
            ))}
          </div>
        </div>
        <ActionBar actions={view.myLegalActions} myHand={view.myHand} />
      </div>

      {view.phase === "hand-end" && <HandResultModal view={view} />}
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}
