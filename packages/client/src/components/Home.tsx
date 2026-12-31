import { useState } from "react";
import { BotDifficulty, CreateRoomResponse, JoinRoomResponse } from "@mahjong/shared";
import { emitAck, emitAction } from "../socket";
import { loadBotDifficulty, loadName, saveBotDifficulty, saveName, saveSession } from "../storage";
import { GAME_MODE_LABEL, ALLOW_BOTS } from "../config";
import { HelpModal } from "./HelpModal";

interface Props {
  onJoined: () => void;
}

const DIFFICULTY_LABELS: Record<BotDifficulty, string> = { easy: "簡單", normal: "普通", hard: "困難" };

export function Home({ onJoined }: Props) {
  const [name, setName] = useState(loadName());
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [difficulty, setDifficulty] = useState<BotDifficulty>(loadBotDifficulty);

  async function handleCreate() {
    if (!name.trim()) return setError("請先輸入你的名字");
    setBusy(true);
    setError(null);
    try {
      saveName(name.trim());
      const res = await emitAck<CreateRoomResponse & { ok: true }>("room:create", { name: name.trim() });
      saveSession({ roomCode: res.roomCode, playerToken: res.playerToken, name: name.trim() });
      onJoined();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    if (!name.trim()) return setError("請先輸入你的名字");
    if (!roomCode.trim()) return setError("請輸入房號");
    setBusy(true);
    setError(null);
    try {
      saveName(name.trim());
      const code = roomCode.trim().toUpperCase();
      const res = await emitAck<JoinRoomResponse & { ok: true }>("room:join", { roomCode: code, name: name.trim() });
      saveSession({ roomCode: code, playerToken: res.playerToken, name: name.trim() });
      onJoined();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSolo() {
    if (!name.trim()) return setError("請先輸入你的名字");
    setBusy(true);
    setError(null);
    try {
      saveName(name.trim());
      const res = await emitAck<CreateRoomResponse & { ok: true }>("room:create", { name: name.trim() });
      saveSession({ roomCode: res.roomCode, playerToken: res.playerToken, name: name.trim() });
      saveBotDifficulty(difficulty);
      await emitAction({ type: "fill-bots", difficulty });
      await emitAction({ type: "ready", ready: true });
      await emitAction({ type: "start" });
      onJoined();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen home-screen">
      <h1>台灣麻將連線</h1>
      <span className="mode-badge">{GAME_MODE_LABEL}</span>
      <p className="subtitle">邀請朋友，即時連線打十六張台灣麻將</p>

      <label className="field">
        <span>你的名字</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={12} placeholder="輸入暱稱" />
      </label>

      <div className="home-actions">
        <button className="btn btn-primary" onClick={handleCreate} disabled={busy}>
          建立新房間
        </button>

        <div className="join-row">
          <input
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            maxLength={4}
            placeholder="房號"
            className="room-code-input"
          />
          <button className="btn" onClick={handleJoin} disabled={busy}>
            加入房間
          </button>
        </div>

        {ALLOW_BOTS && (
          <>
            <div className="difficulty-row">
              <span>電腦難度</span>
              <div className="difficulty-buttons">
                {(Object.keys(DIFFICULTY_LABELS) as BotDifficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`difficulty-btn ${difficulty === d ? "difficulty-btn-active" : ""}`}
                    onClick={() => setDifficulty(d)}
                  >
                    {DIFFICULTY_LABELS[d]}
                  </button>
                ))}
              </div>
            </div>
            <button className="btn" onClick={handleSolo} disabled={busy}>
              單人遊戲（對戰電腦）
            </button>
          </>
        )}

        <button className="btn btn-link" onClick={() => setShowHelp(true)}>
          遊戲說明 / 台數規則
        </button>
      </div>

      {error && <p className="error-text">{error}</p>}
      {showHelp && <HelpModal onClose={() => setShowHelp(false)} />}
    </div>
  );
}
