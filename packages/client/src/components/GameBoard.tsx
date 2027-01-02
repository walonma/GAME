import { BotDifficulty, GameStateView, Suit, isSameTileType, tileLabel } from "@mahjong/shared";
import { suggestDiscard } from "@mahjong/engine";
import { useEffect, useRef, useState } from "react";
import { socket } from "../socket";
import { PlayerPanel } from "./PlayerPanel";
import { MahjongTile } from "./MahjongTile";
import { ActionBar } from "./ActionBar";
import { Countdown } from "./Countdown";
import { HandResultModal } from "./HandResultModal";
import { HelpModal } from "./HelpModal";
import { VoiceMode, clearSession, loadTeachMode, loadVoiceMode, saveTeachMode, saveVoiceMode } from "../storage";
import { announceLogLine } from "../voice";

interface Props {
  view: GameStateView;
  onLeave: () => void;
  /** Overrides the topbar's "離開" button label (e.g. "重新開局" for the offline solo build). */
  leaveLabel?: string;
  /** Overrides the topbar's "房間 X" label (e.g. "" to hide it entirely in the offline solo build,
   * which has no real room to share). Leave undefined to show the room code (online multiplayer). */
  topbarTitle?: string;
}

const SEAT_WIND = ["東", "南", "西", "北"];
const DIFFICULTY_LABELS: Record<BotDifficulty, string> = { easy: "簡單", normal: "普通", hard: "困難" };
const VOICE_LABELS: Record<VoiceMode, string> = { off: "不發聲", male: "男聲", female: "女聲" };

function useFullscreenSupport() {
  const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement);
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const supported = typeof document.documentElement.requestFullscreen === "function";
  function toggle() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }
  return { supported, isFullscreen, toggle };
}

/** How many of this tile type aren't yet visible anywhere (own hand/melds, everyone else's
 * melds+flowers, all discards) - a simple "how likely is it still out there" probability proxy. */
function remainingCount(type: { suit: Suit; value: number }, view: GameStateView): number {
  let seen = 0;
  for (const t of view.myHand) if (isSameTileType(t, type)) seen++;
  for (const p of view.players) {
    for (const m of p.melds) for (const t of m.tiles) if (isSameTileType(t, type)) seen++;
    for (const f of p.flowers) if (isSameTileType(f, type)) seen++;
  }
  for (const d of view.discards) if (isSameTileType(d.tile, type)) seen++;
  return Math.max(0, 4 - seen);
}

