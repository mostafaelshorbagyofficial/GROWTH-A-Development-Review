import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    include: ["tests/live/**/*.test.ts"],
    testTimeout: 90_000,
    hookTimeout: 90_000,
  },
});
