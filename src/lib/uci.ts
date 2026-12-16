import type { SearchLimits } from "./engineMessages";
import { MATE_CP } from "./score";
import type { EngineLine } from "./types";

const UCI_MOVE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export interface ParsedInfo {
  index: number; // MultiPV index, 1 = best line
  depth: number;
  line: EngineLine;
}

/**
 * Reads a UCI "info ... score ... pv ..." line.
 * Scores are converted to White's point of view.
 */
export function parseInfoLine(line: string, whiteToMove: boolean): ParsedInfo | null {
  if (!line.startsWith("info ")) return null;
  if (!line.includes(" score ") || !line.includes(" pv ")) return null;
  if (/\b(lowerbound|upperbound)\b/.test(line)) return null;

  const multipv = /\bmultipv (\d+)/.exec(line);
  const depth = /\bdepth (\d+)/.exec(line);
  const cp = /\bscore cp (-?\d+)/.exec(line);
  const mate = /\bscore mate (-?\d+)/.exec(line);
  const pv = / pv (.+)$/.exec(line);
  if (!pv || (!cp && !mate)) return null;

  const moves = pv[1]
    .trim()
    .split(/\s+/)
    .filter((m) => UCI_MOVE.test(m))
    .slice(0, 40);
  if (moves.length === 0) return null;

  const sign = whiteToMove ? 1 : -1;
  const score = mate
    ? { cp: 0, mate: sign * parseInt(mate[1], 10) }
    : { cp: sign * parseInt(cp![1], 10), mate: null };

  return {
    index: multipv ? parseInt(multipv[1], 10) : 1,
    depth: depth ? parseInt(depth[1], 10) : 0,
    line: { score, pv: moves },
  };
}

/** Returns the move of a "bestmove e2e4 ponder e7e5" line, or null if there is none. */
export function parseBestMove(line: string): string | null {
  if (!line.startsWith("bestmove")) return null;
  const move = line.split(/\s+/)[1];
  return move && UCI_MOVE.test(move) ? move : null;
}

/** The search command. Only depth and nodes are used, never time, so results can be repeated. */
export function buildGoCommand(limits: SearchLimits): string {
  const depth = Math.min(40, Math.max(1, Math.round(limits.depth)));
  const nodes = Math.min(50_000_000, Math.max(1000, Math.round(limits.nodes)));
  return `go depth ${depth} nodes ${nodes}`;
}

/**
 * Score of a position where there is nothing to search (checkmate or stalemate).
 * The engine answers "info depth 0 score mate 0" or "info depth 0 score cp 0" and "bestmove (none)".
 * Returned from White's point of view, like the other scores.
 */
export function parseTerminalInfo(line: string, whiteToMove: boolean): EngineLine | null {
  const match = /^info depth 0 score (cp|mate) (-?\d+)/.exec(line);
  if (!match) return null;
  const sign = whiteToMove ? 1 : -1;
  // "mate 0": the side to move is checkmated.
  const cp = match[1] === "mate" ? -sign * MATE_CP : sign * parseInt(match[2], 10);
  return { score: { cp, mate: null }, pv: [] };
}

/**
 * True if the text looks like a FEN and holds nothing else. The engine is driven by text
 * commands, so a value with a line break could smuggle in a second command.
 */
export function isSafeFen(fen: string): boolean {
  return (
    fen.length <= 100 &&
    /^[prnbqkPRNBQK1-8/]+ [wb] (?:-|[KQkqA-Ha-h]{1,4}) (?:-|[a-h][36]) \d{1,3} \d{1,4}$/.test(fen)
  );
}
