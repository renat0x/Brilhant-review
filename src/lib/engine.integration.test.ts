// Runs the real engine worker with the real Stockfish (inside Node, no browser needed).
// It proves that an analysis is repeatable. It is skipped if the engine files are missing.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeGame } from "./analysis";
import { EvalCache } from "./cache";
import { EngineClient } from "./engine";
import type { WorkerLike } from "./engine";
import type { FromWorker, ToWorker } from "./engineMessages";
import { parsePgn } from "./pgn";
import type { PositionEval } from "./types";

const ENGINE_FILE = join(
  process.cwd(),
  "node_modules",
  "stockfish",
  "bin",
  "stockfish-19-lite-single.js",
);
const available = existsSync(ENGINE_FILE);

interface NodeEngine {
  processCommand(command: string): void;
  listener: (line: string) => void;
}

/** What `new Worker(stockfishUrl)` gives engine.worker.ts, backed by Stockfish running in Node. */
class FakeStockfish {
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onmessageerror: ((ev: unknown) => void) | null = null;
  private readonly engine: NodeEngine;

  constructor(_url: string) {
    // The engine file keeps its state in the module itself, so every engine needs its own copy.
    const require = createRequire(import.meta.url);
    delete require.cache[require.resolve(ENGINE_FILE)];
    const load = require(ENGINE_FILE) as () => NodeEngine;
    this.engine = load();
    // Real workers deliver messages one at a time, later: do the same.
    this.engine.listener = (line) => setTimeout(() => this.onmessage?.({ data: line }), 0);
  }

  postMessage(command: string): void {
    setTimeout(() => this.engine.processCommand(command), 0);
  }

  terminate(): void {
    this.engine.listener = () => undefined;
  }
}

interface FakeSelf {
  postMessage: (message: FromWorker) => void;
  onmessage: ((ev: { data: ToWorker }) => void) | null;
}

/** A page-side worker that runs the real engine.worker.ts code. */
function createEngineWorker(): WorkerLike {
  let dead = false;
  let inside: FakeSelf | null = null;
  const queued: ToWorker[] = [];
  const worker: WorkerLike = {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    postMessage(message) {
      if (inside) deliver(message);
      else queued.push(message);
    },
    terminate() {
      dead = true;
    },
  };
  const deliver = (message: ToWorker) =>
    setTimeout(() => {
      if (!dead) inside?.onmessage?.({ data: message });
    }, 0);

  void (async () => {
    vi.resetModules(); // a fresh copy of the worker code, like a new worker
    const fake: FakeSelf = { postMessage: () => undefined, onmessage: null };
    vi.stubGlobal("self", fake);
    vi.stubGlobal("Worker", FakeStockfish);
    await import("./engine.worker");
    fake.postMessage = (message) =>
      setTimeout(() => {
        if (!dead) worker.onmessage?.({ data: message });
      }, 0);
    inside = fake;
    for (const m of queued.splice(0)) deliver(m);
  })();
  return worker;
}

function newClient(): EngineClient {
  return new EngineClient({
    createWorker: createEngineWorker,
    locateEngine: () => Promise.resolve("file:///engine.js"),
    retryDelayMs: 1,
  });
}

const GAME = parsePgn(
  "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#",
);
// A small search keeps the test fast. The point is that the same limits give the same answer.
const SMALL = { id: "standard" as const, label: "Test", note: "", depth: 9, nodes: 40_000 };

const clients: EngineClient[] = [];
afterEach(() => {
  vi.unstubAllGlobals();
  while (clients.length) clients.pop()?.dispose();
});

const signature = (evals: PositionEval[]) => JSON.stringify(evals);

async function analyze(client: EngineClient): Promise<PositionEval[]> {
  clients.push(client);
  // A new cache every time, so nothing is reused.
  return analyzeGame(
    GAME,
    SMALL,
    client,
    new EvalCache("brillhant-review:test-integration"),
    () => undefined,
  );
}

describe.skipIf(!available)("real Stockfish through the engine worker", () => {
  it("gives the same evaluations every time for the same game", async () => {
    const first = await analyze(newClient());
    const second = await analyze(newClient());
    expect(first).toHaveLength(GAME.fens.length);
    expect(signature(second)).toBe(signature(first));
  }, 60_000);

  it("does not depend on what the engine looked at before", async () => {
    // One engine looks at the whole game; another goes straight to the last positions.
    const client = newClient();
    clients.push(client);
    const cache = () => new EvalCache("brillhant-review:test-integration");
    const full = await analyzeGame(GAME, SMALL, client, cache(), () => undefined);
    const lateOnly = newClient();
    clients.push(lateOnly);
    const tail = { ...GAME, fens: GAME.fens.slice(-4) };
    const partial = await analyzeGame(tail, SMALL, lateOnly, cache(), () => undefined);
    expect(signature(partial)).toBe(signature(full.slice(-4)));
  }, 60_000);

  it("scores a checkmate and sees a forced mate coming", async () => {
    const evals = await analyze(newClient());
    const last = evals[evals.length - 1];
    expect(last.lines[0].score.cp).toBeGreaterThanOrEqual(10000); // White has mated Black
    // Before 17.Rd8# White has a mate in one.
    expect(evals[evals.length - 2].lines[0].score.mate).toBe(1);
    expect(evals[evals.length - 2].lines[0].pv[0]).toBe("d1d8");
  }, 60_000);

  it("recovers by itself when the worker crashes in the middle of a game", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    let created = 0;
    const client = new EngineClient({
      createWorker: () => {
        const worker = createEngineWorker();
        if (++created === 1) {
          // The first engine dies on its third request.
          let asked = 0;
          const post = worker.postMessage.bind(worker);
          worker.postMessage = (m) => {
            if (m.type === "analyze" && ++asked === 3) {
              setTimeout(() => worker.onerror?.({ message: "RuntimeError: unreachable" }), 0);
              return;
            }
            post(m);
          };
        }
        return worker;
      },
      locateEngine: () => Promise.resolve("file:///engine.js"),
      retryDelayMs: 1,
    });
    const crashed = await analyze(client);
    expect(created).toBeGreaterThanOrEqual(2);
    expect(client.restarts).toBe(1);
    const calm = await analyze(newClient());
    expect(signature(crashed)).toBe(signature(calm));
  }, 60_000);
});
