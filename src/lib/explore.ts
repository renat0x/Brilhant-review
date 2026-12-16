import { Chess } from "chess.js";
import type { Square } from "chess.js";
import type { Color, ExploreMove } from "./types";

/** The rook's squares when a move is castling (from its SAN), or null for any other move. */
export function rookMoveFor(san: string, color: Color): { from: string; to: string } | null {
  const rank = color === "w" ? "1" : "8";
  if (san.startsWith("O-O-O")) return { from: `a${rank}`, to: `d${rank}` };
  if (san.startsWith("O-O")) return { from: `h${rank}`, to: `f${rank}` };
  return null;
}

/** Destination squares for the piece on `square`, if it belongs to the side to move. */
export function legalTargets(fen: string, square: string): string[] {
  try {
    const chess = new Chess(fen);
    const piece = chess.get(square as Square);
    if (!piece || piece.color !== chess.turn()) return [];
    const moves = chess.moves({ square: square as Square, verbose: true });
    return [...new Set(moves.map((m) => m.to))];
  } catch {
    return [];
  }
}

/** Plays a move from a position. A pawn that reaches the last rank becomes a queen. */
export function playMove(
  fen: string,
  from: string,
  to: string,
  promotion?: string,
): ExploreMove | null {
  try {
    const chess = new Chess(fen);
    const piece = chess.get(from as Square);
    const needsPromotion =
      piece?.type === "p" && (to[1] === "8" || to[1] === "1") && promotion === undefined;
    const move = chess.move({ from, to, promotion: needsPromotion ? "q" : promotion });
    return {
      san: move.san,
      uci: move.from + move.to + (move.promotion ?? ""),
      color: move.color,
      from: move.from,
      to: move.to,
      fenBefore: move.before,
      fenAfter: move.after,
      classification: null,
      comment: "",
      bestSan: null,
      eval: null,
    };
  } catch {
    return null;
  }
}

/** Plays a UCI move (e.g. "e2e4" or "e7e8q"). */
export function playUciMove(fen: string, uci: string): ExploreMove | null {
  return playMove(fen, uci.slice(0, 2), uci.slice(2, 4), uci[4]);
}

/** Move numbers for a list of moves played from `fen`, e.g. ["12. Nf3", "Nc6", "13. Bb5"]. */
export function numberedMoves(fen: string, sans: string[]): string[] {
  const parts = fen.split(" ");
  let number = parseInt(parts[5] ?? "1", 10) || 1;
  let white = parts[1] !== "b";
  return sans.map((san, i) => {
    let label: string;
    if (white) label = `${number}. ${san}`;
    else label = i === 0 ? `${number}... ${san}` : san;
    if (!white) number++;
    white = !white;
    return label;
  });
}
