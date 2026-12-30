import type { CatMood } from "../CatMascot";
import idle from "../../assets/doraemon/idle.png";
import thinking from "../../assets/doraemon/thinking.png";
import writing from "../../assets/doraemon/writing.png";
import waiting from "../../assets/doraemon/waiting.png";
import celebrate from "../../assets/doraemon/celebrate.png";
import sleepy from "../../assets/doraemon/sleepy.png";

const portraits: Record<CatMood, string> = { idle, thinking, writing, waiting, celebrate, happy: celebrate, sleepy };

/** Headshots from the very same rig: long conversations don't spawn WebGL contexts. */
export default function DoraemonPortrait({ mood, size, label }: { mood: CatMood; size: number; label: string }) {
  return <img src={portraits[mood]} alt={label} width={size} height={size} className="doraemon-portrait" draggable={false} />;
}
