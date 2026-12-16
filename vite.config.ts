import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Relative paths, so the built game works from any folder or link.
  base: "./",
  plugins: [react()],
  // three.js alone is about 700 kB. It is one download, cached after the first visit.
  build: { chunkSizeWarningLimit: 900 },
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    environment: "node",
  },
});
