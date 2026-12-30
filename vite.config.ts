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
  plugins: [react(), tailwindcss()],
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
    rollupOptions: {
      output: {
        // Keep the heavy, rarely-needed renderers out of the entry chunk so a
        // phone parses ~half as much JavaScript before the first paint.
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (/mermaid|cytoscape|dagre|roughjs|khroma/i.test(id)) return "mermaid";
          if (/pdfjs/i.test(id)) return "pdf";
          if (/katex/i.test(id)) return "katex";
          if (/react-markdown|remark-|rehype-|unified|micromark|mdast|hast-|property-information|space-separated-tokens|comma-separated-tokens|trim-lines|devlop|vfile|unist-|character-entities|decode-named-character/i.test(id))
            return "markdown";
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
          return "vendor";
        },
      },
    },
  },
});
