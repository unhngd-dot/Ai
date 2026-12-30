import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * "/" so the bundled app works when the Express server serves `dist/` from the
 * origin root (and on any normal static host). GitHub Pages needs the repo
 * sub-path, so deploy.yml builds with VITE_BASE=/Ai/. Android passes
 * `--base=./` on the CLI for file:// loading inside the Capacitor shell.
 */
const base = process.env.VITE_BASE || "/";

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), {
    name: "doraemon-preview-entry",
    configureServer(server) {
      // Opt-in local preview only; normal dev and production routes are unchanged.
      if (!["1", "app"].includes(process.env.MASCOT_DEMO ?? "")) return;
      server.middlewares.use((req, res, next) => {
        if (req.url === "/") {
          res.writeHead(302, { Location: process.env.MASCOT_DEMO === "app" ? "/?demo=doraemon-app" : "/?demo=doraemon" });
          res.end();
          return;
        }
        next();
      });
    },
  }],
  server: {
    host: "0.0.0.0",
    // Allow Arena's ephemeral preview hostname during local development.
    allowedHosts: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  build: {
    // NOTE: Android loads the bundle from a Capacitor WebView over its local
    // scheme, and the 1.0.5 chunk split (manualChunks + modulepreload graph)
    // produced a black screen there. Keep ONE entry chunk, exactly like the
    // 1.0.4 build that worked on device. Dynamic imports (mermaid, pdf) still
    // split off on their own, which the app already handled before.
    chunkSizeWarningLimit: 1200,
  },
});
