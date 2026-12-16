import { defineConfig } from "vitest/config";
import type { Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Content Security Policy for the production build. The app loads nothing from other sites:
 * scripts, the engine worker and its WebAssembly file all come from the same origin.
 * It is added only to the build, because the dev server needs inline scripts for hot reload.
 * (`'wasm-unsafe-eval'` is required to run WebAssembly; it does not allow JavaScript eval.)
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join("; ");

function securityHeaders(): Plugin {
  return {
    name: "brillhant-review:security-meta",
    apply: "build",
    transformIndexHtml(html) {
      const tags =
        `    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n` +
        `    <meta name="referrer" content="no-referrer" />\n`;
      // Right after the charset tag, which must stay within the first 1024 bytes of the page.
      return html.replace(/(<meta charset="[^"]*" \/>\n)/, `$1${tags}`);
    },
  };
}

// "base: './'" makes the static build work from any folder or subpath.
export default defineConfig({
  plugins: [react(), securityHeaders()],
  base: "./",
  // The engine worker is an ES module (it is bundled separately from the page).
  worker: { format: "es" },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
