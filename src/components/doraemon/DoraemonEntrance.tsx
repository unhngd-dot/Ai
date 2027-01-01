import { useEffect, useRef, useState } from "react";
import { DoraemonCharacter } from "./DoraemonCharacter";
import { cn } from "@/lib/cn";

/**
 * Rebuilt Doraemon Opening Entrance:
 * 1. Crisp Golden Bell (鈴) chime & delicate sky-blue acoustic ripple
 * 2. Smooth bloom into the exact Sitting Doraemon waving hello with joyful (⌒ ⌒) eyes
 * 3. Seamless dissolve directly into the live workspace (zero standing body, zero progress bar)
 */
// Must match the overlay's fade duration, so we only unmount once it is fully transparent.
const FADE_MS = 360;

export function DoraemonEntrance({ onComplete }: { onComplete: () => void }) {
  const [phase, setPhase] = useState<"chime" | "greet" | "dissolve">("chime");
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let finished = false;

    // Fade out, then hand off exactly once (tap, key, or timeline).
    const finish = () => {
      if (finished) return;
      finished = true;
      timers.forEach(clearTimeout);
      setPhase("dissolve");
      timers.push(setTimeout(() => onCompleteRef.current(), FADE_MS));
    };

    timers.push(setTimeout(() => setPhase("greet"), 340));
    timers.push(setTimeout(finish, 1080));
    finishRef.current = finish;
    window.addEventListener("keydown", finish, { once: true });

    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", finish);
    };
  }, []);

  return (
    <div
      onClick={() => finishRef.current()}
      role="status"
      aria-live="polite"
      aria-label="Opening Doraemon"
      className={cn(
        "fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6 select-none transition-[opacity,transform] duration-350 ease-out will-change-[opacity,transform]",
        phase === "dissolve" ? "pointer-events-none scale-[1.015] opacity-0" : "opacity-100"
      )}
      style={{
        backgroundColor: "var(--bg-canvas)",
        backgroundImage: "var(--bg-aurora)",
        color: "var(--text-primary)",
        paddingTop: "var(--safe-top)",
        paddingBottom: "var(--safe-bottom)",
      }}
    >
      {/* Subtle Porcelain & Doraemon Sky Ambient Aura */}
      <div
        className="pointer-events-none absolute h-[360px] w-[360px] rounded-full blur-3xl transition-opacity duration-500"
        style={{
          background:
            "radial-gradient(circle, rgba(0, 158, 230, 0.14) 0%, rgba(245, 184, 0, 0.06) 48%, transparent 72%)",
        }}
      />

      {/* Delicate Concentric Golden-Bell Chime Ripples */}
      <div className="pointer-events-none absolute flex items-center justify-center">
        <span
          className="absolute h-44 w-44 rounded-full border animate-[doraRipple_1.35s_cubic-bezier(0.16,1,0.3,1)_forwards]"
          style={{ borderColor: "rgba(0, 158, 230, 0.20)" }}
        />
        <span
          className="absolute h-44 w-44 rounded-full border animate-[doraRipple_1.35s_cubic-bezier(0.16,1,0.3,1)_0.14s_forwards] opacity-0"
          style={{ borderColor: "rgba(245, 184, 0, 0.24)" }}
        />
      </div>

      {/* Stage Centerpiece: Beat 1 Golden Bell Emblem -> Beat 2 Authentic Sitting Doraemon Wave */}
      <div className="relative flex h-[206px] w-[206px] items-center justify-center">
        {/* Beat 1: Iconic Crimson Collar & Ringing Golden Bell */}
        <div
          className={cn(
            "absolute inset-0 flex items-center justify-center transition-[opacity,transform] duration-300 ease-out",
            phase === "chime"
              ? "scale-100 opacity-100"
              : "pointer-events-none scale-75 opacity-0"
          )}
        >
          <svg
            viewBox="0 0 140 140"
            width="108"
            height="108"
            aria-hidden="true"
            className="overflow-visible"
          >
            <defs>
              <linearGradient id="entrance-bell-grad" x1="0.15" y1="0" x2="0.85" y2="1">
                <stop offset="0%" stopColor="#ffe978" />
                <stop offset="55%" stopColor="#f5be18" />
                <stop offset="100%" stopColor="#d99a00" />
              </linearGradient>
            </defs>
            {/* Crimson Collar Curve */}
            <path
              d="M 22 54 Q 70 72 118 54 C 122 57, 121 65, 115 67 Q 70 84 25 67 C 19 65, 18 57, 22 54 Z"
              fill="#e60012"
              stroke="#141c24"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            {/* Ringing Golden Bell */}
            <g
              style={{ transformOrigin: "70px 66px" }}
              className="animate-[doraBellChime_0.48s_ease-in-out]"
            >
              <circle
                cx="70"
                cy="84"
                r="24"
                fill="url(#entrance-bell-grad)"
                stroke="#141c24"
                strokeWidth="4.2"
              />
              <path d="M 47 79 Q 70 83 93 79" fill="none" stroke="#141c24" strokeWidth="3.4" />
              <path d="M 46.5 85.5 Q 70 89.5 93.5 85.5" fill="none" stroke="#141c24" strokeWidth="3.4" />
              <ellipse cx="70" cy="94" rx="5.2" ry="4" fill="#141c24" />
              <line x1="70" y1="98" x2="70" y2="107.5" stroke="#141c24" strokeWidth="3.4" />
              <circle cx="61" cy="73" r="3.5" fill="#fff9d2" />
            </g>
          </svg>
        </div>

        {/* Beat 2: Exact Beloved Sitting Doraemon Waving Hello */}
        <div
          className={cn(
            "transition-[opacity,transform] duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]",
            phase === "chime"
              ? "translate-y-3 scale-90 opacity-0"
              : "translate-y-0 scale-100 opacity-100"
          )}
        >
          <DoraemonCharacter mood="celebrate" size={184} />
        </div>
      </div>

      {/* Clean Minimal Editorial Brand Lockup (Zero Progress Bar) */}
      <div className="relative mt-2 flex flex-col items-center">
        <span
          className="text-[22px] font-extrabold tracking-[-0.04em]"
          style={{
            color: "var(--text-primary)",
          }}
        >
          Hello, I&apos;m <span style={{ color: "var(--dora-blue)" }}>Doraemon</span>
        </span>
        <span className="mt-1 text-[11px] font-medium tracking-[0.08em] uppercase" style={{ color: "var(--text-muted)" }}>
          Your thoughtful study companion
        </span>

        {/* Signature Triad Breathing Dots (Sky Blue · Collar Red · Bell Gold) */}
        <div className="mt-2.5 flex items-center gap-1.5" aria-hidden="true">
          <span
            className="h-1.5 w-1.5 rounded-full animate-[doraDotPulse_0.9s_ease-in-out_infinite]"
            style={{ background: "#009ee6", animationDelay: "0ms" }}
          />
          <span
            className="h-1.5 w-1.5 rounded-full animate-[doraDotPulse_0.9s_ease-in-out_infinite]"
            style={{ background: "#e60012", animationDelay: "140ms" }}
          />
          <span
            className="h-1.5 w-1.5 rounded-full animate-[doraDotPulse_0.9s_ease-in-out_infinite]"
            style={{ background: "#f5be18", animationDelay: "280ms" }}
          />
        </div>
      </div>
    </div>
  );
}
