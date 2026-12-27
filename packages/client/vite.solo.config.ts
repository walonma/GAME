import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";

// Builds the standalone, fully offline single-player game as ONE self-contained .html file
// (all JS/CSS inlined via vite-plugin-singlefile) - no server, no network, just open it in
// a browser. It reuses the same board UI (GameBoard/ActionBar/HandResultModal/HelpModal)
// as the online multiplayer build; those components only ever call `socket.emit(...)`
// imported from "../socket", so aliasing that one specifier to the local (in-browser)
// game-runner shim is enough to swap in offline behavior without touching their source.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  resolve: {
    alias: {
      "@mahjong/shared": fileURLToPath(new URL("../shared/src/index.ts", import.meta.url)),
      "@mahjong/engine": fileURLToPath(new URL("../engine/src/index.ts", import.meta.url)),
      "../socket": fileURLToPath(new URL("./src/local/localSocket.ts", import.meta.url)),
    },
  },
  build: {
    outDir: "dist-solo",
    rollupOptions: {
      input: fileURLToPath(new URL("./solo.html", import.meta.url)),
    },
  },
});
