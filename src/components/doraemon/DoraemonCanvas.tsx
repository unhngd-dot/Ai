import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import idle from "../../assets/doraemon/idle.png";
import thinking from "../../assets/doraemon/thinking.png";
import writing from "../../assets/doraemon/writing.png";
import waiting from "../../assets/doraemon/waiting.png";
import celebrate from "../../assets/doraemon/celebrate.png";
import sleepy from "../../assets/doraemon/sleepy.png";

export type DoraemonMood = "idle" | "thinking" | "writing" | "waiting" | "celebrate" | "sleepy";
export type DoraemonView = "front" | "three-quarter";

/** One animation loop, in seconds, mirrored by the motion-studio progress bar. */
export const LOOP_SECONDS = 6;

export interface StageControls {
  mood: DoraemonMood;
  playing: boolean;
  speed: number;
  view: DoraemonView;
  replay: number;
}

const SPRITES: Record<DoraemonMood, string> = {
  idle,
  thinking,
  writing,
  waiting,
  celebrate,
  sleepy,
};

function spriteFor(mood: DoraemonMood): string {
  return SPRITES[mood] ?? SPRITES.idle;
}

/**
 * The character stage. It renders the classic 2D Doraemon — the exact
 * blue robot-cat from the reference artwork — as a crisp sprite, with a
 * lightweight motion rig on top (breathing, bobbing, expression reactions,
 * drag-to-turn). The stage keeps the same controls interface the study app
 * and the motion studio already use, so nothing else needs to change.
 */
export default function DoraemonCanvas({
  controls,
  onProgress,
  embedded = false,
  label = "Interactive Doraemon. Drag horizontally to turn the character.",
  fallback,
}: {
  controls: StageControls;
  onProgress?: (time: number) => void;
  embedded?: boolean;
  label?: string;
  fallback?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(controls);
  const progress = useRef(onProgress);
  const [failed, setFailed] = useState(false);
  latest.current = controls;
  progress.current = onProgress;

  useEffect(() => {
    const container = host.current;
    if (!container) return;

    const img = container.querySelector<HTMLImageElement>("img.dora-sprite");
    let frame = 0;
    let time = 0;
    let previous = performance.now();
    let report = 0;
    let dragYaw = 0;
    let dragging = false;
    let lastX = 0;
    let lastReplay = latest.current.replay;

    const onDown = (event: PointerEvent) => {
      if (embedded) return;
      dragging = true;
      lastX = event.clientX;
      (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      if (!dragging) return;
      dragYaw += (event.clientX - lastX) * 0.006;
      dragYaw = Math.max(-0.5, Math.min(0.5, dragYaw));
      lastX = event.clientX;
    };
    const onUp = () => {
      dragging = false;
    };

    container.addEventListener("pointerdown", onDown);
    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerup", onUp);
    container.addEventListener("pointercancel", onUp);

    const render = (now: number) => {
      const current = latest.current;
      if (current.replay !== lastReplay) {
        time = 0;
        lastReplay = current.replay;
      }
      const delta = Math.min((now - previous) / 1000, 0.05);
      previous = now;
      if (current.playing) time += delta * current.speed;

      const { mood, view } = current;
      const t = time;
      const wave = Math.sin(t * 1.25);
      const bob = Math.sin(t * 2.2) * 0.028;

      let tiltZ = 0;
      let tiltX = 0;
      let scaleY = 1 + 0.006 * wave;
      let lift = bob;
      const rotateY = view === "three-quarter" ? -0.16 : 0;

      if (mood === "thinking") {
        tiltZ = -0.05 + 0.02 * wave;
        lift = bob * 0.6;
      } else if (mood === "writing") {
        tiltX = 0.04;
        tiltZ = -0.03;
        lift = bob * 0.5;
      } else if (mood === "waiting") {
        tiltZ = 0.02 + 0.03 * Math.sin(Math.min(t / 3.8, 1) * Math.PI);
      } else if (mood === "celebrate") {
        lift = Math.abs(Math.sin(t * 3)) * 0.09 + 0.03;
        scaleY = 1 + 0.02 * Math.sin(t * 3);
        tiltZ = 0.03 * Math.sin(t * 3);
      } else if (mood === "sleepy") {
        tiltZ = 0.09;
        tiltX = 0.06;
        lift = Math.sin(t * 1.1) * 0.02;
        scaleY = 0.99 + 0.008 * Math.sin(t * 1.1);
      }

      const yaw = rotateY + dragYaw;
      const transform =
        `translateY(${(lift * 100).toFixed(2)}%) ` +
        `scaleY(${scaleY.toFixed(4)}) ` +
        `rotateX(${(tiltX * 57.3).toFixed(2)}deg) ` +
        `rotateZ(${(tiltZ * 57.3).toFixed(2)}deg) ` +
        `rotateY(${(yaw * 57.3).toFixed(2)}deg)`;
      if (img) {
        img.style.transform = transform;
        img.style.transformOrigin = "center bottom";
      }

      const sparkles = container.querySelector<HTMLElement>(".dora-sparkles");
      if (sparkles) sparkles.style.opacity = mood === "celebrate" ? "1" : "0";

      if (now - report > 80) {
        progress.current?.(time % LOOP_SECONDS);
        report = now;
      }
      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(frame);
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("pointermove", onMove);
      container.removeEventListener("pointerup", onUp);
      container.removeEventListener("pointercancel", onUp);
    };
  }, []);

  useEffect(() => {
    host.current?.querySelector("img.dora-sprite")?.setAttribute("aria-label", label);
  }, [label]);

  const sparkleStyle = { "--d": "0s" } as CSSProperties;

  return (
    <div
      className={embedded ? "dora-character-canvas dora-character-embedded" : "dora-canvas"}
      ref={host}
    >
      {failed ? (
        embedded ? (
          <div className="dora-character-fallback">{fallback}</div>
        ) : (
          <div className="dora-sprite-fallback" role="alert">
            <strong>The character artwork could not load.</strong>
            <p>Reload the page to try again.</p>
          </div>
        )
      ) : (
        <>
          <img
            className="dora-sprite"
            src={spriteFor(controls.mood)}
            alt={label}
            draggable={false}
            onError={() => setFailed(true)}
          />
          {!embedded && (
            <div className="dora-sparkles" aria-hidden="true">
              <span style={sparkleStyle}>✦</span>
              <span style={{ "--d": ".5s" } as CSSProperties}>✧</span>
              <span style={{ "--d": "1s" } as CSSProperties}>✦</span>
              <span style={{ "--d": "1.5s" } as CSSProperties}>✧</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
