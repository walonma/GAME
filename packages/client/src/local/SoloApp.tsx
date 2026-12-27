import { useEffect, useState } from "react";
import { GameStateView } from "@mahjong/shared";
import { LocalGameRunner } from "./LocalGameRunner";
import { setActiveRunner } from "./localSocket";
import { GameBoard } from "../components/GameBoard";
import { loadName } from "../storage";

function GameSession({ onRestart }: { onRestart: () => void }) {
  const [runner] = useState(() => new LocalGameRunner(loadName() || "玩家"));
  const [view, setView] = useState<GameStateView>(() => runner.buildView());

  useEffect(() => {
    setActiveRunner(runner);
    const unsubscribe = runner.subscribe(setView);
    return () => {
      unsubscribe();
      setActiveRunner(null);
      runner.dispose();
    };
  }, [runner]);

  return <GameBoard view={view} onLeave={onRestart} leaveLabel="重新開局" topbarTitle="單人離線模式" />;
}

export default function SoloApp() {
  // Changing the key forces a full unmount/remount, so GameSession's cleanup (unsubscribe +
  // dispose) runs before a brand new LocalGameRunner is created - otherwise the old runner's
  // in-flight bot timers could still call back and clobber the new game's displayed state.
  const [sessionKey, setSessionKey] = useState(0);
  return <GameSession key={sessionKey} onRestart={() => setSessionKey((k) => k + 1)} />;
}
