import { useEffect, useState } from "react";
import { APP_NAME, INTRO_LINE } from "../lib/brand";
import { useStore } from "../lib/store";
import { CatMascot, useReducedMotion } from "./CatMascot";

const LOADER_LINES = [
  "Opening a pocket of possibilities…",
  "Finding a sunny little study spot…",
  "Turning the next page…",
  "Sharpening the pencil…",
  "Asking a good question…",
];

/** Initial full-page animated Doraemon loading screen (brief, graceful, no blocking). */
export function CatLoader({ onDone }: { onDone: () => void }) {
  const s = useStore();
  const reducedMotion = useReducedMotion();
  const [lineIndex, setLineIndex] = useState(0);

  useEffect(() => {
    const done = setTimeout(onDone, 1050);
    if (reducedMotion) return () => clearTimeout(done);

    // Cycle in order instead of randomly repeating the same loading message.
    const interval = setInterval(() => {
      setLineIndex((index) => (index + 1) % LOADER_LINES.length);
    }, 900);
    return () => {
      clearInterval(interval);
      clearTimeout(done);
    };
  }, [onDone, reducedMotion]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-desk px-6 text-center"
    >
      <div className="cat-loader-glow pointer-events-none absolute h-72 w-72 rounded-full" />
      {s.settings.appearance?.catEnabled !== false && (
        <CatMascot mood="thinking" size={190} className="relative" />
      )}
      <p className="display relative mt-3 text-[19px] text-ink">{APP_NAME}</p>
      <p className="relative mt-1.5 max-w-[34ch] text-center text-[13.5px] text-ink2">{INTRO_LINE}</p>
      <p className="relative mt-1 font-mono text-[11px] tracking-wide text-ink3">{LOADER_LINES[lineIndex]}</p>
      <div className="cat-loader-bar relative mt-5 h-[2px] w-40 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>
        <span className="cat-loader-fill block h-full w-1/2 rounded-full" style={{ background: "var(--accent)" }} />
      </div>
    </div>
  );
}
