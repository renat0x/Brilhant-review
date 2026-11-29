import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// "base: './'" makes the static build work from any folder or subpath.
export default defineConfig({
  plugins: [react()],
  base: "./",
  // The engine worker is an ES module (it is bundled separately from the page).
  worker: { format: "es" },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
