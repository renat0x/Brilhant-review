import { Chess } from "chess.js";
import type { Move, Square } from "chess.js";
import { rookMoveFor } from "./explore";
import { describeBest, PIECE_WORD, standing } from "./explain";
import { materialDiff, pieceName } from "./material";
import { formatSigned } from "./score";
import type { Classification, Color, PositionEval, Score } from "./types";

/*
 * Ollie's demonstration ("Explain"): the engine's idea played out on the board, move by move.
 * This file only builds the script (positions, arrows and captions). The page plays it.
 */

export type ArrowTone = "best" | "alt";

export interface DemoArrow {
  from: string;
  to: string;
  tone: ArrowTone;
}

export interface DemoStep {
  /** The position on the board while this step is shown. */
  fen: string;
  /** The move played in this step (null for the cards at the start and the end of a chapter). */
  from: string | null;
  to: string | null;
  /** The rook, when the move is castling. */
  also: { from: string; to: string } | null;
  /** The piece that was taken: it stays on the board and fades out as the capturing piece arrives. */
  captured: { square: string; type: string; color: Color } | null;
  san: string | null;
  caption: string;
  arrows: DemoArrow[];
  /** What the advantage bar shows during this step. */
  score: Score;
  /** The class icon on the arrival square (the move that is being judged). */
  badge: Classification | null;
  kind: "intro" | "move" | "summary";
}

export interface DemoChapter {
  title: string;
  steps: DemoStep[];
}

export interface Demo {
  chapters: DemoChapter[];
}

export interface DemoInput {
  /** The position before the move (or the position to explain). */
  fenBefore: string;
  before: PositionEval;
  /** The move that was played. Absent when only a position is explained. */
  played?: {
    uci: string;
    san: string;
    color: Color;
    classification: Classification | null;
    comment: string;
    after: PositionEval;
  };
}

/** How many half-moves of an engine line are shown in a chapter. */
export const LINE_PLIES = 6;

/** How long each kind of step stays on screen, in milliseconds (the page scales it). */
export const STEP_MS = { intro: 4200, move: 2800, summary: 4800 } as const;
/** How long a piece takes to slide. It is kept below the shortest step. */
export const SLIDE_MS = 1000;

const BAD_FOR_COMPARISON: Classification[] = ["good", "inaccuracy", "mistake", "miss", "blunder"];
const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const SIDE: Record<Color, string> = { w: "White", b: "Black" };

const pick = (options: string[], i: number): string => options[i % options.length];

function sanOf(fen: string, uci: string): string | null {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      .san;
  } catch {
    return null;
  }
}

/** Plays up to `max` moves of an engine line. Stops at the first move that is not legal. */
function playLine(
  fen: string,
  pv: string[],
  max: number,
): { move: Move; fenBefore: string; fenAfter: string }[] {
  const out: { move: Move; fenBefore: string; fenAfter: string }[] = [];
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return out;
  }
  for (const uci of pv.slice(0, max)) {
    const fenBefore = chess.fen();
    try {
      const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      out.push({ move, fenBefore, fenAfter: chess.fen() });
    } catch {
      break;
    }
  }
  return out;
}

/**
 * The most valuable enemy piece that the piece on `square` attacks and that is worth winning
 * (it is worth more than the attacker, or nobody defends it), as a word. Kings are not listed
 * (that is a check, which is mentioned separately).
 */
export function attackedPiece(fen: string, square: string, color: Color): string | null {
  try {
    const chess = new Chess(fen);
    const attacker = chess.get(square as Square);
    if (!attacker) return null;
    const enemy: Color = color === "w" ? "b" : "w";
    let best: { type: string; value: number } | null = null;
    for (const row of chess.board()) {
      for (const target of row) {
        if (!target || target.color !== enemy || target.type === "k" || target.type === "p")
          continue;
        const value = VALUE[target.type] ?? 0;
        if (!chess.attackers(target.square, color).includes(square as Square)) continue;
        const defended = chess.attackers(target.square, enemy).length > 0;
        const worthIt = !defended || value > (VALUE[attacker.type] ?? 0);
        if (worthIt && (best === null || value > best.value)) best = { type: target.type, value };
      }
    }
    return best ? PIECE_WORD[best.type] : null;
  } catch {
    return null;
  }
}

