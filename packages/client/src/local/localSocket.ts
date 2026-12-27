import type { LocalGameRunner } from "./LocalGameRunner";

// A minimal stand-in for the real socket.io client, used only by the standalone
// (offline, single-HTML) solo build - see vite.solo.config.ts, which aliases "../socket"
// (what GameBoard/ActionBar/HandResultModal import) to this file instead of the real one.
// Those components only ever call `socket.emit("action", payload)`, so that's all this
// needs to implement.

let activeRunner: LocalGameRunner | null = null;

export function setActiveRunner(runner: LocalGameRunner | null) {
  activeRunner = runner;
}

export const socket = {
  emit(event: string, payload?: unknown) {
    if (event === "action" && activeRunner) {
      activeRunner.dispatch(payload as Parameters<LocalGameRunner["dispatch"]>[0]);
    }
  },
  on() {},
  off() {},
};
