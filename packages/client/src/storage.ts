import { BotDifficulty } from "@mahjong/shared";

export interface SavedSession {
  roomCode: string;
  playerToken: string;
  name: string;
}

const KEY = "mahjong-session";

export function loadSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveSession(session: SavedSession) {
  localStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession() {
  localStorage.removeItem(KEY);
}

export function loadName(): string {
  return localStorage.getItem("mahjong-name") ?? "";
}

export function saveName(name: string) {
  localStorage.setItem("mahjong-name", name);
}

export function loadTeachMode(): boolean {
  return localStorage.getItem("mahjong-teach-mode") === "1";
}

export function saveTeachMode(enabled: boolean) {
  localStorage.setItem("mahjong-teach-mode", enabled ? "1" : "0");
}

export function loadBotDifficulty(): BotDifficulty {
  const raw = localStorage.getItem("mahjong-bot-difficulty");
  return raw === "easy" || raw === "normal" || raw === "hard" ? raw : "normal";
}

export function saveBotDifficulty(difficulty: BotDifficulty) {
  localStorage.setItem("mahjong-bot-difficulty", difficulty);
}

export type VoiceMode = "off" | "male" | "female";

export function loadVoiceMode(): VoiceMode {
  const raw = localStorage.getItem("mahjong-voice-mode");
  return raw === "male" || raw === "female" ? raw : "off";
}

export function saveVoiceMode(mode: VoiceMode) {
  localStorage.setItem("mahjong-voice-mode", mode);
}
