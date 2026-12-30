import { useEffect } from "react";
import { APP_NAME, INTRO_LINE } from "../lib/brand";
import { useStore } from "../lib/store";

/** One quiet startup screen, using the same artwork as the app icon. */
export function CatLoader({ onDone }: { onDone: () => void }) {
  const s = useStore();

  useEffect(() => {
    const done = setTimeout(onDone, 800);
    return () => clearTimeout(done);
  }, [onDone]);

  const logoUrl = `${import.meta.env.BASE_URL}Miko.png`;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-desk px-6 text-center"
    >
      <div className="cat-loader-glow pointer-events-none absolute h-72 w-72 rounded-full" />
      {s.settings.appearance?.catEnabled !== false && (
        <div className="relative rounded-2xl border border-line bg-paper p-2 shadow-[var(--shadow-1)]">
          <img src={logoUrl} alt="Miko" className="cat-logo h-28 w-28 object-contain" />
        </div>
      )}
      <p className="display relative mt-4 text-[19px] text-ink">{APP_NAME}</p>
      <p className="relative mt-1.5 max-w-[34ch] text-center text-[13.5px] text-ink2">{INTRO_LINE}</p>
      <p className="relative mt-1 font-mono text-[11px] tracking-wide text-ink3">Preparing your study space…</p>
      <div className="cat-loader-bar relative mt-5 h-[2px] w-40 overflow-hidden rounded-full" style={{ background: "var(--line)" }}>
        <span className="cat-loader-fill block h-full w-1/2 rounded-full" style={{ background: "var(--accent)" }} />
      </div>
    </div>
  );
}
