import { useEffect, useRef, useState } from "react";

export type Reaction = "idle" | "thinking" | "writing" | "waiting" | "celebrate";
export interface ReactionFrame { mood: Reaction; since: number; queue: Reaction[] }
export const REACTION_DWELL: Partial<Record<Reaction, number>> = { thinking: 1800, writing: 2600, celebrate: 5000 };

/** Presentation only. Never touches requests, message buffers, or streaming flags. */
export function scheduleReaction(frame: ReactionFrame, target: Reaction, now: number, reset = false): ReactionFrame {
  if (reset) return { mood: target, since: now, queue: [] };
  const queue = [...frame.queue];
  const last = queue.at(-1) ?? frame.mood;
  if (last !== target) {
    // Even a reply that finishes in a single frame gets a readable writing pose.
    if (last === "thinking" && target === "celebrate") queue.push("writing");
    queue.push(target);
  }
  if (queue.length && now - frame.since >= (REACTION_DWELL[frame.mood] ?? 0)) {
    return { mood: queue.shift()!, since: now, queue };
  }
  return { ...frame, queue };
}

export function useCompanionPresentation(target: Reaction, turn: string, busy: boolean, immediate: boolean): Reaction {
  const [frame, setFrame] = useState<ReactionFrame>(() => ({ mood: target, since: performance.now(), queue: [] }));
  const previous = useRef({ turn, busy });
  useEffect(() => {
    const reset = immediate || previous.current.turn !== turn || (busy && !previous.current.busy);
    previous.current = { turn, busy };
    setFrame(current => scheduleReaction(current, target, performance.now(), reset));
  }, [target, turn, busy, immediate]);

  useEffect(() => {
    if (!frame.queue.length || immediate) return;
    const delay = Math.max(0, (REACTION_DWELL[frame.mood] ?? 0) - (performance.now() - frame.since));
    const timer = setTimeout(() => setFrame(current => scheduleReaction(current, current.queue.at(-1) ?? current.mood, performance.now())), delay);
    return () => clearTimeout(timer);
  }, [frame, immediate]);
  return immediate ? target : frame.mood;
}
