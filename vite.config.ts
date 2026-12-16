import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Relative paths, so the built game works from any folder or link.
  base: "./",
  plugins: [react()],
  // three.js (about 700 kB) and the world map (about 750 kB) are one download, cached after the first visit.
  build: { chunkSizeWarningLimit: 1800 },
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    environment: "node",
  },
});
