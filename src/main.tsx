import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import "katex/dist/katex.min.css";
import "./index.css";
import "./storybook.css";
import App from "./App";
import { previewMode } from "./lib/previewMode";

const DoraemonDemo = lazy(() => import("./demo/DoraemonDemo"));
const showDoraemonDemo = previewMode(window.location.search) === "studio";

if (Capacitor.getPlatform() === "android") {
  document.documentElement.classList.add("native-android");
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {showDoraemonDemo ? (
      <Suspense fallback={<div style={{ padding: 32, fontFamily: "sans-serif" }}>Setting the stage…</div>}>
        <DoraemonDemo />
      </Suspense>
    ) : <App />}
  </StrictMode>
);
