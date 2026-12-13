import { materialDiff, pieceName, playUci } from "./material";
import { isCheckmateScore, mateFor } from "./score";
import type { Classification, Color, PositionEval } from "./types";

/** The fictional coach who comments on every move. */
export const COACH_NAME = "Coach Ollie";

export const COACH_INTRO =
  "Hi, I'm Ollie! Step through the game and I will tell you how each move was played.";

export interface CoachInput {
  san: string;
  uci: string;
  color: Color;
  fenBefore: string;
  fenAfter: string;
  classification: Classification;
  bestSan: string | null;
  bestUci: string | null;
  before: PositionEval; // position before the move
  after: PositionEval; // position after the move
  ply: number; // 0-based index of the move, used to vary the wording
  openingName: string | null;
}

const pick = (options: string[], ply: number): string => options[ply % options.length];

function opening(san: string, ply: number, best: string | null, c: Classification): string {
  switch (c) {
    case "brilliant":
      return pick(
        [
          `Brilliant! ${san} gives up material for a bigger idea.`,
          `Wow, ${san} is a brilliant find!`,
        ],
        ply,
      );
    case "great":
      return pick([`Great move! ${san} was the key move here.`, `${san} is a great find.`], ply);
    case "best":
      return pick([`${san} is the best move.`, `Exactly what the engine wants: ${san}.`], ply);
    case "excellent":
      return pick(
        [`${san} is an excellent move.`, `Excellent! ${san} keeps things under control.`],
        ply,
      );
    case "good":
      return best
        ? `${san} is a good move, but ${best} was a bit stronger.`
        : `${san} is a good move.`;
    case "inaccuracy":
      return best ? `${san} is an inaccuracy. ${best} was better.` : `${san} is an inaccuracy.`;
    case "mistake":
      return best ? `${san} is a mistake. Consider ${best} instead.` : `${san} is a mistake.`;
    case "miss":
      return best
        ? `${san} misses the chance to punish your opponent's mistake. ${best} was stronger.`
        : `${san} misses the chance to punish your opponent's mistake.`;
    case "blunder":
      return best ? `${san} is a blunder! ${best} was needed.` : `${san} is a blunder!`;
    case "forced":
      return `${san} is forced.`;
    case "book":
      return `${san} is a book move.`;
  }
}

/** One short extra sentence for important moves: mate, or a change in material. */
function extra(input: CoachInput): string | null {
  const { before, after, color, classification: c } = input;
  const mateBefore = mateFor(before.lines[0].score, color);
  const mateAfter = mateFor(after.lines[0].score, color);
  const playedBest = input.bestUci !== null && input.bestUci === input.uci;

  if (mateAfter !== null && mateAfter < 0) return `This allows checkmate in ${-mateAfter}.`;
  const mateDelivered = isCheckmateScore(after.lines[0].score);
  if (
    mateBefore !== null &&
    mateBefore > 0 &&
    !playedBest &&
    !mateDelivered &&
    (mateAfter === null || mateAfter < 0)
  ) {
    return `You missed a forced mate in ${mateBefore}.`;
  }
  if (mateAfter !== null && mateAfter > 0) return `Checkmate in ${mateAfter} is on the board.`;

  const reply = after.lines[0]?.pv[0];
  if (reply) {
    const end = playUci(input.fenAfter, [reply]);
    if (end) {
      const swing = materialDiff(end, color) - materialDiff(input.fenBefore, color);
      if (
        swing <= -3 &&
        (c === "inaccuracy" || c === "mistake" || c === "miss" || c === "blunder")
      ) {
        return `This loses ${pieceName(-swing)}.`;
      }
      if (swing >= 3 && (c === "brilliant" || c === "great" || c === "best" || c === "excellent")) {
        return `This wins ${pieceName(swing)}.`;
      }
    }
  }
  return null;
}

/** A short comment from the coach about one move. */
export function describeMove(input: CoachInput): string {
  const base = opening(input.san, input.ply, input.bestSan, input.classification);
  if (input.classification === "book") {
    return input.openingName ? `${base} ${input.openingName}.` : base;
  }
  const more = extra(input);
  return more ? `${base} ${more}` : base;
}
