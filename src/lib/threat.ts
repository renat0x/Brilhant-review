/*
 * "Show threat": what the player who just moved would do if the opponent ignored the move.
 * The turn is handed back to that player and the engine looks at the position.
 */
import { Chess } from "chess.js";
import type { Square } from "chess.js";
import { bestCapture, withTurn } from "./exchange";
import { formatSigned, scoreToCp } from "./score";
import { forkAt, mateThreat, PIECE_NAME } from "./tactics";
import type { Color, PositionEval, Score } from "./types";

export interface ThreatPosition {
  fen: string; // the same board with the turn handed back
  side: Color; // who is threatening
}

export interface Threat {
  from: string;
  to: string;
  text: string;
  squares: string[];
}

const SIDE: Record<Color, string> = { w: "White", b: "Black" };
/** A free move is always worth something; below this gain (centipawns) it is not a threat. */
const REAL_THREAT_CP = 150;

/** Null when there is nothing to ask: the move gave check, or the game is over. */
export function threatPosition(fen: string): ThreatPosition | null {
  try {
    const chess = new Chess(fen);
    if (chess.inCheck() || chess.isGameOver()) return null;
    const side: Color = chess.turn() === "w" ? "b" : "w";
    return { fen: withTurn(fen, side), side };
  } catch {
    return null;
  }
}

/**
 * Puts the threat into words. `free` is the engine's look at the handed-back position and
 * `current` the score of the position as it really is.
 */
export function describeThreat(
  position: ThreatPosition,
  free: PositionEval,
  current: Score,
): Threat | null {
  const best = free.lines[0];
  const uci = best?.pv[0];
  if (!uci) return null;
  const chess = new Chess(position.fen);
  let move;
  try {
    move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  } catch {
    return null;
  }

  const { side } = position;
  const sign = side === "w" ? 1 : -1;
  const name = SIDE[side];
  const to = move.to as Square;
  const result = (text: string, extra: string[] = []): Threat => ({
    from: move.from,
    to,
    text,
    squares: [to, ...extra],
  });

  if (move.san.endsWith("#")) return result(`If it is ignored, ${name} mates with ${move.san}.`);
  if (best.score.mate !== null && best.score.mate * sign > 0) {
    return result(`If it is ignored, ${name} starts a forced mate with ${move.san}.`);
  }

  const capture = bestCapture(position.fen, side);
  if (move.captured && capture?.square === to && capture.gain >= 2) {
    return result(`The threat is ${move.san}, winning the ${PIECE_NAME[move.captured]} on ${to}.`);
  }
  const gain = (scoreToCp(best.score) - scoreToCp(current)) * sign;
  if (gain < REAL_THREAT_CP) {
    return result(`No big threat here. With a free move, ${name} would like to play ${move.san}.`);
  }
  const fork = forkAt(chess.fen(), to);
  if (fork) {
    const names = fork.map((t) => PIECE_NAME[t.type]).join(" and the ");
    return result(
      `The threat is ${move.san}, hitting the ${names} at once.`,
      fork.map((t) => t.square),
    );
  }
  if (mateThreat(chess.fen(), side)) {
    return result(`The threat is ${move.san}, and then checkmate is in the air.`);
  }
  return result(
    `The threat is ${move.san}. Ignoring this move would cost a lot (${formatSigned(best.score)}).`,
  );
}
