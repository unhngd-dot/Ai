import { useEffect, useState } from "react";
import Index from "./components/Index";
import Desk from "./components/Desk";
import Composer from "./components/Composer";
import Margin from "./components/Margin";
import { StoreProvider, useStore } from "./lib/store";
import { cn } from "./utils/cn";

function Toasts() {
  const s = useStore();
  if (!s.toasts.length) return null;
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex w-[min(92vw,400px)] -translate-x-1/2 flex-col gap-2">
      {s.toasts.map((t) => (
        <div
          key={t.id}
          className={cn("settle sheet pointer-events-auto flex items-start gap-2.5 rounded-md px-3 py-2.5 shadow-[var(--shadow-2)]")}
          style={{ borderLeft: `3px solid ${t.kind === "err" ? "var(--err)" : t.kind === "ok" ? "var(--ok)" : "var(--accent-2)"}` }}
        >
          <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-ink">{t.text}</p>
          <button onClick={() => s.dismissToast(t.id)} className="rounded p-0.5 text-ink3 hover:text-ink">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

function Shell() {
  const s = useStore();
  const [index, setIndex] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1100);
  const [margin, setMargin] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1400);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setIndex((v) => !v);
      } else if (mod && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setMargin((v) => !v);
      } else if (mod && e.key.toLowerCase() === "n") {
        e.preventDefault();
        s.addSession();
      } else if (e.key === "Escape" && s.busy) {
        s.stop();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [s]);

  return (
    <div className="grain relative flex h-full w-full overflow-hidden">
      <Index open={index} onClose={() => setIndex(false)} />

      <main className="relative flex min-w-0 flex-1 flex-col">
        <Desk onOpenMargin={() => setMargin((v) => !v)} marginOpen={margin} onToggleIndex={() => setIndex((v) => !v)} />
        <Composer />
      </main>

      {margin && <div className="fixed inset-0 z-30 bg-black/40 xl:hidden" onClick={() => setMargin(false)} />}
      <aside
        className={cn(
          "fixed inset-y-0 right-0 z-40 w-[min(94vw,330px)] shrink-0 border-l border-line shadow-[var(--shadow-2)] transition-transform duration-300",
          "xl:static xl:z-0 xl:shadow-none",
          margin ? "translate-x-0" : "translate-x-full xl:hidden",
        )}
      >
        <Margin onClose={() => setMargin(false)} />
      </aside>

      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
