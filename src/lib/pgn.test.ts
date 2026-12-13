import { describe, expect, it } from "vitest";
import { exportAnnotatedPgn, parsePgn } from "./pgn";

describe("exportAnnotatedPgn", () => {
  it("preserves the starting FEN for games from a custom position", () => {
    const fen = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    const game = parsePgn(`[SetUp "1"]\n[FEN "${fen}"]\n[Result "*"]\n\n1... e5 *`);
    const exported = exportAnnotatedPgn(game, []);

    expect(exported).toContain(`[SetUp "1"]`);
    expect(exported).toContain(`[FEN "${fen}"]`);
    expect(parsePgn(exported).fens[0]).toBe(fen);
  });
});
