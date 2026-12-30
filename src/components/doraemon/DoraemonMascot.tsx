import DoraemonCanvas from "./DoraemonCanvas";
import DoraemonPortrait from "./DoraemonPortrait";
import { useReducedMotion } from "../../lib/useReducedMotion";
import { useCompanionControls } from "./CompanionControls";
import type { CatMood } from "../CatMascot";

export default function DoraemonMascot({ mood, size, label }: { mood: CatMood; size: number; label: string }) {
  const reducedMotion = useReducedMotion();
  const preview = useCompanionControls();
  return <div className="doraemon-mascot" data-mood={mood} style={{ width: size, height: Math.round(size * 1.05) }}>
    <DoraemonCanvas
      embedded
      label={label}
      controls={{ mood: mood === "happy" ? "celebrate" : mood, playing: !reducedMotion && !preview.paused, speed: 1, view: "three-quarter", replay: 0 }}
      fallback={<DoraemonPortrait mood={mood} size={size} label={label} />}
    />
  </div>;
}
