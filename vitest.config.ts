import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Unit and server-rendered component tests need no browser DOM environment —
 * and keeping this config separate means `vite build` never has to resolve a
 * test-runner dependency.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
