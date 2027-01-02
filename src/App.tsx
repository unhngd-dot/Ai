import { DoraemonApp } from "./components/DoraemonApp";
import { AndroidUpdateModal, UpdateProvider } from "./components/AndroidUpdateChecker";
import { MarkdownLesson } from "./components/MarkdownLesson";
import { DIAGRAM_DEMO_MARKDOWN } from "./lib/diagramDemo";
import { DoraemonCharacter } from "./components/doraemon/DoraemonCharacter";
import type { DoraemonMood } from "./lib/types";

function isDiagramDemo(): boolean {
  if (typeof window === "undefined") return false;
  return (
    new URLSearchParams(window.location.search).get("demo") === "diagrams" ||
    window.location.hash === "#diagrams"
  );
}

function isUiPreview(): boolean {
  if (typeof window === "undefined") return false;
  const demo = new URLSearchParams(window.location.search).get("demo");
  return demo === "app" || demo === "doraemon-app" || window.location.hash === "#app";
}

const CHARACTER_MOODS: { mood: DoraemonMood; label: string }[] = [
  { mood: "sitting", label: "Sitting — idle breathing" },
  { mood: "waving", label: "Waving hello" },
  { mood: "celebrate", label: "Celebrate — click him!" },
  { mood: "thinking", label: "Thinking" },
  { mood: "writing", label: "Writing" },
  { mood: "sleepy", label: "Sleepy" },
];

export default function App() {
  // Animation lab: every Doraemon mood live. Open ?demo=character or #character.
  if (
    new URLSearchParams(window.location.search).get("demo") === "character" ||
    window.location.hash === "#character"
  ) {
    return (
      <div className="h-dvh w-full overflow-y-auto" style={{ background: "var(--bg-canvas)" }}>
        <div className="mx-auto max-w-4xl px-4 py-8">
          <h1 className="text-center text-[22px] font-bold" style={{ color: "var(--text-primary)" }}>
            Character animation lab
          </h1>
          <p className="mt-1 text-center text-[13px]" style={{ color: "var(--text-muted)" }}>
            Every mood, running on the same CSS rig the app uses. Click any Doraemon to pet him.
          </p>
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3">
            {CHARACTER_MOODS.map(({ mood, label }) => (
              <figure
                key={mood}
                className="rounded-3xl border p-3"
                style={{ background: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
              >
                <div className="flex justify-center">
                  <DoraemonCharacter mood={mood} size={168} />
                </div>
                <figcaption className="mt-1 text-center text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  {label}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Visual showcase of every figure fence (charts, network, sankey, 3D,
  // mermaid, plots, SVG) — no API key needed. Open ?demo=diagrams or #diagrams.
  if (isDiagramDemo()) {
    return (
      <div className="h-dvh w-full overflow-y-auto" style={{ background: "var(--bg-canvas)" }}>
        <header
          className="sticky top-0 z-10 border-b"
          style={{
            borderColor: "var(--border-subtle)",
            background: "color-mix(in srgb, var(--bg-canvas) 94%, transparent)",
            backdropFilter: "blur(12px)",
          }}
        >
          <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border"
                style={{ borderColor: "var(--border-subtle)", background: "var(--bg-elevated)" }}
              >
                <DoraemonCharacter avatarOnly size={22} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-semibold" style={{ color: "var(--text-primary)" }}>
                  Figure gallery
                </span>
                <span className="block truncate text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Every figure the tutor can draw, rendered natively
                </span>
              </span>
            </div>
            <a
              href="/?demo=app"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors hover:bg-[var(--bg-hover)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              Back to workspace
            </a>
          </div>
        </header>
        <div className="mx-auto w-full max-w-3xl px-4 pt-6 pb-12 sm:px-6">
          <MarkdownLesson content={DIAGRAM_DEMO_MARKDOWN} />
          <p className="mt-8 text-center text-[12px]" style={{ color: "var(--text-muted)" }}>
            Hover the charts for exact values, drag the 3D scenes to orbit, and expand any
            figure to read it full screen.
          </p>
        </div>
      </div>
    );
  }

  return (
    <UpdateProvider>
      <DoraemonApp demoMode={isUiPreview()} />
      {!isUiPreview() && <AndroidUpdateModal />}
    </UpdateProvider>
  );
}
