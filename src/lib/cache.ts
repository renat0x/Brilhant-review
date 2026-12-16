import type { SearchLimits } from "./engineMessages";
import type { PositionEval } from "./types";

const STORAGE_KEY = "brillhant-review:evals:v2";
/** Evaluations saved by older versions used time limits: they are removed, not mixed in. */
const OLD_STORAGE_KEYS = ["brilhant-review:evals:v1"];
const MAX_ENTRIES = 2000;
const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

function isFiniteNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

/** Checks data read from localStorage before it is trusted. */
export function isPositionEval(x: unknown): x is PositionEval {
  if (typeof x !== "object" || x === null) return false;
  const lines = (x as { lines?: unknown }).lines;
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 5) return false;
  return lines.every((l: unknown) => {
    if (typeof l !== "object" || l === null) return false;
    const { score, pv } = l as { score?: unknown; pv?: unknown };
    if (typeof score !== "object" || score === null) return false;
    const { cp, mate } = score as { cp?: unknown; mate?: unknown };
    if (!isFiniteNumber(cp)) return false;
    if (mate !== null && !isFiniteNumber(mate)) return false;
    return (
      Array.isArray(pv) &&
      pv.length <= 40 &&
      pv.every((m) => typeof m === "string" && UCI_MOVE.test(m))
    );
  });
}

/**
 * Remembers engine evaluations by position, so nothing is calculated twice.
 * The position and half-move counter from FEN form the key, together with the search limits
 * (an evaluation made with other limits is not reused). The half-move counter matters for the
 * fifty-move draw rule; the full-move number does not affect a position.
 * Entries are kept in memory and saved to localStorage when `save()` is called.
 */
export class EvalCache {
  private map = new Map<string, PositionEval>();

  constructor(private readonly storageKey: string = STORAGE_KEY) {
    this.load();
  }

  get size(): number {
    return this.map.size;
  }

  key(fen: string, limits: SearchLimits): string {
    const position = fen.split(" ").slice(0, 5).join(" ");
    return `${position}|d${limits.depth}|n${limits.nodes}`;
  }

  get(fen: string, limits: SearchLimits): PositionEval | undefined {
    return this.map.get(this.key(fen, limits));
  }

  set(fen: string, limits: SearchLimits, value: PositionEval): void {
    const k = this.key(fen, limits);
    this.map.delete(k);
    this.map.set(k, value);
    while (this.map.size > MAX_ENTRIES) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  clear(): void {
    this.map.clear();
    this.save();
  }

  /** Saves to localStorage. Never throws: the cache is only an optimization. */
  save(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify([...this.map.entries()]));
    } catch {
      /* storage full or blocked: keep working with the in-memory cache */
    }
  }

  private load(): void {
    try {
      for (const old of OLD_STORAGE_KEYS) localStorage.removeItem(old);
    } catch {
      /* storage can be blocked */
    }
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return;
      const data: unknown = JSON.parse(raw);
      if (!Array.isArray(data)) return;
      for (const entry of data.slice(-MAX_ENTRIES)) {
        if (!Array.isArray(entry) || entry.length !== 2) continue;
        const [k, v] = entry as [unknown, unknown];
        if (typeof k === "string" && k.length < 200 && isPositionEval(v)) this.map.set(k, v);
      }
    } catch {
      /* corrupt or unavailable storage: start empty */
    }
  }
}
