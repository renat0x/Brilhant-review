import { Chess } from "chess.js";
import type { Color } from "./types";

const PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };

/** Material balance from `color`'s point of view (own minus opponent), in pawns. */
export function materialDiff(fen: string, color: Color): number {
  let w = 0;
  let b = 0;
  for (const ch of fen.split(" ")[0]) {
    const v = PIECE_VALUE[ch.toLowerCase()];
    if (!v) continue;
    if (ch === ch.toUpperCase()) w += v;
    else b += v;
  }
  return color === "w" ? w - b : b - w;
}

/** Plays UCI moves from a position. Returns the final FEN, or null if a move is illegal. */
export function playUci(fen: string, moves: string[]): string | null {
  try {
    const chess = new Chess(fen);
    for (const uci of moves) {
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    }
    return chess.fen();
  } catch {
    return null;
  }
}

/** "a pawn", "a piece", "a rook" or "a queen", from a material value. */
export function pieceName(points: number): string {
  if (points >= 8) return "a queen";
  if (points >= 5) return "a rook";
  if (points >= 3) return "a piece";
  return "a pawn";
}
