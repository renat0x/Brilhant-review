/*
 * Simple tactical facts read straight from the board: forks, pins, skewers, hanging pieces and
 * mate threats. Ollie only talks about what these functions confirm.
 */
import { Chess } from "chess.js";
import type { PieceSymbol, Square } from "chess.js";
import { bestCapture, PIECE_POINTS, withTurn } from "./exchange";
import type { Color } from "./types";

export const PIECE_NAME: Readonly<Record<string, string>> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

export interface Target {
  square: Square;
  type: PieceSymbol;
}

const FILES = "abcdefgh";
const other = (c: Color): Color => (c === "w" ? "b" : "w");
const worth = (type: string) => (type === "k" ? 100 : (PIECE_POINTS[type] ?? 0));

function load(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

/**
 * The enemy pieces that the piece on `square` threatens in earnest: the king, a piece worth
 * more than the attacker, or an undefended piece. Pawns do not count.
 */
export function seriousTargets(fen: string, square: Square): Target[] {
  const chess = load(fen);
  const attacker = chess?.get(square);
  if (!chess || !attacker) return [];
  const enemy = other(attacker.color);
  const out: Target[] = [];
  for (const row of chess.board()) {
    for (const piece of row) {
      if (!piece || piece.color !== enemy || piece.type === "p") continue;
      if (!chess.attackers(piece.square, attacker.color).includes(square)) continue;
      const defended = chess.attackers(piece.square, enemy).length > 0;
      if (piece.type === "k" || worth(piece.type) > worth(attacker.type) || !defended) {
        out.push({ square: piece.square, type: piece.type });
      }
    }
  }
  return out;
}

/** True when the side `by` can win material by capturing on `square`. */
function canBeWon(fen: string, square: Square, by: Color): boolean {
  const threat = bestCapture(fen, by);
  return threat !== null && threat.square === square;
}

/** Two or more serious targets at once, by a piece that cannot simply be taken. */
export function forkAt(fen: string, square: Square): Target[] | null {
  const chess = load(fen);
  const piece = chess?.get(square);
  if (!chess || !piece) return null;
  const targets = seriousTargets(fen, square);
  if (targets.length < 2 || canBeWon(fen, square, other(piece.color))) return null;
  return targets.slice(0, 2);
}

export interface LineTactic {
  kind: "pin" | "skewer";
  front: Target;
  behind: Target;
}

const DIRECTIONS: Record<string, [number, number][]> = {
  b: [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ],
  r: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ],
};
DIRECTIONS.q = [...DIRECTIONS.b, ...DIRECTIONS.r];

/**
 * A pin or a skewer made by the bishop, rook or queen on `square`: two enemy pieces in a row.
 * Only worth mentioning when the piece behind is the king or a queen (pin), or the piece in
 * front is the king or a queen (skewer). A queen facing a defended queen is neither: that is
 * just an offer to trade.
 */
export function lineTacticAt(fen: string, square: Square): LineTactic | null {
  const chess = load(fen);
  const attacker = chess?.get(square);
  if (!chess || !attacker || !DIRECTIONS[attacker.type]) return null;
  if (canBeWon(fen, square, other(attacker.color))) return null;

  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  for (const [df, dr] of DIRECTIONS[attacker.type]) {
    const found: Target[] = [];
    for (let step = 1; step < 8 && found.length < 2; step++) {
      const f = file + df * step;
      const r = rank + dr * step;
      if (f < 0 || f > 7 || r < 0 || r > 7) break;
      const at = (FILES[f] + (r + 1)) as Square;
      const piece = chess.get(at);
      if (!piece) continue;
      if (piece.color === attacker.color) break;
      found.push({ square: at, type: piece.type });
    }
    if (found.length < 2) continue;
    const [front, behind] = found;
    if (front.type === "p") continue;
    const big = (t: Target) => t.type === "k" || t.type === "q";
    // Reaching this target has to win something.
    const pays = (t: Target) =>
      t.type === "k" ||
      worth(t.type) > worth(attacker.type) ||
      chess.attackers(t.square, other(attacker.color)).length === 0;
    if (big(behind) && worth(behind.type) > worth(front.type) && pays(behind)) {
      return { kind: "pin", front, behind };
    }
    if (
      big(front) &&
      pays(front) &&
      worth(front.type) > worth(behind.type) &&
      behind.type !== "p"
    ) {
      return { kind: "skewer", front, behind };
    }
  }
  return null;
}

export interface MoveArrow {
  from: Square;
  to: Square;
}

/** A checkmate that `color` would have if it could move again. Null when there is none. */
export function mateThreat(fen: string, color: Color): MoveArrow | null {
  const chess = load(fen);
  // When the side to move is in check there is no "move again" to speak of.
  if (!chess || (chess.turn() !== color && chess.inCheck())) return null;
  const ahead = load(withTurn(fen, color));
  if (!ahead) return null;
  const mate = ahead.moves({ verbose: true }).find((m) => m.san.endsWith("#"));
  return mate ? { from: mate.from, to: mate.to } : null;
}

export interface Hanging {
  square: Square;
  type: PieceSymbol;
  attacker: Square;
  gain: number;
}

/** The piece of `color` that the opponent can win right now (at least two pawns' worth). */
export function hangingPiece(fen: string, color: Color): Hanging | null {
  const threat = bestCapture(fen, other(color));
  if (!threat || threat.gain < 2) return null;
  const chess = load(withTurn(fen, other(color)));
  const piece = chess?.get(threat.square);
  if (!chess || !piece) return null;
  const attackers = chess.attackers(threat.square, other(color));
  attackers.sort((a, b) => worth(chess.get(a)?.type ?? "k") - worth(chess.get(b)?.type ?? "k"));
  if (attackers.length === 0) return null;
  return { square: threat.square, type: piece.type, attacker: attackers[0], gain: threat.gain };
}
