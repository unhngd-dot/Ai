import { useCallback, useEffect, useState } from "react";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { CatLoader } from "./components/CatLoader";
import AppearanceModal from "./components/AppearanceModal";
import Index from "./components/Index";
import Desk from "./components/Desk";
import Composer from "./components/Composer";
import Margin, { type MarginTab } from "./components/Margin";
import { StoreProvider, useStore } from "./lib/store";
import { AuthProvider, PreviewAuthProvider } from "./lib/auth";
import { cn } from "./utils/cn";
import UpdateChecker, { UpdateProvider } from "./components/UpdateChecker";

import { IS_DORAEMON_APP_PREVIEW } from "./lib/previewMode";
import { APP_NAME } from "./lib/brand";
import { CompanionControlsProvider } from "./components/doraemon/CompanionControls";
import AppPreviewChrome from "./demo/AppPreviewChrome";

const WorkspaceAuthProvider = IS_DORAEMON_APP_PREVIEW ? PreviewAuthProvider : AuthProvider;

function Toasts() {
  const s = useStore();
  if (!s.toasts.length) return null;
  return (
    <div className="pointer-events-none fixed right-4 top-16 z-50 flex w-[min(90vw,360px)] flex-col gap-2">
      {s.toasts.map((t) => (
        <div
          key={t.id}
          className={cn("settle sheet pointer-events-auto flex items-start gap-2.5 rounded-md px-3 py-2.5 shadow-[var(--shadow-2)]")}
          style={{ borderLeft: `3px solid ${t.kind === "err" ? "var(--err)" : t.kind === "ok" ? "var(--ok)" : "var(--accent-2)"}` }}
        >
          <p className="min-w-0 flex-1 text-[12.5px] leading-snug text-ink">{t.text}</p>
          <button onClick={() => s.dismissToast(t.id)} aria-label="Dismiss" className="rounded px-1 text-ink3 hover:text-ink">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

function Shell() {
  const s = useStore();
  const [composing, setComposing] = useState(false);
  const [index, setIndex] = useState(() => typeof window !== "undefined" && window.innerWidth >= 1200);
  const [margin, setMargin] = useState(false);
  const [marginTab, setMarginTab] = useState<MarginTab>("memory");
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [booting, setBooting] = useState(true);
  const finishBooting = useCallback(() => setBooting(false), []);

  const openMarginTo = (tab?: MarginTab) => {
    if (tab) {
      setMarginTab(tab);
      setMargin(true);
    } else {
      setMargin((v) => !v);
    }
  };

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
      } else if (mod && e.key === ",") {
        e.preventDefault();
        setAppearanceOpen((v) => !v);
      } else if (e.key === "Escape" && s.busy) {
        s.stop();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [s]);

  const hasStarted = (s.session?.messages?.length ?? 0) > 0;

  return (
    <div className="storybook-app grain relative flex h-full w-full overflow-hidden bg-desk">
      <Index
        open={index}
        onClose={() => setIndex(false)}
        onOpenApi={() => openMarginTo("api")}
        onOpenAppearance={() => setAppearanceOpen(true)}
      />

      <main className="story-desk desk-stage relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <Desk
          onOpenMargin={openMarginTo}
          onOpenAppearance={() => setAppearanceOpen(true)}
          marginOpen={margin}
          composing={composing}
          onToggleIndex={() => setIndex((v) => !v)}
        />
        {hasStarted && <Composer onActivityChange={setComposing} />}
      </main>

      {margin && <div className="fixed inset-0 z-30 bg-black/40 xl:hidden" onClick={() => setMargin(false)} />}
      <aside
        className={cn(
          "fixed inset-y-0 right-0 z-40 w-[min(95vw,376px)] shrink-0 border-l border-line bg-rail shadow-[var(--shadow-2)] transition-transform duration-300",
          "xl:static xl:z-0 xl:shadow-none",
          margin ? "translate-x-0" : "translate-x-full xl:hidden",
        )}
      >
        <Margin tab={marginTab} onTabChange={setMarginTab} onClose={() => setMargin(false)} />
      </aside>

      <AppearanceModal open={appearanceOpen} onClose={() => setAppearanceOpen(false)} />
      <Toasts />
      {booting && <CatLoader onDone={finishBooting} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary fallbackTitle={`${APP_NAME} hit a display issue`}>
      <CompanionControlsProvider>
        <WorkspaceAuthProvider>
          <StoreProvider>
            <UpdateProvider>
              <AppPreviewChrome><Shell /></AppPreviewChrome>
              {!IS_DORAEMON_APP_PREVIEW && <UpdateChecker />}
            </UpdateProvider>
          </StoreProvider>
        </WorkspaceAuthProvider>
      </CompanionControlsProvider>
    </ErrorBoundary>
  );
}
