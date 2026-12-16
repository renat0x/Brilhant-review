import { afterEach, describe, expect, it, vi } from "vitest";
import { CancelledError, EngineClient, EngineError } from "./engine";
import type { EngineOptions, WorkerLike } from "./engine";
import type { FromWorker, ToWorker } from "./engineMessages";

const FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const LIMITS = { depth: 10, nodes: 10000 };
const RESULT = { lines: [{ score: { cp: 20, mate: null }, pv: ["e2e4"] }] };

/** A fake engine worker. `behaviour` decides how it reacts to every message. */
class ScriptedWorker implements WorkerLike {
  onmessage: WorkerLike["onmessage"] = null;
  onerror: WorkerLike["onerror"] = null;
  onmessageerror: WorkerLike["onmessageerror"] = null;
  terminated = false;
  received: ToWorker[] = [];

  constructor(
    readonly index: number,
    private readonly behaviour: (w: ScriptedWorker, m: ToWorker) => void,
  ) {}

  postMessage(message: ToWorker): void {
    this.received.push(message);
    queueMicrotask(() => {
      if (!this.terminated) this.behaviour(this, message);
    });
  }

  terminate(): void {
    this.terminated = true;
  }

  emit(message: FromWorker): void {
    this.onmessage?.({ data: message });
  }

  crash(message = "boom"): void {
    this.onerror?.({ message, preventDefault: () => undefined });
  }
}

type Behaviour = (w: ScriptedWorker, m: ToWorker) => void;

/** The well-behaved engine: ready after init, one result per request. */
const healthy: Behaviour = (w, m) => {
  if (m.type === "init") w.emit({ type: "ready" });
  else w.emit({ type: "result", id: m.id, lines: RESULT.lines, depth: 10 });
};

function setup(
  behaviours: Behaviour[],
  extra: Partial<EngineOptions> = {},
): { client: EngineClient; workers: ScriptedWorker[] } {
  const workers: ScriptedWorker[] = [];
  const client = new EngineClient({
    createWorker: () => {
      // The last behaviour is used again if more workers are needed.
      const behaviour = behaviours[Math.min(workers.length, behaviours.length - 1)];
      const worker = new ScriptedWorker(workers.length, behaviour);
      workers.push(worker);
      return worker;
    },
    locateEngine: () => Promise.resolve("http://localhost/stockfish/engine.js"),
    tickMs: 10,
    stallMs: 120,
    startTimeoutMs: 120,
    suspendGapMs: 1000,
    retryDelayMs: 1,
    ...extra,
  });
  return { client, workers };
}

const clients: EngineClient[] = [];
function track<T extends { client: EngineClient }>(s: T): T {
  clients.push(s.client);
  return s;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  while (clients.length) clients.pop()?.dispose();
});

