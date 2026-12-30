import { defineConfig } from "vitest/config";

/**
 * Unit tests cover pure logic and the standalone animation rig, so they need no DOM
 * environment — and keeping this config separate means `vite build` never has
 * to resolve a test-runner dependency.
 */
export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
