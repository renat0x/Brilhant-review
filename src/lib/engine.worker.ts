// Runs in a Web Worker. It owns the Stockfish engine (which is itself a worker),
// speaks UCI with it, and only sends short, typed messages to the page.
import type { FromWorker, SearchLimits, ToWorker } from "./engineMessages";
import type { EngineLine } from "./types";
import { buildGoCommand, isSafeFen, parseBestMove, parseInfoLine, parseTerminalInfo } from "./uci";

const ctx = self as unknown as {
  postMessage(message: FromWorker): void;
  onmessage: ((ev: MessageEvent<ToWorker>) => void) | null;
};

/** The same size for every analysis, so the engine behaves the same way every time. */
const HASH_MB = 32;
/** The page is told at most this often that the engine is still working. */
const PROGRESS_EVERY_MS = 400;

interface Job {
  id: number;
  whiteToMove: boolean;
  lines: Map<number, EngineLine>;
  terminal: EngineLine | null;
  depth: number;
  lastProgress: number;
}

let stockfish: Worker | null = null;
let job: Job | null = null;
let waiter: { until: string; resolve: () => void } | null = null;
let starting = false;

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
      const now = Date.now();
      if (now - job.lastProgress >= PROGRESS_EVERY_MS) {
        job.lastProgress = now;
        ctx.postMessage({ type: "progress", id: job.id });
      }
    } else if (!parsed) {
      job.terminal = parseTerminalInfo(line, job.whiteToMove) ?? job.terminal;
    }
    return;
  }

  if (line.startsWith("bestmove")) {
    const done = job;
    job = null;
    const lines = [...done.lines.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
    if (lines.length === 0) {
      const move = parseBestMove(line);
      if (move) {
        lines.push({ score: { cp: 0, mate: null }, pv: [move] });
      } else if (done.terminal) {
        // Nothing to search: the game is over in this position.
        lines.push(done.terminal);
      } else {
        fail("The engine returned no move for this position.", done.id, false);
        return;
      }
    }
    ctx.postMessage({ type: "result", id: done.id, lines, depth: done.depth });
  }
}

async function init(engineUrl: string): Promise<void> {
  if (starting || stockfish) return;
  starting = true;
  try {
    stockfish = new Worker(engineUrl);
  } catch {
    starting = false;
    fail("The chess engine could not be started in this browser.", null, true);
    return;
  }
  stockfish.onmessage = (ev: MessageEvent<unknown>) => {
    if (typeof ev.data !== "string") return;
    try {
      onEngineLine(ev.data);
    } catch (e) {
      fail(`The engine output could not be read (${describe(e)}).`, job?.id ?? null, true);
    }
  };
  stockfish.onerror = (ev: ErrorEvent) => {
    // Handled here: without this the error would also travel up and be reported twice.
    ev.preventDefault();
    fail(
      `The chess engine stopped working${ev.message ? ` (${ev.message})` : ""}. ` +
        "WebAssembly may be blocked or the browser ran out of memory.",
      job?.id ?? null,
      true,
    );
  };
  stockfish.onmessageerror = () => {
    fail("The chess engine sent a message that could not be read.", job?.id ?? null, true);
  };

  try {
    // The commands go out together: the engine answers each one in order.
    const uciok = waitFor("uciok");
    send("uci");
    await uciok;
    send("setoption name MultiPV value 2");
    send(`setoption name Hash value ${HASH_MB}`);
    const readyok = waitFor("readyok");
    send("isready");
    await readyok;
    starting = false;
    ctx.postMessage({ type: "ready" });
  } catch (e) {
    starting = false;
    fail(`The chess engine could not be set up (${describe(e)}).`, null, true);
  }
}

function describe(e: unknown): string {
  return e instanceof Error ? e.message : "unknown error";
}

async function analyze(id: number, fen: string, limits: SearchLimits): Promise<void> {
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
  const mine: Job = {
    id,
    whiteToMove: fen.split(" ")[1] !== "b",
    lines: new Map(),
    terminal: null,
    depth: 0,
    lastProgress: Date.now(),
  };
  // `job` is set before the first await so a second request cannot slip in.
  job = mine;

  // A clean start for every position (empty hash tables and history): the answer then depends
  // only on the position and the limits, not on what the engine looked at before.
  const clean = waitFor("readyok");
  send("ucinewgame");
  send("isready");
  await clean;
  if (job !== mine) return; // the request was abandoned meanwhile

  send(`position fen ${fen}`);
  send(buildGoCommand(limits));
}

ctx.onmessage = (ev) => {
  const msg = ev.data;
  const report = (e: unknown) => fail(`The engine worker failed (${describe(e)}).`, null, true);
  try {
    if (msg.type === "init") init(msg.engineUrl).catch(report);
    else if (msg.type === "analyze") analyze(msg.id, msg.fen, msg.limits).catch(report);
  } catch (e) {
    report(e);
  }
};