describe("EngineClient", () => {
  it("starts the engine on the first request and returns the lines", async () => {
    const { client, workers } = track(setup([healthy]));
    expect(workers).toHaveLength(0); // nothing is loaded before it is needed
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
    expect(workers).toHaveLength(1);
    const init = workers[0].received[0];
    expect(init).toEqual({ type: "init", engineUrl: "http://localhost/stockfish/engine.js" });
  });

  it("sends the limits with every request and reuses the same engine", async () => {
    const { client, workers } = track(setup([healthy]));
    await client.analyze(FEN, LIMITS);
    await client.analyze(FEN, { depth: 12, nodes: 5000 });
    expect(workers).toHaveLength(1);
    const asks = workers[0].received.filter((m) => m.type === "analyze");
    expect(asks.map((m) => (m.type === "analyze" ? m.limits : null))).toEqual([
      LIMITS,
      { depth: 12, nodes: 5000 },
    ]);
  });

  it("answers one position at a time, in order", async () => {
    let running = 0;
    let most = 0;
    const slow: Behaviour = (w, m) => {
      if (m.type === "init") return w.emit({ type: "ready" });
      running++;
      most = Math.max(most, running);
      setTimeout(() => {
        running--;
        w.emit({ type: "result", id: m.id, lines: RESULT.lines, depth: 1 });
      }, 5);
    };
    const { client } = track(setup([slow]));
    await Promise.all([1, 2, 3, 4].map(() => client.analyze(FEN, LIMITS)));
    expect(most).toBe(1);
  });

  it("starts a fresh engine and asks again after the worker crashes", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const crashing: Behaviour = (w, m) => {
      if (m.type === "init") w.emit({ type: "ready" });
      else w.crash("RuntimeError: memory access out of bounds");
    };
    const { client, workers } = track(setup([crashing, healthy]));
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
    expect(workers).toHaveLength(2);
    expect(workers[0].terminated).toBe(true);
    expect(client.restarts).toBe(1);
  });

  it("recovers from a fatal error message in the same way", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const fatal: Behaviour = (w, m) => {
      if (m.type === "init") w.emit({ type: "ready" });
      else w.emit({ type: "error", id: m.id, message: "The engine failed.", fatal: true });
    };
    const { client, workers } = track(setup([fatal, healthy]));
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
    expect(workers).toHaveLength(2);
  });

  it("recovers when the engine fails to start", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const brokenStart: Behaviour = (w, m) => {
      if (m.type === "init") w.emit({ type: "error", id: null, message: "no wasm", fatal: true });
    };
    const { client, workers } = track(setup([brokenStart, healthy]));
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
    expect(workers).toHaveLength(2);
  });

  it("gives up after three tries and says so", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const crashing: Behaviour = (w, m) => {
      if (m.type === "init") w.emit({ type: "ready" });
      else w.crash();
    };
    const { client, workers } = track(setup([crashing]));
    const error = await client.analyze(FEN, LIMITS).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EngineError);
    expect((error as EngineError).message).toMatch(/tried 3 times/);
    expect(workers).toHaveLength(3);
    expect(workers.every((w) => w.terminated)).toBe(true);
  });

  it("does not start another engine for a position it cannot read", async () => {
    const unreadable: Behaviour = (w, m) => {
      if (m.type === "init") w.emit({ type: "ready" });
      else
        w.emit({
          type: "error",
          id: m.id,
          message: "This position could not be read.",
          fatal: false,
        });
    };
    const { client, workers } = track(setup([unreadable]));
    await expect(client.analyze(FEN, LIMITS)).rejects.toThrow("This position could not be read.");
    expect(workers).toHaveLength(1);
    expect(workers[0].terminated).toBe(false);
  });

  it("keeps working after a position that could not be read", async () => {
    let first = true;
    const flaky: Behaviour = (w, m) => {
      if (m.type === "init") return w.emit({ type: "ready" });
      if (first) {
        first = false;
        return w.emit({ type: "error", id: m.id, message: "bad", fatal: false });
      }
      w.emit({ type: "result", id: m.id, lines: RESULT.lines, depth: 1 });
    };
    const { client } = track(setup([flaky]));
    await expect(client.analyze(FEN, LIMITS)).rejects.toThrow("bad");
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
  });

  it("starts a fresh engine when the old one goes silent", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const silent: Behaviour = (w, m) => {
      if (m.type === "init") w.emit({ type: "ready" });
      // never answers a request
    };
    const { client, workers } = track(setup([silent, healthy]));
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
    expect(workers).toHaveLength(2);
    expect(workers[0].terminated).toBe(true);
  });

  it("starts a fresh engine when loading takes too long", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const neverReady: Behaviour = () => undefined;
    const { client, workers } = track(setup([neverReady, healthy]));
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
    expect(workers).toHaveLength(2);
  });

  it("does not mistake a long search for a stall while the engine reports progress", async () => {
    const longSearch: Behaviour = (w, m) => {
      if (m.type === "init") return w.emit({ type: "ready" });
      // five times longer than the stall limit, with a sign of life every 30 ms
      let ticks = 0;
      const timer = setInterval(() => {
        if (w.terminated) return clearInterval(timer);
        if (++ticks < 20) w.emit({ type: "progress", id: m.id });
        else {
          clearInterval(timer);
          w.emit({ type: "result", id: m.id, lines: RESULT.lines, depth: 20 });
        }
      }, 30);
    };
    const { client, workers } = track(setup([longSearch]));
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
    expect(workers).toHaveLength(1);
  });

  it("does not blame the engine when the page was paused", async () => {
    vi.useFakeTimers();
    const quiet: Behaviour = (w, m) => {
      if (m.type === "init") w.emit({ type: "ready" });
      // answers only when the test says so
    };
    const { client, workers } = track(setup([quiet]));
    const result = client.analyze(FEN, LIMITS);
    await vi.advanceTimersByTimeAsync(5);
    expect(workers).toHaveLength(1);
    // The computer sleeps for a minute: the clock jumps, no timer runs in the meantime.
    vi.setSystemTime(Date.now() + 60_000);
    await vi.advanceTimersByTimeAsync(10);
    expect(workers[0].terminated).toBe(false);
    const ask = workers[0].received.find((m) => m.type === "analyze");
    workers[0].emit({
      type: "result",
      id: ask?.type === "analyze" ? ask.id : -1,
      lines: RESULT.lines,
      depth: 1,
    });
    await expect(result).resolves.toEqual(RESULT);
    expect(workers).toHaveLength(1);
  });

  it("ignores answers from an engine that was thrown away", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const lateAnswer: Behaviour = (w, m) => {
      if (m.type === "init") return w.emit({ type: "ready" });
      // answers after it was replaced, with a result that must not be used
      setTimeout(() => w.emit({ type: "result", id: m.id, lines: [], depth: 1 }), 200);
    };
    const { client, workers } = track(setup([lateAnswer, healthy]));
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
    workers[0].terminated = false; // pretend the old worker still talks
    workers[0].emit({ type: "result", id: 1, lines: [], depth: 1 });
    await expect(client.analyze(FEN, LIMITS)).resolves.toEqual(RESULT);
  });

  it("stops everything when the analysis is cancelled", async () => {
    const quiet: Behaviour = (w, m) => {
      if (m.type === "init") w.emit({ type: "ready" });
    };
    const { client, workers } = track(setup([quiet]));
    const first = client.analyze(FEN, LIMITS);
    const second = client.analyze(FEN, LIMITS);
    await new Promise((r) => setTimeout(r, 5));
    client.dispose();
    await expect(first).rejects.toBeInstanceOf(CancelledError);
    await expect(second).rejects.toBeInstanceOf(CancelledError);
    expect(workers[0].terminated).toBe(true);
    expect(client.isDisposed).toBe(true);
    await expect(client.analyze(FEN, LIMITS)).rejects.toBeInstanceOf(CancelledError);
  });

  it("reports a cancel during start-up as a cancel, not as an engine error", async () => {
    const neverReady: Behaviour = () => undefined;
    const { client } = track(setup([neverReady]));
    const pending = client.analyze(FEN, LIMITS);
    await new Promise((r) => setTimeout(r, 5));
    client.dispose();
    await expect(pending).rejects.toBeInstanceOf(CancelledError);
  });

  it("does not retry when the engine files are missing", async () => {
    const worker = vi.fn();
    const client = new EngineClient({
      createWorker: worker as unknown as () => WorkerLike,
      locateEngine: () =>
        Promise.reject(new EngineError("The chess engine files were not found.", false)),
      retryDelayMs: 1,
    });
    clients.push(client);
    await expect(client.analyze(FEN, LIMITS)).rejects.toThrow("files were not found");
    expect(worker).not.toHaveBeenCalled();
  });
});
