import { Chess } from "chess.js";
import { materialDiff, pieceName, playUci } from "./material";
import { formatSigned, winPctFor } from "./score";
import type { Classification, Color, PositionEval, Score } from "./types";
import { CLASS_LABEL } from "./types";
import { variationMoves } from "./variation";

const PIECE_WORD: Record<string, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

/** Mate distance from the mover's point of view: >0 mover mates, <0 mover gets mated. */
function mateFor(score: Score, color: Color): number | null {
  if (score.mate === null || score.mate === 0) return null;
  return color === "w" ? score.mate : -score.mate;
}

/** Plain words for how good a position is for `color`. */
function standing(score: Score, color: Color): string {
  const mate = mateFor(score, color);
  if (mate !== null) return mate > 0 ? `a forced mate in ${mate}` : `a forced loss (mate in ${-mate})`;
  const win = winPctFor(score, color);
  if (win >= 85) return "a winning position";
  if (win >= 65) return "a clear advantage";
  if (win >= 55) return "a slight edge";
  if (win > 45) return "an equal position";
  if (win > 35) return "a slightly worse position";
  if (win > 15) return "a clearly worse position";
  return "a losing position";
}

interface Played {
  san: string;
  captured: string | null;
  check: boolean;
  mate: boolean;
  castle: boolean;
  promotion: boolean;
}

function inspect(fen: string, uci: string): Played | null {
  try {
    const chess = new Chess(fen);
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return {
      san: m.san,
      captured: m.captured ?? null,
      check: m.san.includes("+") || m.san.endsWith("#"),
      mate: m.san.endsWith("#"),
      castle: m.san.startsWith("O-O"),
      promotion: m.promotion !== undefined,
    };
  } catch {
    return null;
  }
}

/** Ollie's explanation of the engine's best move in a position. */
export function describeBest(fen: string, uci: string, evalAt: PositionEval, color: Color): string {
  const move = inspect(fen, uci);
  if (!move) return "I could not find a best move here.";
  const score = evalAt.lines[0].score;
  const parts: string[] = [`The best move is ${move.san}.`];

  const mate = mateFor(score, color);
  if (move.mate) parts.push("It checkmates right away!");
  else if (mate !== null && mate > 0) parts.push(`It leads to a forced checkmate in ${mate}.`);
  else if (move.promotion) parts.push("It promotes the pawn and adds a new queen to the fight.");
  else if (move.captured) parts.push(`It captures a ${PIECE_WORD[move.captured]}.`);
  else if (move.castle) parts.push("It brings the king to safety and activates the rook.");
  else if (move.check) parts.push("It gives check and keeps the initiative.");

  const reply = evalAt.lines[0].pv[1];
  if (reply && !move.mate) {
    const end = playUci(fen, [uci, reply]);
    if (end) {
      const swing = materialDiff(end, color) - materialDiff(fen, color);
      if (swing >= 2) parts.push(`After the best reply you stay ${pieceName(swing).replace(/^an? /, "")} up.`);
    }
  }
  parts.push(`After it you have ${standing(score, color)} (${formatSigned(score)}).`);
  return parts.join(" ");
}

export interface DetailInput {
  san: string;
  uci: string;
  color: Color;
  fenBefore: string;
  fenAfter: string;
  classification: Classification;
  comment: string;
  bestSan: string | null;
  bestUci: string | null;
  before: PositionEval;
  after: PositionEval;
  accuracy: number | null;
  openingName: string | null;
}

/** A longer explanation of one move: a few short paragraphs. */
export function detailedExplanation(i: DetailInput): string[] {
  const out: string[] = [];
  const side = i.color === "w" ? "White" : "Black";
  const beforeScore = i.before.lines[0].score;
  const afterScore = i.after.lines[0].score;

  out.push(i.comment || `${i.san} is ${CLASS_LABEL[i.classification].toLowerCase()}.`);

  if (i.classification === "book") {
    out.push(
      i.openingName
        ? `This position is known opening theory: ${i.openingName}. Book moves are not graded by the engine.`
        : "This position is known opening theory, so the move is not graded by the engine.",
    );
  }

  const winBefore = Math.round(winPctFor(beforeScore, i.color));
  const winAfter = Math.round(winPctFor(afterScore, i.color));
  out.push(
    `Before the move, ${side} had ${standing(beforeScore, i.color)} (${formatSigned(beforeScore)}). ` +
      `Afterwards ${side} has ${standing(afterScore, i.color)} (${formatSigned(afterScore)}). ` +
      `Winning chances for ${side} went from ${winBefore}% to ${winAfter}%.`,
  );

  const playedBest = i.bestUci !== null && i.bestUci === i.uci;
  if (playedBest) {
    out.push("This was the engine's first choice.");
  } else if (i.bestUci && i.bestSan) {
    out.push(`The engine preferred ${i.bestSan}. ${describeBest(i.fenBefore, i.bestUci, i.before, i.color)}`);
  }

  const line = i.after.lines[0].pv;
  if (line.length > 0) {
    const moves = variationMoves(i.fenAfter, line, 5);
    if (moves.length > 0) {
      const reply = inspect(i.fenAfter, line[0]);
      const replyNote = reply?.captured ? ` (it captures a ${PIECE_WORD[reply.captured]})` : "";
      out.push(
        `The expected reply is ${moves[0].san}${replyNote}. The engine's line: ${moves.map((m) => m.label).join(" ")}.`,
      );
    }
  }

  if (i.accuracy !== null) out.push(`Move accuracy: ${i.accuracy.toFixed(0)}%.`);
  return out;
}