export function GameBoard({ view, onLeave, leaveLabel = "離開", topbarTitle }: Props) {
  const mySeat = view.mySeat ?? 0;
  const canDiscard = view.myLegalActions.some((a) => a.type === "discard");
  const [showHelp, setShowHelp] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [teachMode, setTeachMode] = useState(loadTeachMode);
  const [voiceMode, setVoiceModeState] = useState(loadVoiceMode);
  const fullscreen = useFullscreenSupport();
  const lastAnnouncedLogLength = useRef(view.log.length);

  function toggleTeachMode() {
    setTeachMode((v) => {
      saveTeachMode(!v);
      return !v;
    });
  }

  function setVoiceMode(mode: VoiceMode) {
    saveVoiceMode(mode);
    setVoiceModeState(mode);
  }

  useEffect(() => {
    const newLines = view.log.slice(lastAnnouncedLogLength.current);
    lastAnnouncedLogLength.current = view.log.length;
    for (const line of newLines) announceLogLine(line, voiceMode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.log.length]);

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

  function setDifficulty(difficulty: BotDifficulty) {
    socket.emit("action", { type: "set-bot-difficulty", difficulty });
  }

  function renderOpponent(offset: 1 | 2 | 3, pos: "top" | "left" | "right") {
    const seat = seatAt(offset);
    const player = view.players.find((p) => p.seat === seat);
    if (!player) return null;
    return <PlayerPanel player={player} isMe={false} isCurrentTurn={view.currentTurnSeat === seat} position={pos} />;
  }

  const lastDiscardIndex = view.discards.length - 1;
  const myMelds = view.players.find((p) => p.seat === mySeat)?.melds ?? [];
  const advice = teachMode && canDiscard ? suggestDiscard(view.myHand, myMelds) : null;
  const adviceTiles = advice ? (advice.shantenAfter === 0 ? advice.waitingTiles : advice.ukeireTiles) : [];
  const adviceWithCounts = adviceTiles.map((w) => ({ ...w, remaining: remainingCount(w, view) }));
  const adviceTotalRemaining = adviceWithCounts.reduce((s, w) => s + w.remaining, 0);
  const titleText = topbarTitle === undefined ? `房間 ${view.roomCode}` : topbarTitle;
  const roundLabel = `${SEAT_WIND[view.roundWind - 1]}風${SEAT_WIND[view.dealerSeat]}局`;
  const hasBots = view.players.some((p) => p.isBot);

  return (
    <div className="screen game-screen">
      <div className="game-topbar">
        <div className="menu-anchor">
          <button className="btn btn-link menu-toggle" onClick={() => setShowMenu((v) => !v)} aria-label="選單">
            ☰
          </button>
          {showMenu && (
            <>
              <div className="menu-backdrop" onClick={() => setShowMenu(false)} />
              <div className="dropdown-menu">
                {fullscreen.supported && (
                  <button
                    className="dropdown-item"
                    onClick={() => {
                      fullscreen.toggle();
                      setShowMenu(false);
                    }}
                  >
                    {fullscreen.isFullscreen ? "離開全螢幕" : "進入全螢幕"}
                  </button>
                )}
                <button
                  className="dropdown-item"
                  onClick={() => {
                    toggleTeachMode();
                    setShowMenu(false);
                  }}
                >
                  {teachMode ? "關閉邊打邊教 ✓" : "開啟邊打邊教"}
                </button>
                {hasBots && (
                  <div className="dropdown-item dropdown-difficulty">
                    <span>電腦難度</span>
                    <div className="difficulty-buttons">
                      {(Object.keys(DIFFICULTY_LABELS) as BotDifficulty[]).map((d) => (
                        <button
                          key={d}
                          className={`difficulty-btn ${view.botDifficulty === d ? "difficulty-btn-active" : ""}`}
                          onClick={() => setDifficulty(d)}
                        >
                          {DIFFICULTY_LABELS[d]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="dropdown-item dropdown-difficulty">
                  <span>打牌音效</span>
                  <div className="difficulty-buttons">
                    {(Object.keys(VOICE_LABELS) as VoiceMode[]).map((m) => (
                      <button
                        key={m}
                        className={`difficulty-btn ${voiceMode === m ? "difficulty-btn-active" : ""}`}
                        onClick={() => setVoiceMode(m)}
                      >
                        {VOICE_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  className="dropdown-item"
                  onClick={() => {
                    setShowLog((v) => !v);
                    setShowMenu(false);
                  }}
                >
                  記錄
                </button>
                <button
                  className="dropdown-item"
                  onClick={() => {
                    setShowHelp(true);
                    setShowMenu(false);
                  }}
                >
                  說明
                </button>
                <button className="dropdown-item" onClick={leave}>
                  {leaveLabel}
                </button>
              </div>
            </>
          )}
        </div>
        <span>{titleText}</span>
        <span className="round-indicator">{roundLabel}</span>
        <span>牌堆剩餘 {view.wallRemaining}</span>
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
        {advice && (
          <div className="teaching-hint">
            <span className="teaching-badge">教學</span>
            <span className="teaching-text">
              {advice.reason}
              {adviceTotalRemaining > 0 &&
                ` 目前牌堆與其他家手上估計還有：${adviceWithCounts
                  .map((w) => `${tileLabel(w)} 剩${w.remaining}張`)
                  .join("、")}。`}
            </span>
          </div>
        )}
        <div className="hand-scroll">
          <div className="my-hand">
            {view.myHand.map((tile) => (
              <MahjongTile
                key={tile.id}
                tile={tile}
                onClick={canDiscard ? () => discard(tile.id) : undefined}
                recommended={!!advice && tile.id === advice.tileId}
              />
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
