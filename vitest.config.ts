import { defineConfig } from "vitest/config";

/**
 * Unit tests only cover pure logic in `src/lib`, so they need no React or DOM
 * environment — and keeping this config separate means `vite build` never has
 * to resolve a test-runner dependency.
 */
export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