/** One sentence about a move of the line: what it does. */
function describeStep(move: Move, fenAfter: string, index: number, previous: Move | null): string {
  const side = SIDE[move.color];
  const lead = pick(["Next,", "Then", "After that,", "In reply,", "Now"], index);
  const verb = pick(["plays", "moves", "answers with", "continues with"], index);
  const text = `${side} ${verb} ${move.san}`;
  const check = move.san.includes("+");
  const mate = move.san.endsWith("#");
  const recapture = move.captured && previous?.captured && previous.to === move.to;

  let what = "";
  if (mate) what = ", and that is checkmate!";
  else if (move.promotion) what = `, promoting the pawn${check ? " with check" : ""}.`;
  else if (move.san.startsWith("O-O")) what = ", castling to safety.";
  else if (recapture)
    what = `, taking back the ${PIECE_WORD[move.captured!]}${check ? " with check" : ""}.`;
  else if (move.captured) {
    what = `, capturing a ${PIECE_WORD[move.captured]}${check ? " with check" : ""}.`;
  } else if (check) what = ", giving check.";
  else {
    const target = attackedPiece(fenAfter, move.to, move.color);
    what = target ? `, attacking the ${target}.` : ".";
  }
  return `${lead} ${text}${what}`.replace(/^(\w)/, (c) => c.toUpperCase());
}

function materialSentence(startFen: string, endFen: string, color: Color): string {
  const swing = materialDiff(endFen, color) - materialDiff(startFen, color);
  if (swing >= 1) return `${SIDE[color]} comes out ${pieceName(swing)} ahead.`;
  if (swing <= -1) return `${SIDE[color]} ends up ${pieceName(-swing)} down.`;
  return "The material stays balanced.";
}

interface ChapterSpec {
  title: string;
  startFen: string;
  introCaption: string;
  introArrows: DemoArrow[];
  introScore: Score;
  pv: string[];
  lineScore: Score;
  /** The player the summary talks about. */
  color: Color;
  firstCaption?: string;
  firstBadge?: Classification | null;
}

function buildChapter(spec: ChapterSpec): DemoChapter {
  const steps: DemoStep[] = [];
  const blank = {
    from: null,
    to: null,
    also: null,
    captured: null,
    san: null,
    badge: null,
  } as const;

  steps.push({
    ...blank,
    fen: spec.startFen,
    caption: spec.introCaption,
    arrows: spec.introArrows,
    score: spec.introScore,
    kind: "intro",
  });

  const line = playLine(spec.startFen, spec.pv, LINE_PLIES);
  let previous: Move | null = null;
  line.forEach(({ move, fenAfter }, i) => {
    const enPassant = move.flags.includes("e");
    const takenSquare = enPassant ? move.to[0] + move.from[1] : move.to;
    steps.push({
      fen: fenAfter,
      from: move.from,
      to: move.to,
      also: move.san.startsWith("O-O") ? rookMoveFor(move.san, move.color) : null,
      captured: move.captured
        ? { square: takenSquare, type: move.captured, color: move.color === "w" ? "b" : "w" }
        : null,
      san: move.san,
      caption:
        i === 0 && spec.firstCaption
          ? spec.firstCaption
          : describeStep(move, fenAfter, i, previous),
      arrows: [],
      score: spec.lineScore,
      badge: i === 0 ? (spec.firstBadge ?? null) : null,
      kind: "move",
    });
    previous = move;
  });

  const endFen = line.length > 0 ? line[line.length - 1].fenAfter : spec.startFen;
  const ended = line.length > 0 && line[line.length - 1].move.san.endsWith("#");
  steps.push({
    ...blank,
    fen: endFen,
    caption: ended
      ? "Checkmate. The game is over."
      : `At the end of this line ${SIDE[spec.color]} has ${standing(spec.lineScore, spec.color)} (${formatSigned(spec.lineScore)}). ${materialSentence(spec.startFen, endFen, spec.color)}`,
    arrows: [],
    score: spec.lineScore,
    kind: "summary",
  });
  return { title: spec.title, steps };
}

