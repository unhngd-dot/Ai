import { Pause, Play } from "lucide-react";
import { useReducedMotion } from "../../lib/useReducedMotion";
import { IS_DORAEMON_APP_PREVIEW } from "../../lib/previewMode";
import { CatMascot, useLiveCatMood, type CatMood } from "../CatMascot";
import { useStore } from "../../lib/store";
import { useCompanionControls } from "./CompanionControls";

const reactions: Record<CatMood, { title: string; copy: string }> = {
  idle: { title: "Right here with you.", copy: "A little curiosity goes a long way." },
  thinking: { title: "Give me a little moment…", copy: "Finding a simple way to explain it." },
  writing: { title: "Let’s make it click.", copy: "Putting the idea into words, one step at a time." },
  waiting: { title: "Your turn, friend.", copy: "Take your time. I’m not going anywhere." },
  happy: { title: "That’s a little more understood!", copy: "One small idea. A whole new possibility." },
  celebrate: { title: "A little lightbulb moment!", copy: "Look at you, making sense of the universe." },
  sleepy: { title: "A tiny rest between adventures.", copy: "Even a robot cat needs a quiet moment." },
};

export default function CompanionDock() {
  const s = useStore();
  const preview = useCompanionControls();
  const liveMood = useLiveCatMood();
  const reducedMotion = useReducedMotion();
  const mood = preview.mood ?? liveMood;
  if (s.settings.appearance.catEnabled === false) return null;
  const reaction = reactions[mood];
  const size = s.settings.appearance.catSize === "small" ? 82 : s.settings.appearance.catSize === "large" ? 128 : 108;
  return <section className="dora-companion-dock" aria-label="Doraemon study companion" data-mood={mood}>
    <div className="dora-dock-character"><CatMascot mood={mood} size={size} /></div>
    <div className="dora-dock-copy"><span className="dora-dock-eyebrow"><span /> YOUR STUDY BUDDY</span><p aria-live="polite">{reaction.title}</p><span>{reaction.copy}</span></div>
    <button type="button" className="dora-dock-motion-toggle" disabled={reducedMotion} onClick={() => preview.setPaused(!preview.paused)}
      aria-label={preview.paused || reducedMotion ? "Resume Doraemon animation" : "Pause Doraemon animation"}
      title={reducedMotion ? "Your reduced-motion preference is on" : "Pause or resume Doraemon"}>
      {preview.paused || reducedMotion ? <Play size={13} /> : <Pause size={13} />}
    </button>
    <span className="dora-dock-sample-label">{IS_DORAEMON_APP_PREVIEW ? "SCRIPTED SAMPLE" : "ONE LITTLE DISCOVERY AT A TIME"}</span>
  </section>;
}
