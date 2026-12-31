/*
 * Static exchange evaluation: how much material a side can win by capturing right now, assuming
 * both sides keep recapturing on the same square only while it pays off. Used to tell a real
 * sacrifice apart from a piece that was simply traded, or that was already lost.
 */
import { Chess } from "chess.js";
import type { Square } from "chess.js";
import type { Color } from "./types";

export const PIECE_POINTS: Readonly<Record<string, number>> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PROMOTION_GAIN = 8;

/** Best material result for the side to move from capturing on `square` (0 if it does not pay). */
function exchangeOn(chess: Chess, square: Square): number {
  const captures = chess
    .moves({ verbose: true })
    .filter((m) => m.to === square && m.captured !== undefined && m.captured !== "k");
  if (captures.length === 0) return 0;
  // Always recapture with the cheapest piece first.
  captures.sort((a, b) => (PIECE_POINTS[a.piece] || 99) - (PIECE_POINTS[b.piece] || 99));
  const move = captures[0];
  const gain = PIECE_POINTS[move.captured ?? "p"] + (move.promotion ? PROMOTION_GAIN : 0);
  chess.move({ from: move.from, to: move.to, promotion: move.promotion ? "q" : undefined });
  const result = Math.max(0, gain - exchangeOn(chess, square));
  chess.undo();
  return result;
}

/** The same position with `color` to move (used to see what that side threatens). */
export function withTurn(fen: string, color: Color): string {
  const parts = fen.split(" ");
  if (parts[1] === color) return fen;
  parts[1] = color;
  parts[3] = "-";
  return parts.join(" ");
}

export interface Threat {
  square: Square;
  gain: number; // material that can be won there, in pawns
}

/** The most valuable material `attacker` can win by a capture, or null if nothing hangs. */
export function bestCapture(fen: string, attacker: Color): Threat | null {
  let chess: Chess;
  try {
    chess = new Chess(withTurn(fen, attacker));
  } catch {
    return null;
  }
  const targets = new Set<Square>();
  for (const m of chess.moves({ verbose: true })) {
    if (m.captured !== undefined && m.captured !== "k") targets.add(m.to);
  }
  let best: Threat | null = null;
  for (const square of targets) {
    const gain = exchangeOn(chess, square);
    if (gain > 0 && (best === null || gain > best.gain)) best = { square, gain };
  }
  return best;
}
