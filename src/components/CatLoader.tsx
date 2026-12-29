import { useEffect, useState } from "react";
import { APP_NAME, INTRO_LINE } from "../lib/brand";
import { useStore } from "../lib/store";
import { CatMascot } from "./CatMascot";

const PAWS = [
  "Unpacking first principles…",
  "Checking the footing…",
  "Following the thread…",
  "Sharpening the pencil…",
  "Asking a good question…",
];

/** Initial full-page cat loading screen (brief, graceful, no blocking). */
export function CatLoader({ onDone }: { onDone: () => void }) {
  const s = useStore();
  const [line, setLine] = useState(PAWS[0]);

  useEffect(() => {
    const t = setInterval(() => setLine(PAWS[Math.floor(Math.random() * PAWS.length)]), 900);
    const done = setTimeout(onDone, 1050);
    return () => {
      clearInterval(t);
      clearTimeout(done);
    };
  }, [onDone]);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-desk">
      <div className="cat-loader-glow pointer-events-none absolute h-72 w-72 rounded-full" />
      {s.settings.appearance?.catEnabled !== false && <CatMascot mood="thinking" size={190} />}
      <p className="display mt-3 text-[19px] text-ink">{APP_NAME}</p>
      <p className="mt-1.5 max-w-[34ch] text-center text-[13.5px] text-ink2">{INTRO_LINE}</p>
      <p className="mt-1 font-mono text-[11px] tracking-wide text-ink3">{line}</p>
      <div className="cat-loader-bar mt-5 h-[2px] w-40 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>
        <span className="cat-loader-fill block h-full w-1/2 rounded-full" style={{ background: "var(--accent)" }} />
      </div>
    </div>
  );
}
