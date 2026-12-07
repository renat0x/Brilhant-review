// Copies the Stockfish (lite, single-threaded) files from node_modules
// into public/stockfish so the browser can load them as a Web Worker.
// Runs automatically before `npm run dev` and `npm run build`.
import { existsSync, mkdirSync, copyFileSync, readdirSync, writeFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkgDir = join(root, "node_modules", "stockfish");
const outDir = join(root, "public", "stockfish");

if (!existsSync(pkgDir)) {
  console.error("\n[engine] The 'stockfish' package is not installed. Run: npm install\n");
  process.exit(1);
}

// Search the package for the lite single-threaded build (.js + .wasm).
function walk(dir, found = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, found);
    else found.push(full);
  }
  return found;
}

const files = walk(pkgDir);
const js = files.find((f) => /lite-single\.js$/.test(f));
const wasm = files.find((f) => /lite-single\.wasm$/.test(f));

if (!js || !wasm) {
  console.error(
    "\n[engine] Could not find the lite single-threaded Stockfish files in node_modules/stockfish.\n",
  );
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const jsName = js.split(/[\\/]/).pop();
const wasmName = wasm.split(/[\\/]/).pop();
copyFileSync(js, join(outDir, jsName));
copyFileSync(wasm, join(outDir, wasmName));
writeFileSync(join(outDir, "engine.json"), JSON.stringify({ file: jsName }));
console.log(`[engine] Copied ${jsName} to public/stockfish`);
