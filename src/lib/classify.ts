import { Chess } from "chess.js";
import type { Square } from "chess.js";
import { gradeAreas } from "./areas";
import { describeMove } from "./coach";
import { bestCapture, PIECE_POINTS } from "./exchange";
import { materialDiff } from "./material";
import { estimateRating, gameAccuracy, moveAccuracy } from "./rating";
import { cappedCpFor, isCheckmateScore, mateFor, mateLossFloor, winPctFor } from "./score";
import type {
  Classification,
  Color,
  GameSummary,
  MoveInfo,
  OpeningInfo,
  ParsedGame,
  PlayerSummary,
  PositionEval,
} from "./types";
import { CLASS_ORDER } from "./types";

/**
 * Calibration constants. The cut-offs for Inaccuracy, Mistake and Blunder are the ones Chess.com
 * publishes (expected points lost: 0.05, 0.10 and 0.20). The rest are our own approximations of
 * rules that Chess.com describes only in words, tuned on the reference game in the tests.
 */
export const RULES = Object.freeze({
  /** Brilliant: the move may lose at most this much winning chances (percentage points). */
  brilliantMaxLoss: 2,
  /** Brilliant: material given up, in pawns (an exchange sacrifice is 2, a piece is 3). */
  brilliantMinSacrifice: 2,
  /** Brilliant: for strong players only real piece sacrifices count. */
  brilliantMinSacrificeStrong: 3,
  brilliantStrongElo: 1800,
  /** Brilliant: after the move the mover must still have at least this much (%). */
  brilliantMinAfter: 45,
  /** Brilliant: not brilliant if the best other move also wins this clearly (%). */
  brilliantMaxAlternative: 90,
  /** Great: the second best move must be at least this much worse (percentage points). */
  greatGap: 11,
  /** Great: not in a position that is completely won anyway (%). */
  greatMaxWin: 95,
  /** Great: an obvious recapture only counts when the opponent just threw this much away. */
  greatRecaptureLoss: 20,
  /** Blunder: a move after which the mover is still this well off is only a Mistake (%). */
  blunderMaxAfter: 65,
  /** Miss: a big loss that costs no material, when the mover had at least this much (%). */
  missedWinBefore: 90,
  missedWinLoss: 20,
  /** Miss: the opponent's last move lost at least this much (percentage points). */
  missOpponentLoss: 5,
  /** Miss: the best move would have given the mover at least this much (%). */
  missBestWin: 65,
  /** Miss: the played move must lose at least this much (percentage points). */
  missMinLoss: 5,
});

/** How far ahead the engine line is followed to see a sacrifice, and to see lost material. */
const SACRIFICE_PLIES = 6;
const LOSS_PLIES = 4;

/**
 * Plays the engine line after the move and measures how much material the mover gave up
 * (in pawns). Stops right after one of the mover's own moves, so exchanges are completed.
 */
