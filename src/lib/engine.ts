import type { FromWorker, SearchLimits, ToWorker } from "./engineMessages";
import type { PositionEval } from "./types";

/** The engine could not start or stopped working. The user can try again. */
export class EngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineError";
  }
}

/** The analysis was cancelled by the user. */
export class CancelledError extends Error {
  constructor() {
    super("Analysis cancelled");
    this.name = "CancelledError";
  }
}

/** Anything that can evaluate a position (the real engine, or a fake in tests). */
export interface PositionAnalyzer {
  analyze(fen: string, limits: SearchLimits): Promise<PositionEval>;
}

const START_TIMEOUT_MS = 30000;
const EXTRA_SEARCH_TIMEOUT_MS = 15000;
const ENGINE_FILE = /^[\w.-]+\.js$/;

interface Pending {
  resolve: (value: PositionEval) => void;
  reject: (reason: Error) => void;
  timer: number;
}

/**
 * Page-side handle for the engine worker. The worker (and the heavy WebAssembly file)
 * is only created when the first analysis is requested.
 */
export class EngineClient implements PositionAnalyzer {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private pending = new Map<number, Pending>();
  private nextId = 1;
  private disposed = false;
  private queue: Promise<unknown> = Promise.resolve();
  private onReady: (() => void) | null = null;
  private onFatal: ((e: EngineError) => void) | null = null;

  get isDisposed(): boolean {
    return this.disposed;
  }

  /** Requests are queued: the worker evaluates one position at a time. */
  analyze(fen: string, limits: SearchLimits): Promise<PositionEval> {
    const run = () => this.runOne(fen, limits);
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private runOne(fen: string, limits: SearchLimits): Promise<PositionEval> {
    return this.ensureReady().then(
      () =>
        new Promise<PositionEval>((resolve, reject) => {
          if (this.disposed || !this.worker) {
            reject(new CancelledError());
            return;
          }
          const id = this.nextId++;
          const timer = window.setTimeout(() => {
            this.failAll(new EngineError("The chess engine stopped responding."));
          }, limits.movetimeMs + EXTRA_SEARCH_TIMEOUT_MS);
          this.pending.set(id, { resolve, reject, timer });
          this.post({ type: "analyze", id, fen, limits });
        }),
    );
  }

  /** Stops the worker and rejects everything that is still waiting. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.worker?.terminate();
    this.worker = null;
    this.rejectAll(new CancelledError());
    this.onFatal?.(new EngineError("The chess engine was closed."));
  }

  private ensureReady(): Promise<void> {
    if (this.disposed) return Promise.reject(new CancelledError());
    if (!this.ready) {
      this.ready = this.start().catch((e: unknown) => {
        const error = e instanceof Error ? e : new EngineError("The chess engine failed to start.");
        this.dispose();
        throw error;
      });
    }
    return this.ready;
  }

  private async start(): Promise<void> {
    const base = import.meta.env.BASE_URL;
    let file: string;
    try {
      const res = await fetch(`${base}stockfish/engine.json`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data: unknown = await res.json();
      const name = (data as { file?: unknown }).file;
      if (typeof name !== "string" || !ENGINE_FILE.test(name)) throw new Error("bad name");
      file = name;
    } catch {
      throw new EngineError(
        "The chess engine files were not found. Run npm run dev (or npm run build) again so they are copied.",
      );
    }
    if (this.disposed) throw new CancelledError();

    const engineUrl = new URL(`${base}stockfish/${file}`, document.baseURI).href;
    let worker: Worker;
    try {
      worker = new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });
    } catch {
      throw new EngineError("This browser could not start the engine worker.");
    }
    this.worker = worker;
    worker.onmessage = (ev: MessageEvent<FromWorker>) => this.handle(ev.data);
    worker.onerror = () => this.failAll(new EngineError("The chess engine worker crashed."));

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        reject(new EngineError("The chess engine took too long to load."));
      }, START_TIMEOUT_MS);
      this.onReady = () => {
        window.clearTimeout(timer);
        resolve();
      };
      this.onFatal = (e) => {
        window.clearTimeout(timer);
        reject(e);
      };
      this.post({ type: "init", engineUrl });
    });
    this.onReady = null;
    this.onFatal = null;
  }

  private post(message: ToWorker): void {
    this.worker?.postMessage(message);
  }

  private handle(msg: FromWorker): void {
    if (msg.type === "ready") {
      this.onReady?.();
    } else if (msg.type === "result") {
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      window.clearTimeout(entry.timer);
      this.pending.delete(msg.id);
      entry.resolve({ lines: msg.lines });
    } else if (msg.fatal) {
      this.failAll(new EngineError(msg.message));
    } else if (msg.id !== null) {
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      window.clearTimeout(entry.timer);
      this.pending.delete(msg.id);
      entry.reject(new EngineError(msg.message));
    }
  }

  private failAll(error: EngineError): void {
    this.onFatal?.(error);
    this.rejectAll(error);
    this.dispose();
  }

  private rejectAll(error: Error): void {
    const entries = [...this.pending.values()];
    this.pending.clear();
    for (const entry of entries) {
      window.clearTimeout(entry.timer);
      entry.reject(error);
    }
  }
}

let shared: EngineClient | null = null;

/** One engine is shared between analyses; it is created again after an error or a cancel. */
export function getEngine(): EngineClient {
  if (!shared || shared.isDisposed) shared = new EngineClient();
  return shared;
}

export function disposeEngine(): void {
  shared?.dispose();
  shared = null;
}
