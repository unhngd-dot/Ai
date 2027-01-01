import { DoraemonApp } from "./components/DoraemonApp";
import { AndroidUpdateModal, UpdateProvider } from "./components/AndroidUpdateChecker";
import { MarkdownLesson } from "./components/MarkdownLesson";
import { DIAGRAM_DEMO_MARKDOWN } from "./lib/diagramDemo";

function isDiagramDemo(): boolean {
  if (typeof window === "undefined") return false;
  return (
    new URLSearchParams(window.location.search).get("demo") === "diagrams" ||
    window.location.hash === "#diagrams"
  );
}

export default function App() {
  // Visual showcase of every figure fence (charts, network, sankey, 3D,
  // mermaid, plots, SVG) — no API key needed. Open ?demo=diagrams or #diagrams.
  if (isDiagramDemo()) {
    return (
      <div className="h-dvh w-full overflow-y-auto" style={{ background: "var(--bg-canvas)" }}>
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
          <MarkdownLesson content={DIAGRAM_DEMO_MARKDOWN} />
          <p className="mt-8 text-center text-[12px]" style={{ color: "var(--text-muted)" }}>
            Diagram showcase · Doraemon renders every fence above natively — hover the charts, drag the 3D scenes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <UpdateProvider>
      <DoraemonApp />
      <AndroidUpdateModal />
    </UpdateProvider>
  );
}
