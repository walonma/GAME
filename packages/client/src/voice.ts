import { VoiceMode } from "./storage";

const DIGIT_CN = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

/** Converts a tileLabel like "2筒" into natural spoken Chinese ("二筒") - TTS engines read a bare
 * Arabic digit inconsistently (sometimes in English), so we spell it out ourselves. */
function spokenTileName(label: string): string {
  const m = label.match(/^(\d)(萬|筒|條)$/);
  return m ? `${DIGIT_CN[Number(m[1])]}${m[2]}` : label;
}

/** A handful of tiles get a playful alternate call instead of (or alongside) their plain name -
 * real mahjong-table banter, not just rule terminology. Picked at random per discard so repeat
 * plays of the same tile don't always say the exact same thing. */
const SPECIAL_DISCARD_LINES: Record<string, string[]> = {
  南: ["南，打掉就不難了"],
  "2筒": ["二顆手榴彈！"],
  "1條": ["一條", "小鳥"],
  中: ["紅中，中獎了！"],
  發: ["發，發大財！"],
  白: ["白板，什麼都沒有～"],
  "5筒": ["五筒，梅花座"],
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function discardLine(label: string): string {
  const special = SPECIAL_DISCARD_LINES[label];
  if (special) {
    const chosen = pick(special);
    return chosen === label ? spokenTileName(label) : chosen;
  }
  return spokenTileName(label);
}

const CHI_REACTIONS = ["好吃！", "吃！"];
const PON_REACTIONS = ["碰！", "好吃！"];
const KONG_REACTIONS = ["槓！"];

let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesReady = false;

function refreshVoices() {
  if (typeof speechSynthesis === "undefined") return;
  const list = speechSynthesis.getVoices();
  if (list.length > 0) {
    cachedVoices = list;
    voicesReady = true;
  }
}

if (typeof speechSynthesis !== "undefined") {
  refreshVoices();
  speechSynthesis.addEventListener("voiceschanged", refreshVoices);
}

const FEMALE_HINTS = ["female", "女", "ting-ting", "mei-jia", "sin-ji", "yu-shu", "xiaoxiao", "yaoyao", "zhiyu"];
const MALE_HINTS = ["male", "男", "yunyang", "yunxi", "kangkang", "liang"];

function matchesAny(name: string, hints: string[]): boolean {
  return hints.some((h) => name.includes(h));
}

function zhVoices(): SpeechSynthesisVoice[] {
  if (!voicesReady) refreshVoices();
  return cachedVoices.filter((v) => v.lang.toLowerCase().startsWith("zh"));
}

/** Best-effort voice pick for the requested gender, plus a pitch hint to use when no distinct
 * voice is available (common on Android, which often exposes only one generic zh TTS voice) -
 * that way "男聲" and "女聲" always sound at least somewhat different, even in that case. */
function resolveVoice(mode: "male" | "female"): { voice: SpeechSynthesisVoice | null; pitch: number } {
  const candidates = zhVoices();
  if (candidates.length === 0) return { voice: null, pitch: mode === "male" ? 0.75 : 1.3 };

  const hints = mode === "male" ? MALE_HINTS : FEMALE_HINTS;
  const otherHints = mode === "male" ? FEMALE_HINTS : MALE_HINTS;
  const byName = candidates.find((v) => matchesAny(v.name.toLowerCase(), hints));
  if (byName) return { voice: byName, pitch: 1 };

  const distinctFromOther = candidates.find((v) => !matchesAny(v.name.toLowerCase(), otherHints));
  if (distinctFromOther && candidates.length > 1) {
    // No gendered name match - fall back to *some* distinct voice per mode when more than one
    // exists, picking from opposite ends of the list so male/female don't collide.
    const voice = mode === "male" ? candidates[0] : candidates[candidates.length - 1];
    return { voice, pitch: 1 };
  }
  return { voice: candidates[0], pitch: mode === "male" ? 0.85 : 1.25 };
}

export function speak(text: string, mode: VoiceMode) {
  if (mode === "off" || typeof speechSynthesis === "undefined") return;
  const { voice, pitch } = resolveVoice(mode);
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice?.lang ?? "zh-TW";
  if (voice) utterance.voice = voice;
  utterance.pitch = pitch;
  utterance.rate = 1.1;
  speechSynthesis.speak(utterance);
}

const DISCARD_RE = /^(.+?) 打出 (.+)$/;
const CHI_RE = /^(.+?) 吃 (.+)$/;
const PON_RE = /^(.+?) 碰 (.+)$/;
const KONG_RE = /^(.+?) (?:槓|暗槓|加槓) (.+)$/;
const HU_RE = / 胡牌！/;
const DRAW_RE = /^流局/;

/** Parses one line from the game's log feed and, if it's voice-worthy, speaks a reaction. Only
 * ever call this for genuinely NEW log lines (the caller is responsible for not replaying
 * history), since this has real, audible side effects. */
export function announceLogLine(line: string, mode: VoiceMode) {
  if (mode === "off") return;

  let m = line.match(DISCARD_RE);
  if (m) {
    speak(discardLine(m[2]), mode);
    return;
  }

  m = line.match(KONG_RE);
  if (m) {
    speak(pick(KONG_REACTIONS), mode);
    return;
  }

  m = line.match(PON_RE);
  if (m) {
    speak(pick(PON_REACTIONS), mode);
    return;
  }

  m = line.match(CHI_RE);
  if (m) {
    speak(pick(CHI_REACTIONS), mode);
    return;
  }

  if (HU_RE.test(line)) {
    speak(pick(["胡了！", "糊牌！"]), mode);
    return;
  }

  if (DRAW_RE.test(line)) {
    speak("流局，大家辛苦了", mode);
  }
}