function candidates(
  fen: string,
  eval_: PositionEval,
): { uci: string; san: string; score: Score }[] {
  const out: { uci: string; san: string; score: Score }[] = [];
  for (const line of eval_.lines.slice(0, 2)) {
    const uci = line.pv[0];
    const san = uci ? sanOf(fen, uci) : null;
    if (uci && san && !out.some((c) => c.uci === uci)) out.push({ uci, san, score: line.score });
  }
  return out;
}

function candidateSentence(list: { san: string; score: Score }[]): string {
  if (list.length === 0) return "";
  const first = `The engine's top choice is ${list[0].san} (${formatSigned(list[0].score)})`;
  return list.length > 1
    ? `${first}, and the next best is ${list[1].san} (${formatSigned(list[1].score)}).`
    : `${first}.`;
}

/** The script of the demonstration. `chapters` is empty when there is nothing to show. */
export function buildDemo(input: DemoInput): Demo {
  const { fenBefore, before, played } = input;
  const top = before.lines[0];
  if (!top) return { chapters: [] };

  const list = candidates(fenBefore, before);
  const arrows: DemoArrow[] = list.map((c, i) => ({
    from: c.uci.slice(0, 2),
    to: c.uci.slice(2, 4),
    tone: i === 0 ? "best" : "alt",
  }));
  const sideToMove: Color = fenBefore.split(" ")[1] === "b" ? "b" : "w";

  if (!played) {
    if (top.pv.length === 0) return { chapters: [] };
    return {
      chapters: [
        buildChapter({
          title: "The engine's idea",
          startFen: fenBefore,
          introCaption: `Here is what the engine sees in this position. ${candidateSentence(list)} Let me play its main line.`,
          introArrows: arrows,
          introScore: top.score,
          pv: top.pv,
          lineScore: top.score,
          color: sideToMove,
          firstCaption: describeBest(fenBefore, top.pv[0], before, sideToMove),
        }),
      ],
    };
  }

  const best = top.pv[0] ?? null;
  const playedBest = best !== null && best === played.uci;
  const afterTop = played.after.lines[0];
  const chapters: DemoChapter[] = [];

  let note = "";
  if (playedBest) note = ` ${played.san} is the engine's first choice.`;
  else if (list[1]?.uci === played.uci) note = ` ${played.san} was its second choice.`;

  // The line of the move: when it is the engine's own move the engine's line is used,
  // otherwise the move is followed by the replies the engine expects.
  const line = playedBest ? top.pv : [played.uci, ...(afterTop?.pv ?? [])];
  chapters.push(
    buildChapter({
      title: playedBest ? `Why ${played.san} works` : `The move played: ${played.san}`,
      startFen: fenBefore,
      introCaption: `Let's look at ${played.san}. ${candidateSentence(list)}${note}`,
      introArrows: arrows,
      introScore: top.score,
      pv: line,
      lineScore: playedBest ? top.score : (afterTop?.score ?? top.score),
      color: played.color,
      firstCaption: played.comment || undefined,
      firstBadge: played.classification,
    }),
  );

  const wantsComparison =
    !playedBest &&
    best !== null &&
    played.classification !== null &&
    BAD_FOR_COMPARISON.includes(played.classification);
  if (wantsComparison && best) {
    const bestSan = sanOf(fenBefore, best);
    chapters.push(
      buildChapter({
        title: `What the engine prefers: ${bestSan ?? "its choice"}`,
        startFen: fenBefore,
        introCaption: `Let's go back. Instead of ${played.san}, the engine prefers ${bestSan ?? "another move"}. Here is what it has in mind.`,
        introArrows: arrows.slice(0, 1),
        introScore: top.score,
        pv: top.pv,
        lineScore: top.score,
        color: played.color,
        firstCaption: describeBest(fenBefore, best, before, played.color),
      }),
    );
  }
  return { chapters };
}

/** Total number of steps, for the progress text. */
export function countSteps(demo: Demo): number {
  return demo.chapters.reduce((n, c) => n + c.steps.length, 0);
}
