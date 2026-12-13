// Runs in a Web Worker. It owns the Stockfish engine (which is itself a worker),
// speaks UCI with it, and only sends short, typed messages to the page.
import type { FromWorker, SearchLimits, ToWorker } from "./engineMessages";
import type { EngineLine } from "./types";
import { buildGoCommand, isSafeFen, parseBestMove, parseInfoLine } from "./uci";

const ctx = self as unknown as {
  postMessage(message: FromWorker): void;
  onmessage: ((ev: MessageEvent<ToWorker>) => void) | null;
};

interface Job {
  id: number;
  whiteToMove: boolean;
  lines: Map<number, EngineLine>;
  depth: number;
}

let stockfish: Worker | null = null;
let job: Job | null = null;
let waiter: { until: string; resolve: () => void } | null = null;

function send(command: string): void {
  stockfish?.postMessage(command);
}

function fail(message: string, id: number | null, fatal: boolean): void {
  ctx.postMessage({ type: "error", id, message, fatal });
}

function waitFor(until: string): Promise<void> {
  return new Promise((resolve) => {
    waiter = { until, resolve };
  });
}

function onEngineLine(line: string): void {
  if (waiter && line.startsWith(waiter.until)) {
    const { resolve } = waiter;
    waiter = null;
    resolve();
    return;
  }
  if (!job) return;

  if (line.startsWith("info ")) {
    const parsed = parseInfoLine(line, job.whiteToMove);
    if (parsed && parsed.index <= 2) {
      job.lines.set(parsed.index, parsed.line);
      job.depth = Math.max(job.depth, parsed.depth);
    }
    return;
  }

  if (line.startsWith("bestmove")) {
    const done = job;
    job = null;
    const lines = [...done.lines.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
    if (lines.length === 0) {
      const move = parseBestMove(line);
      if (!move) {
        fail("The engine returned no move for this position.", done.id, false);
        return;
      }
      lines.push({ score: { cp: 0, mate: null }, pv: [move] });
    }
    ctx.postMessage({ type: "result", id: done.id, lines, depth: done.depth });
  }
}

async function init(engineUrl: string): Promise<void> {
  try {
    stockfish = new Worker(engineUrl);
  } catch {
    fail("The chess engine could not be started in this browser.", null, true);
    return;
  }
  stockfish.onmessage = (ev: MessageEvent<unknown>) => {
    if (typeof ev.data === "string") onEngineLine(ev.data);
  };
  stockfish.onerror = () => {
    fail(
      "The chess engine failed to load. WebAssembly may be blocked or the engine files are missing.",
      null,
      true,
    );
  };

  send("uci");
  await waitFor("uciok");
  send("setoption name MultiPV value 2");
  send("setoption name Hash value 64");
  send("isready");
  await waitFor("readyok");
  ctx.postMessage({ type: "ready" });
}

function analyze(id: number, fen: string, limits: SearchLimits): void {
  if (!stockfish) {
    fail("The chess engine is not ready.", id, false);
    return;
  }
  if (job) {
    fail("The engine is busy with another position.", id, false);
    return;
  }
  if (!isSafeFen(fen)) {
    fail("This position could not be read.", id, false);
    return;
  }
  job = { id, whiteToMove: fen.split(" ")[1] !== "b", lines: new Map(), depth: 0 };
  send(`position fen ${fen}`);
  send(buildGoCommand(limits));
}

ctx.onmessage = (ev) => {
  const msg = ev.data;
  if (msg.type === "init") void init(msg.engineUrl);
  else if (msg.type === "analyze") analyze(msg.id, msg.fen, msg.limits);
};
