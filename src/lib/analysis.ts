import { Chess } from "chess.js";
import type { EvalCache } from "./cache";
import { CancelledError } from "./engine";
import type { PositionAnalyzer } from "./engine";
import { limitsFor } from "./limits";
import type { AnalysisProfile } from "./limits";
import { MATE_CP } from "./score";
import type { ParsedGame, PositionEval } from "./types";

/** Evaluation of a position where the game is already over (mate or draw). */
function terminalEval(chess: Chess): PositionEval | null {
  if (chess.isCheckmate()) {
    const whiteToMove = chess.turn() === "w";
    return { lines: [{ score: { cp: whiteToMove ? -MATE_CP : MATE_CP, mate: null }, pv: [] }] };
  }
  if (chess.isDraw()) {
    return { lines: [{ score: { cp: 0, mate: null }, pv: [] }] };
  }
  return null;
}

/**
 * Evaluates one position (scores from White's point of view). Finished games are scored
 * without the engine, and results already in the cache are reused.
 */
export async function evaluatePosition(
  fen: string,
  profile: AnalysisProfile,
  engine: PositionAnalyzer,
  cache: EvalCache,
): Promise<PositionEval> {
  const chess = new Chess(fen);
  const terminal = terminalEval(chess);
  if (terminal) return terminal;

  const limits = limitsFor(profile, chess.moves().length);
  const cached = cache.get(fen, limits);
  if (cached) return cached;

  const result = await engine.analyze(fen, limits);
  cache.set(fen, limits, result);
  return result;
}

/** Evaluates every position of the game, one after the other. */
export async function analyzeGame(
  game: ParsedGame,
  profile: AnalysisProfile,
  engine: PositionAnalyzer,
  cache: EvalCache,
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<PositionEval[]> {
  const evals: PositionEval[] = [];
  const total = game.fens.length;
  try {
    for (let i = 0; i < total; i++) {
      if (signal?.aborted) throw new CancelledError();
      evals.push(await evaluatePosition(game.fens[i], profile, engine, cache));
      onProgress(i + 1, total);
    }
  } finally {
    cache.save();
  }
  return evals;
}
