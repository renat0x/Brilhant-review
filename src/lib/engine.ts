import type { FromWorker, SearchLimits, ToWorker } from "./engineMessages";
import type { PositionEval } from "./types";

/**
 * The engine could not start or stopped working. `retryable` tells the client whether starting
 * a fresh engine and asking again can help (a crash or a stall can be fixed that way,
 * an unreadable position cannot).
 */
export class EngineError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean = false,
  ) {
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

/** The part of a Web Worker that the client uses (a fake one is used in tests). */
export interface WorkerLike {
  postMessage(message: ToWorker): void;
  terminate(): void;
  onmessage: ((ev: { data: FromWorker }) => void) | null;
  onerror: ((ev: { message?: string; preventDefault?: () => void }) => void) | null;
  onmessageerror: ((ev: unknown) => void) | null;
}

export interface EngineOptions {
  /** Creates the engine worker. */
  createWorker: () => WorkerLike;
  /** Returns the address of the Stockfish file. */
  locateEngine: () => Promise<string>;
  /** Longest silence while the engine is loading. */
  startTimeoutMs: number;
  /** Longest silence while the engine is searching (it reports progress all the time). */
  stallMs: number;
  /** How often the watchdog looks at the engine. */
  tickMs: number;
  /** A watchdog tick this late means the page or the computer was paused. */
  suspendGapMs: number;
  /** How many times one position is tried (each retry starts a fresh engine). */
  attempts: number;
  retryDelayMs: number;
}

const ENGINE_FILE = /^[\w.-]+\.js$/;

function createRealWorker(): WorkerLike {
  return new Worker(new URL("./engine.worker.ts", import.meta.url), {
    type: "module",
  }) as unknown as WorkerLike;
}

async function locateRealEngine(): Promise<string> {
  const base = import.meta.env.BASE_URL;
  let name: unknown;
  try {
    const res = await fetch(`${base}stockfish/engine.json`, { cache: "no-store" });
    if (!res.ok) {
      throw new EngineError(
        "The chess engine files were not found. Run npm run dev (or npm run build) again so they are copied.",
        false,
      );
    }
    name = ((await res.json()) as { file?: unknown }).file;
  } catch (e) {
    if (e instanceof EngineError) throw e;
    // The network failed for a moment: worth another try.
    throw new EngineError("The chess engine files could not be loaded.", true);
  }
  if (typeof name !== "string" || !ENGINE_FILE.test(name)) {
    throw new EngineError("The chess engine files are not valid.", false);
  }
  return new URL(`${base}stockfish/${name}`, document.baseURI).href;
}

export const DEFAULT_OPTIONS: EngineOptions = {
  createWorker: createRealWorker,
  locateEngine: locateRealEngine,
  startTimeoutMs: 45_000,
  stallMs: 45_000,
  tickMs: 1000,
  suspendGapMs: 5000,
  attempts: 3,
  retryDelayMs: 300,
};

interface Waiting<T> {
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
}

interface Request extends Waiting<PositionEval> {
  id: number;
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Page-side handle for the engine worker. The worker (and the heavy WebAssembly file)
 * is only created when the first analysis is requested.
 *
 * If the engine crashes, or goes quiet for too long, the client throws that engine away,
 * starts a fresh one and asks again, so a hiccup does not end the analysis.
 */
export class EngineClient implements PositionAnalyzer {
  private readonly options: EngineOptions;
  private worker: WorkerLike | null = null;
  private ready: Promise<void> | null = null;
  private starting: Waiting<void> | null = null;
  private current: Request | null = null;
  private nextId = 1;
  private disposed = false;
  private queue: Promise<unknown> = Promise.resolve();
  private lastSign = Date.now(); // the last time the engine showed that it is alive
  private lastTick = Date.now();
  private watchdog: ReturnType<typeof setInterval> | undefined;

  /** How many times a fresh engine had to be started after a problem (for diagnostics). */
  restarts = 0;

  constructor(options: Partial<EngineOptions> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  /** Requests are queued: the worker evaluates one position at a time. */
  analyze(fen: string, limits: SearchLimits): Promise<PositionEval> {
    const run = () => this.run(fen, limits);
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Stops the worker for good and rejects everything that is still waiting. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.killWorker();
    const waiting = [this.starting, this.current];
    this.starting = null;
    this.current = null;
    for (const w of waiting) w?.reject(new CancelledError());
  }

  /* ---------- One position, with retries ---------- */

  private async run(fen: string, limits: SearchLimits): Promise<PositionEval> {
    let last: EngineError | null = null;
    for (let attempt = 1; attempt <= this.options.attempts; attempt++) {
      if (this.disposed) throw new CancelledError();
      try {
        await this.ensureReady();
        return await this.request(fen, limits);
      } catch (e) {
        if (this.disposed) throw new CancelledError();
        if (!(e instanceof EngineError) || !e.retryable) throw e;
        last = e;
        console.warn(`[engine] attempt ${attempt} failed: ${e.message}`);
        this.killWorker();
        this.restarts++;
        if (attempt < this.options.attempts) await delay(this.options.retryDelayMs * attempt);
      }
    }
    throw new EngineError(
      `${last?.message ?? "The chess engine stopped working."} (tried ${this.options.attempts} times)`,
      false,
    );
  }

  private ensureReady(): Promise<void> {
    if (this.disposed) return Promise.reject(new CancelledError());
    if (!this.ready || !this.worker) this.ready = this.start();
    return this.ready;
  }

  private async start(): Promise<void> {
    const engineUrl = await this.options.locateEngine();
    if (this.disposed) throw new CancelledError();

    let worker: WorkerLike;
    try {
      worker = this.options.createWorker();
    } catch {
      throw new EngineError("This browser could not start the engine worker.", false);
    }
    this.worker = worker;
    // Messages of a worker that was thrown away are ignored.
    worker.onmessage = (ev) => {
      if (this.worker === worker) this.handle(ev.data);
    };
    worker.onerror = (ev) => {
      ev.preventDefault?.();
      if (this.worker !== worker) return;
      const detail = ev.message ? ` (${ev.message})` : "";
      this.crash(new EngineError(`The chess engine worker crashed${detail}.`, true));
    };
    worker.onmessageerror = () => {
      if (this.worker === worker) {
        this.crash(
          new EngineError("The chess engine sent a message that could not be read.", true),
        );
      }
    };
    this.beginWatch();

    await new Promise<void>((resolve, reject) => {
      this.starting = { resolve, reject };
      this.touch();
      worker.postMessage({ type: "init", engineUrl });
    });
  }

  private request(fen: string, limits: SearchLimits): Promise<PositionEval> {
    return new Promise<PositionEval>((resolve, reject) => {
      const worker = this.worker;
      if (this.disposed || !worker) {
        reject(new CancelledError());
        return;
      }
      const id = this.nextId++;
      this.current = { id, resolve, reject };
      this.touch();
      worker.postMessage({ type: "analyze", id, fen, limits });
    });
  }

  /* ---------- Messages and problems ---------- */

  private handle(msg: FromWorker): void {
    this.touch();
    if (msg.type === "ready") {
      const s = this.starting;
      this.starting = null;
      s?.resolve();
    } else if (msg.type === "result") {
      const cur = this.current;
      if (!cur || cur.id !== msg.id) return;
      this.current = null;
      cur.resolve({ lines: msg.lines });
    } else if (msg.type === "error") {
      if (msg.fatal) {
        this.crash(new EngineError(msg.message, true));
        return;
      }
      const cur = this.current;
      if (cur && cur.id === msg.id) {
        this.current = null;
        cur.reject(new EngineError(msg.message, false));
      }
    }
  }

  /** The engine failed: whoever is waiting gets the error (and `run` starts a fresh engine). */
  private crash(error: EngineError): void {
    const waiting = [this.starting, this.current];
    this.starting = null;
    this.current = null;
    if (waiting.every((w) => w === null)) {
      this.killWorker(); // it died while idle: the next request starts a fresh one
      return;
    }
    for (const w of waiting) w?.reject(error);
  }

  private touch(): void {
    this.lastSign = Date.now();
  }

  private beginWatch(): void {
    if (this.watchdog !== undefined) return;
    this.lastTick = Date.now();
    this.watchdog = setInterval(() => this.tick(), this.options.tickMs);
  }

  private tick(): void {
    const now = Date.now();
    const gap = now - this.lastTick;
    this.lastTick = now;
    if (gap > this.options.suspendGapMs) {
      // The tab or the computer was asleep: that silence says nothing about the engine.
      this.lastSign = now;
      return;
    }
    const loading = this.starting !== null;
    if (!loading && this.current === null) return;
    const limit = loading ? this.options.startTimeoutMs : this.options.stallMs;
    if (now - this.lastSign > limit) {
      this.crash(
        new EngineError(
          loading
            ? "The chess engine took too long to load."
            : "The chess engine stopped responding.",
          true,
        ),
      );
    }
  }

  private killWorker(): void {
    if (this.watchdog !== undefined) clearInterval(this.watchdog);
    this.watchdog = undefined;
    const worker = this.worker;
    this.worker = null;
    this.ready = null;
    try {
      worker?.terminate();
    } catch {
      /* already gone */
    }
  }
}

let shared: EngineClient | null = null;

/** One engine is shared between analyses; it is created again after a cancel. */
export function getEngine(): EngineClient {
  if (!shared || shared.isDisposed) shared = new EngineClient();
  return shared;
}

export function disposeEngine(): void {
  shared?.dispose();
  shared = null;
}
