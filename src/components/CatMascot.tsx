import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useCompanionPresentation, type Reaction } from "../lib/companionPresentation";
import { CAT_NAME } from "../lib/brand";
import { useStore } from "../lib/store";
import { useReducedMotion } from "../lib/useReducedMotion";
import { cn } from "../utils/cn";
import { useCompanionControls } from "./doraemon/CompanionControls";
import DoraemonPortrait from "./doraemon/DoraemonPortrait";
export { useReducedMotion } from "../lib/useReducedMotion";

const DoraemonMascot = lazy(() => import("./doraemon/DoraemonMascot"));

// Keep existing call-site names and saved appearance settings compatible.
export type CatMood = "idle" | "thinking" | "writing" | "waiting" | "happy" | "sleepy" | "celebrate";
const MOOD_LABELS: Record<CatMood, string> = {
  idle: `${CAT_NAME}, ready for a little discovery`,
  thinking: `${CAT_NAME} is thinking…`,
  writing: `${CAT_NAME} is writing this out…`,
  waiting: `${CAT_NAME} is waiting for your answer`,
  happy: "That clicked!",
  sleepy: `${CAT_NAME} is resting between adventures`,
  celebrate: "A little lightbulb moment!",
};

export function CatMascot({ mood = "idle", size = 120, className, showLabel = false }: {
  mood?: CatMood; size?: number; className?: string; showLabel?: boolean;
}) {
  const controls = useCompanionControls();
  const activeMood = controls.mood ?? mood;
  const label = MOOD_LABELS[activeMood];
  const portrait = <DoraemonPortrait mood={activeMood} size={size} label={label} />;
  return <div className={cn("flex flex-col items-center justify-center", className)}>
    {size <= 56 ? portrait : <Suspense fallback={portrait}><DoraemonMascot mood={activeMood} size={size} label={label} /></Suspense>}
    {showLabel && <span className="mt-1 font-mono text-[10.5px] tracking-wide text-ink3">{label}</span>}
  </div>;
}

/** Shared real-state mapping for the header avatar and full study companion. */
export function useLiveCatMood(): CatMood {
  const s = useStore();
  const reducedMotion = useReducedMotion();
  const previousRequest = useRef({ session: s.session.id, busy: s.busy });
  const [celebration, setCelebration] = useState<{ id: string; active: boolean } | null>(null);
  const lastMsg = s.session?.messages[s.session?.messages.length - 1];
  const canCelebrate = !reducedMotion && !s.busy && lastMsg?.role === "assistant" &&
    Boolean(lastMsg.content) && !lastMsg.error && !lastMsg.stopped;

  const sameStudy = previousRequest.current.session === s.session.id;
  const justCompleted = sameStudy && previousRequest.current.busy && canCelebrate;
  useEffect(() => {
    const studyChanged = previousRequest.current.session !== s.session.id;
    const completed = !studyChanged && previousRequest.current.busy && canCelebrate;
    previousRequest.current = { session: s.session.id, busy: s.busy };
    if (!completed || !lastMsg) {
      if (s.busy || reducedMotion || studyChanged) setCelebration(null);
      return;
    }
    const id = lastMsg.id;
    setCelebration({ id, active: true });
    const timer = setTimeout(() => setCelebration({ id, active: false }), 5000);
    return () => clearTimeout(timer);
  }, [canCelebrate, lastMsg?.id, s.busy, s.session.id, reducedMotion]);

  // Opening an old study is not a new achievement. Only respond to a live completion.
  const happy = sameStudy && canCelebrate && (justCompleted || (celebration?.id === lastMsg?.id && celebration.active));
  const target: Reaction = s.busy ? (lastMsg?.role === "assistant" && lastMsg.content ? "writing" : "thinking")
    : happy ? "celebrate" : s.awaiting ? "waiting" : "idle";
  // Server sync replaces optimistic message IDs. Only a new request or study
  // should reset reaction timing, not that ID reconciliation.
  const turn = s.session.id;
  return useCompanionPresentation(target, turn, s.busy, reducedMotion || Boolean(lastMsg?.error || lastMsg?.stopped));
}

export function LiveCat({ size = 116, className }: { size?: number; className?: string }) {
  const s = useStore();
  const mood = useLiveCatMood();
  const setting = s.settings.appearance.catSize;
  const scaledSize = Math.round(size * (setting === "small" ? 0.72 : setting === "large" ? 1.3 : 1));
  if (s.settings.appearance.catEnabled === false) return null;
  return <CatMascot mood={mood} size={scaledSize} className={className} />;
}

/** Rendered headshots avoid allocating a GPU context for every chat message. */
export function CatAvatar({ size = 26, mood = "idle" }: { size?: number; mood?: CatMood }) {
  const s = useStore();
  const controls = useCompanionControls();
  if (s.settings.appearance.catEnabled === false) return null;
  const activeMood = controls.mood ?? mood;
  return <DoraemonPortrait mood={activeMood} size={size} label={MOOD_LABELS[activeMood]} />;
}
