import { Chess } from "chess.js";
import { describeMove } from "./coach";
import { materialDiff } from "./material";
import { cappedCpFor, winPctFor } from "./score";
import type {
  Classification,
  GameSummary,
  MoveInfo,
  OpeningInfo,
  ParsedGame,
  PlayerSummary,
  PositionEval,
} from "./types";
import { CLASS_ORDER } from "./types";

/** Plays the engine line after the move and measures how much material the mover gave up. */
function sacrificeAmount(move: Pick<MoveInfo, "color" | "fenBefore" | "fenAfter">, afterEval: PositionEval): number {
  const pv = afterEval.lines[0]?.pv ?? [];
  let k = Math.min(4, pv.length);
  k -= k % 2; // stop right after the mover's own move
  if (k === 0) return 0;

  try {
    const chess = new Chess(move.fenAfter);
    for (let i = 0; i < k; i++) {
      const uci = pv[i];
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    }
    return materialDiff(move.fenBefore, move.color) - materialDiff(chess.fen(), move.color);
  } catch {
    return 0;
  }
}

export function uciToSan(fen: string, uci: string | null): string | null {
  if (!uci) return null;
  try {
    const chess = new Chess(fen);
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return null;
  }
}

/** Maps the loss of winning chances (in percentage points) to a classification. */
export function classifyLoss(loss: number): Classification {
  if (loss <= 2) return "excellent";
  if (loss <= 5) return "good";
  if (loss <= 10) return "inaccuracy";
  if (loss <= 20) return "mistake";
  return "blunder";
}

/** Accuracy (0-100) of a single move from the loss of winning chances. */
export function moveAccuracy(loss: number): number {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
}

export interface MoveVerdict {
  classification: Classification;
  accuracy: number;
  cpLoss: number;
  bestUci: string | null;
  bestSan: string | null;
}

type JudgedMove = Pick<MoveInfo, "san" | "uci" | "color" | "fenBefore" | "fenAfter">;

/**
 * Judges one move by comparing the evaluation before it (`before`) and after it (`after`).
 * Scores are from White's point of view.
 */
export function judgeMove(m: JudgedMove, before: PositionEval, after: PositionEval): MoveVerdict {
  const bestLine = before.lines[0];
  const bestUci = bestLine.pv[0] ?? null;

  const wBefore = winPctFor(bestLine.score, m.color);
  const wAfter = winPctFor(after.lines[0].score, m.color);
  const playedBest = bestUci !== null && m.uci === bestUci;

  const rawLoss = playedBest ? 0 : Math.max(0, wBefore - wAfter);
  // Don't punish small slips when the game is already decided.
  let loss = rawLoss;
  if ((wBefore >= 95 && wAfter >= 85) || (wBefore <= 10 && wAfter <= 10)) loss = Math.min(loss, 2);

  const forced = new Chess(m.fenBefore).moves().length === 1;

  let isBrilliant = false;
  let isGreat = false;
  if (!forced) {
    isBrilliant = loss <= 3 && wAfter >= 45 && wBefore <= 92 && sacrificeAmount(m, after) >= 2;
    const second = before.lines[1];
    if (second && (playedBest || loss <= 1.5) && wBefore <= 90) {
      isGreat = wBefore - winPctFor(second.score, m.color) >= 12;
    }
  }

  let classification: Classification;
  if (forced) classification = "forced";
  else if (isBrilliant) classification = "brilliant";
  else if (isGreat) classification = "great";
  else if (playedBest) classification = "best";
  else classification = classifyLoss(loss);

  return {
    classification,
    accuracy: moveAccuracy(rawLoss),
    cpLoss: playedBest
      ? 0
      : Math.max(0, cappedCpFor(bestLine.score, m.color) - cappedCpFor(after.lines[0].score, m.color)),
    bestUci,
    bestSan: playedBest ? m.san : uciToSan(m.fenBefore, bestUci),
  };
}

/**
 * Fills classification, accuracy, best move and the coach comment on every move
 * (mutates `game.moves`). `evals[i]` is the evaluation of the position before move i;
 * `evals[i + 1]` is the one after it. Moves inside known opening theory are marked as Book.
 */
export function classifyMoves(game: ParsedGame, evals: PositionEval[], opening?: OpeningInfo): void {
  const bookPlies = opening?.bookPlies ?? 0;

  game.moves.forEach((m, i) => {
    const before = evals[i];
    const after = evals[i + 1];
    const verdict = judgeMove(m, before, after);
    const isBook = i < bookPlies;

    m.classification = isBook ? "book" : verdict.classification;
    m.accuracy = isBook ? 100 : verdict.accuracy;
    m.cpLoss = isBook ? 0 : verdict.cpLoss;
    m.bestUci = verdict.bestUci;
    m.bestSan = verdict.bestSan;
    m.comment = describeMove({
      san: m.san,
      uci: m.uci,
      color: m.color,
      fenBefore: m.fenBefore,
      fenAfter: m.fenAfter,
      classification: m.classification,
      bestSan: verdict.bestSan,
      bestUci: verdict.bestUci,
      before,
      after,
      ply: i,
      openingName: opening?.namesByPly[i + 1] ?? null,
    });
  });
}

/* ---------- Summary ---------- */

function emptyCounts(): Record<Classification, number> {
  const counts = {} as Record<Classification, number>;
  for (const c of CLASS_ORDER) counts[c] = 0;
  return counts;
}

function summarizePlayer(moves: MoveInfo[]): PlayerSummary {
  const counts = emptyCounts();
  moves.forEach((m) => {
    if (m.classification) counts[m.classification]++;
  });
  if (moves.length === 0) return { counts, accuracy: 0, rating: 0, moves: 0 };

  const acc = moves.map((m) => m.accuracy ?? 0);
  const arithmetic = acc.reduce((s, a) => s + a, 0) / acc.length;
  const harmonic = acc.length / acc.reduce((s, a) => s + 1 / Math.max(a, 0.5), 0);
  const accuracy = (arithmetic + harmonic) / 2;

  const acpl = moves.reduce((s, m) => s + (m.cpLoss ?? 0), 0) / moves.length;
  const rating = Math.max(100, Math.min(3200, Math.round((3200 * Math.exp(-0.0125 * acpl)) / 10) * 10));

  return { counts, accuracy, rating, moves: moves.length };
}

export function summarize(moves: MoveInfo[]): GameSummary {
  return {
    w: summarizePlayer(moves.filter((m) => m.color === "w")),
    b: summarizePlayer(moves.filter((m) => m.color === "b")),
  };
}
