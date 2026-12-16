import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyMoves, summarize } from "./classify";
import { detectOpening } from "./openings";
import { parsePgn } from "./pgn";
import type { GameSummary, ParsedGame, PositionEval } from "./types";

/*
 * Regression tests on real games. The evaluations in src/lib/fixtures were produced once with
 * Stockfish 19 (depth 16, 800k nodes, two lines, a fresh game for every position, so they are
 * exactly repeatable) so the tests never need the engine.
 */

function load(name: string): { game: ParsedGame; evals: PositionEval[]; summary: GameSummary } {
  const game = parsePgn(readFileSync(`src/lib/fixtures/${name}.pgn`, "utf8"));
  const data = JSON.parse(readFileSync(`src/lib/fixtures/${name}.evals.json`, "utf8")) as {
    evals: PositionEval[];
  };
  classifyMoves(game, data.evals, detectOpening(game));
  return { game, evals: data.evals, summary: summarize(game.moves, data.evals, game.headers) };
}

describe("reference game (Chess.com Game Review, 12 Dec 2026)", () => {
  // What Chess.com showed for this game:
  //   precision White 86.3 / Black 81.1, game rating White 1150 / Black 700
  //   White: Great 1, Book 1, Best 12, Excellent 18, Good 1, Inaccuracy 1, Miss 3
  //   Black: Book 1, Best 13, Excellent 11, Good 1, Inaccuracy 1, Mistake 3, Blunder 1
  const { game, summary } = load("reference-game");

  it("finds no brilliant moves, like Chess.com", () => {
    expect(summary.w.counts.brilliant).toBe(0);
    expect(summary.b.counts.brilliant).toBe(0);
  });

  it("gives White no Mistake or Blunder, and finds the missed chances", () => {
    expect(summary.w.counts.mistake).toBe(0);
    expect(summary.w.counts.blunder).toBe(0);
    expect(summary.w.counts.miss).toBeGreaterThanOrEqual(3);
    expect(summary.w.counts.miss).toBeLessThanOrEqual(4);
    // 13.Bf4 did not punish Black's 12...Nge5.
    expect(game.moves[24].san).toBe("Bf4");
    expect(game.moves[24].classification).toBe("miss");
  });

  it("gives Black one Blunder (the lost queen) and the rest as Mistakes or Inaccuracies", () => {
    expect(summary.b.counts.blunder).toBe(1);
    expect(game.moves[25].san).toBe("Nd7");
    expect(game.moves[25].classification).toBe("blunder");
    expect(summary.b.counts.mistake + summary.b.counts.inaccuracy).toBeGreaterThanOrEqual(3);
    expect(summary.b.counts.miss).toBe(0);
  });

  it("counts the same number of Best, Excellent and Good moves as Chess.com, give or take a few", () => {
    const near = (a: number, b: number, tol: number) =>
      expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);
    // Which of two near-equal moves the engine lists first is a coin toss, so the split between
    // Best and Excellent is loose, while the two together (the good, solid moves) must agree.
    near(summary.w.counts.best, 12, 2);
    near(summary.w.counts.excellent, 18, 2);
    near(summary.b.counts.best, 13, 4);
    near(summary.b.counts.excellent, 11, 4);
    near(summary.w.counts.best + summary.w.counts.excellent, 30, 2);
    near(summary.b.counts.best + summary.b.counts.excellent, 24, 2);
  });

  it("has an accuracy and a rating in the same range as Chess.com", () => {
    expect(Math.abs(summary.w.accuracy - 86.3)).toBeLessThan(3);
    expect(Math.abs(summary.b.accuracy - 81.1)).toBeLessThan(9);
    expect(Math.abs(summary.w.rating - 1150)).toBeLessThanOrEqual(150);
    expect(Math.abs(summary.b.rating - 700)).toBeLessThanOrEqual(150);
  });
});

describe("Opera Game", () => {
  const { game } = load("opera-game");

  it("marks Morphy's queen sacrifice 16.Qb8+ as Brilliant, and nothing else", () => {
    const brilliant = game.moves.filter((m) => m.classification === "brilliant");
    expect(brilliant.map((m) => m.san)).toEqual(["Qb8+"]);
  });
});

describe("Immortal Game", () => {
  const { game } = load("immortal-game");

  it("does not call 21.Nxg7+ Brilliant: the deeper search shows 21.h6 wins as well", () => {
    // A move is only Brilliant when no other move wins just as easily. With the repeatable,
    // deeper evaluation the quiet alternative is also winning, so the sacrifice is "Best".
    const brilliant = game.moves.filter((m) => m.classification === "brilliant");
    expect(brilliant.map((m) => m.san)).not.toContain("Nxg7+");
  });

  it("does not hand out Brilliant to moves that are not (nearly) the best one", () => {
    const wrong = game.moves.filter(
      (m) => m.classification === "brilliant" && (m.winLoss ?? 0) > 2,
    );
    expect(wrong).toHaveLength(0);
  });
});
