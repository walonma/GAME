import { LegalAction, Tile, tileLabel } from "@mahjong/shared";
import { socket } from "../socket";

interface Props {
  actions: LegalAction[];
  myHand: Tile[];
}

function labelForGroup(myHand: Tile[], tileIds: string[]): string {
  return tileIds
    .map((id) => {
      const t = myHand.find((x) => x.id === id);
      return t ? tileLabel(t) : "?";
    })
    .join("");
}

const ACTION_NAME: Record<string, string> = {
  chi: "吃",
  pon: "碰",
  kong: "槓",
  hu: "胡",
  pass: "取消",
};

// Left-to-right chip order, matching how players scan these options at the table.
const ORDER: LegalAction["type"][] = ["chi", "pon", "kong", "hu", "pass"];

export function ActionBar({ actions, myHand }: Props) {
  const nonDiscard = actions.filter((a) => a.type !== "discard");
  if (nonDiscard.length === 0) return null;

  const byOrder = [...nonDiscard].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type));

  return (
    <div className="claim-popup">
      {byOrder.map((action, idx) => {
        if (action.type === "hu" || action.type === "pass") {
          return (
            <button
              key={idx}
              className={`claim-btn ${action.type === "hu" ? "claim-hu" : "claim-cancel"}`}
              onClick={() => socket.emit("action", action)}
            >
              {ACTION_NAME[action.type]}
            </button>
          );
        }
        // pon / chi / kong: one chip per possible tile grouping
        return action.groups.map((group, gi) => (
          <button
            key={`${idx}-${gi}`}
            className="claim-btn"
            onClick={() => socket.emit("action", { type: action.type, tileIds: group })}
          >
            <span>{ACTION_NAME[action.type]}</span>
            <span className="claim-btn-sub">{labelForGroup(myHand, group)}</span>
          </button>
        ));
      })}
    </div>
  );
}