export function sacrificeAmount(
  move: Pick<MoveInfo, "color" | "fenBefore" | "fenAfter">,
  afterEval: PositionEval,
  plies: number = SACRIFICE_PLIES,
): number {
  const pv = afterEval.lines[0]?.pv ?? [];
  let k = Math.min(plies, pv.length);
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

export interface MoveVerdict {
  classification: Classification;
  accuracy: number;
  cpLoss: number;
  winLoss: number; // winning chances lost (percentage points), after the mate rule
  bestUci: string | null;
  bestSan: string | null;
}

type JudgedMove = Pick<MoveInfo, "san" | "uci" | "color" | "fenBefore" | "fenAfter">;

export interface JudgeOptions {
  /** Rating of the player who made the move (from the PGN). Unknown: the default curve is used. */
  elo?: number;
  /** Winning chances (percentage points) the opponent lost with the move before this one. */
  opponentLoss?: number;
  /** Where the opponent's last move captured something (to recognise a plain recapture). */
  capturedOn?: string;
}

/** Rating from the PGN headers ("WhiteElo" / "BlackElo"), or undefined if missing or odd. */
export function playerElo(headers: Record<string, string>, color: Color): number | undefined {
  const raw = headers[color === "w" ? "WhiteElo" : "BlackElo"];
  if (raw === undefined || !/^\d{1,4}$/.test(raw.trim())) return undefined;
  const elo = parseInt(raw, 10);
  return elo > 0 ? elo : undefined;
}

/**
 * Material the move really puts on offer: what the opponent can win right after it, minus what
 * the move itself captured. When the mover was in check, material that was already lost before
 * the move does not count: it was not given away by choice.
 */
export function offeredMaterial(
  m: Pick<MoveInfo, "color" | "uci" | "fenBefore" | "fenAfter">,
): number {
  const opponent = m.color === "w" ? "b" : "w";
  const before = new Chess(m.fenBefore);
  const inCheck = before.inCheck();
  const target = before.get(m.uci.slice(2, 4) as Square);
  const captured = target ? PIECE_POINTS[target.type] : 0;
  const after = bestCapture(m.fenAfter, opponent)?.gain ?? 0;
  const already = inCheck ? (bestCapture(m.fenBefore, opponent)?.gain ?? 0) : 0;
  return after - captured - already;
}

/**
 * Brilliant: a good piece sacrifice (Chess.com's own definition). The move is the best or nearly
 * the best one, it really gives up material, the mover is not in a bad position afterwards, and
 * the mover was not already winning anyway (no other good way to win).
 */
function isBrilliant(
  m: JudgedMove,
  before: PositionEval,
  after: PositionEval,
  stats: { loss: number; wAfter: number; elo?: number },
): boolean {
  if (stats.loss > RULES.brilliantMaxLoss) return false;
  if (stats.wAfter < RULES.brilliantMinAfter) return false;

  const strong = stats.elo !== undefined && stats.elo >= RULES.brilliantStrongElo;
  const needed = strong ? RULES.brilliantMinSacrificeStrong : RULES.brilliantMinSacrifice;
  if (sacrificeAmount(m, after) < needed) return false;
  if (offeredMaterial(m) < needed) return false;

  // "You should not be completely winning even if you hadn't found the move": look at the best
  // engine line that does not start with the played move.
  const alternative = before.lines.find((l) => l.pv[0] !== m.uci);
  if (alternative) {
    const mate = mateFor(alternative.score, m.color);
    if (mate !== null && mate > 0) return false;
    if (winPctFor(alternative.score, m.color, stats.elo) >= RULES.brilliantMaxAlternative) {
      return false;
    }
  }
  return true;
}

/**
 * Judges one move by comparing the evaluation before it (`before`) and after it (`after`).
 * Scores are from White's point of view.
 */
export function judgeMove(
  m: JudgedMove,
  before: PositionEval,
  after: PositionEval,
  options: JudgeOptions = {},
): MoveVerdict {
  const { elo } = options;
  const bestLine = before.lines[0];
  const bestUci = bestLine.pv[0] ?? null;

  const wBefore = winPctFor(bestLine.score, m.color, elo);
  const wAfter = winPctFor(after.lines[0].score, m.color, elo);
  const playedBest = bestUci !== null && m.uci === bestUci;

  let rawLoss = playedBest ? 0 : Math.max(0, wBefore - wAfter);
  // Don't punish small slips when the game is already decided.
  let loss = rawLoss;
  if ((wBefore >= 95 && wAfter >= 85) || (wBefore <= 10 && wAfter <= 10)) loss = Math.min(loss, 2);

  // Giving up a forced mate (or walking into one) is never harmless, even when far ahead.
  if (!playedBest) {
    const floor = mateLossFloor(bestLine.score, after.lines[0].score, m.color, wAfter, wBefore);
    loss = Math.max(loss, floor);
    rawLoss = Math.max(rawLoss, floor);
  }

  const forced = new Chess(m.fenBefore).moves().length === 1;

  let isBrilliantMove = false;
  let isGreat = false;
  if (!forced) {
    isBrilliantMove = isBrilliant(m, before, after, { loss, wAfter, elo });
    const second = before.lines[1];
    const recapture =
      options.capturedOn !== undefined &&
      m.uci.slice(2, 4) === options.capturedOn &&
      (options.opponentLoss ?? 0) < RULES.greatRecaptureLoss;
    if (second && !recapture && (playedBest || loss <= 1.5) && wBefore <= RULES.greatMaxWin) {
      isGreat = wBefore - winPctFor(second.score, m.color, elo) >= RULES.greatGap;
    }
  }

  let classification: Classification;
  if (forced) classification = "forced";
  else if (isBrilliantMove) classification = "brilliant";
  else if (isGreat) classification = "great";
  else if (playedBest) classification = "best";
  else classification = classifyLoss(loss);

  if (classification === "blunder") {
    // Chess.com: a blunder must lose material or allow a forced mate, not only drop the evaluation.
    const mateAfter = mateFor(after.lines[0].score, m.color);
    const allowsMate = mateAfter !== null && mateAfter < 0;
    const losesMaterial = sacrificeAmount(m, after, LOSS_PLIES) >= 1;
    if (!losesMaterial && !allowsMate) {
      classification =
        wBefore >= RULES.missedWinBefore && loss >= RULES.missedWinLoss ? "miss" : "mistake";
    } else if (!allowsMate && wAfter >= RULES.blunderMaxAfter) {
      classification = "mistake";
    }
  }

  // Miss (1): the opponent just made a mistake and this move did not make use of it.
  const missable =
    classification === "inaccuracy" || classification === "mistake" || classification === "good";
  if (
    !forced &&
    !playedBest &&
    missable &&
    (options.opponentLoss ?? 0) >= RULES.missOpponentLoss &&
    wBefore >= RULES.missBestWin &&
    loss >= RULES.missMinLoss
  ) {
    classification = "miss";
  }

  // Miss (2): a mate in one was on the board and the move did not play it.
  if (
    !forced &&
    !playedBest &&
    mateFor(bestLine.score, m.color) === 1 &&
    !isCheckmateScore(after.lines[0].score) &&
    classification !== "blunder" &&
    classification !== "brilliant" &&
    classification !== "great"
  ) {
    classification = "miss";
  }

  const cpLoss = playedBest
    ? 0
    : Math.max(
        0,
        cappedCpFor(bestLine.score, m.color) - cappedCpFor(after.lines[0].score, m.color),
      );

  return {
    classification,
    accuracy: moveAccuracy(rawLoss, cpLoss),
    winLoss: loss,
    cpLoss,
    bestUci,
    bestSan: playedBest ? m.san : uciToSan(m.fenBefore, bestUci),
  };
}

/** Material is hanging on either side, a mate is in sight, or only one move is good. */
function isTactical(m: MoveInfo, before: PositionEval): boolean {
  const [best, second] = before.lines;
  if (best.score.mate !== null) return true;
  if (second) {
    const gap = winPctFor(best.score, m.color) - winPctFor(second.score, m.color);
    if (gap >= RULES.greatGap) return true;
  }
  const opponent = m.color === "w" ? "b" : "w";
  const hanging = (color: Color) => bestCapture(m.fenBefore, color)?.gain ?? 0;
  return hanging(m.color) >= 2 || hanging(opponent) >= 2;
}

/** The square where this move captured something, or undefined. */
function capturedSquare(move: MoveInfo | undefined): string | undefined {
  return move && move.san.includes("x") ? move.to : undefined;
}

/**
 * Fills classification, accuracy, best move and the coach comment on every move
 * (mutates `game.moves`). `evals[i]` is the evaluation of the position before move i;
 * `evals[i + 1]` is the one after it. Moves inside known opening theory are marked as Book.
 */
export function classifyMoves(
  game: ParsedGame,
  evals: PositionEval[],
  opening?: OpeningInfo,
): void {
  const bookPlies = opening?.bookPlies ?? 0;
  let previousLoss = 0; // winning chances the previous mover (the opponent) lost

  game.moves.forEach((m, i) => {
    const before = evals[i];
    const after = evals[i + 1];
    const verdict = judgeMove(m, before, after, {
      elo: playerElo(game.headers, m.color),
      opponentLoss: previousLoss,
      capturedOn: capturedSquare(game.moves[i - 1]),
    });
    const isBook = i < bookPlies;
    previousLoss = isBook ? 0 : verdict.winLoss;

    m.classification = isBook ? "book" : verdict.classification;
    m.accuracy = isBook ? 100 : verdict.accuracy;
    m.cpLoss = isBook ? 0 : verdict.cpLoss;
    m.winLoss = isBook ? 0 : verdict.winLoss;
    m.bestUci = verdict.bestUci;
    m.bestSan = verdict.bestSan;
    m.tactical = isTactical(m, before);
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

/** Counts, accuracy and estimated rating for one player. */
function summarizePlayer(
  game: MoveInfo[],
  color: Color,
  headers: Record<string, string>,
): PlayerSummary {
  const moves = game.filter((m) => m.color === color);
  const knownRating = playerElo(headers, color);
  const counts = emptyCounts();
  let ratedMoves = 0;
  for (const move of moves) {
    if (move.classification) counts[move.classification]++;
    if (move.classification !== "book" && move.classification !== "forced") ratedMoves++;
  }
  const accuracy = gameAccuracy(moves.map((m) => m.accuracy ?? 0));
  return {
    counts,
    accuracy,
    rating: estimateRating(accuracy, ratedMoves, knownRating),
    ratedMoves,
    moves: moves.length,
    areas: gradeAreas(game, color, headers.TimeControl),
  };
}

/**
 * Summary for both players. `headers` (the PGN tags) give the players' ratings.
 * The moves must already be classified.
 */
export function summarize(moves: MoveInfo[], headers: Record<string, string> = {}): GameSummary {
  return {
    w: summarizePlayer(moves, "w", headers),
    b: summarizePlayer(moves, "b", headers),
  };
}
