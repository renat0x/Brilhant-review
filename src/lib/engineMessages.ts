import type { EngineLine } from "./types";

/** A search stops as soon as either limit is reached. */
export interface SearchLimits {
  depth: number;
  movetimeMs: number;
}

/** Messages sent from the page to the engine worker. */
export type ToWorker =
  | { type: "init"; engineUrl: string }
  | { type: "analyze"; id: number; fen: string; limits: SearchLimits };

/** Short messages sent from the engine worker back to the page. */
export type FromWorker =
  | { type: "ready" }
  | { type: "result"; id: number; lines: EngineLine[]; depth: number }
  | { type: "error"; id: number | null; message: string; fatal: boolean };
