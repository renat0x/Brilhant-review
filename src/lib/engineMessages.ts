import type { EngineLine } from "./types";

/**
 * How much work the engine does for one position. The search stops as soon as either limit is
 * reached. Neither limit depends on time, so the same position always gives the same answer.
 */
export interface SearchLimits {
  /** Deepest search, in half-moves. */
  depth: number;
  /** Largest number of positions the engine may look at. */
  nodes: number;
}

/** Messages sent from the page to the engine worker. */
export type ToWorker =
  | { type: "init"; engineUrl: string }
  | { type: "analyze"; id: number; fen: string; limits: SearchLimits };

/** Short messages sent from the engine worker back to the page. */
export type FromWorker =
  | { type: "ready" }
  /** The engine is busy and well: sent now and then during a search. */
  | { type: "progress"; id: number }
  | { type: "result"; id: number; lines: EngineLine[]; depth: number }
  | { type: "error"; id: number | null; message: string; fatal: boolean };
