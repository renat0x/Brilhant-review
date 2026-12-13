import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import {
  classifyLoss,
  classifyMoves,
  judgeMove,
  moveAccuracy,
  playerElo,
  sacrificeAmount,
  summarize,
} from "./classify";
import type { MoveInfo, ParsedGame, PositionEval } from "./types";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";
const AFTER_A3 = "rnbqkbnr/pppppppp/8/8/8/P7/1PPPPPPP/RNBQKBNR b KQkq - 0 1";

const ev = (cp: number, pv: string[] = [], second?: number): PositionEval => ({
  lines: [
    { score: { cp, mate: null }, pv },
    ...(second === undefined ? [] : [{ score: { cp: second, mate: null }, pv: ["a2a3"] }]),
  ],
});

function makeMove(over: Partial<MoveInfo> = {}): MoveInfo {
  return {
    san: "e4",
    uci: "e2e4",
    color: "w",
    from: "e2",
    to: "e4",
    fenBefore: START,
    fenAfter: AFTER_E4,
    classification: null,
    accuracy: null,
    cpLoss: null,
    winLoss: null,
    bestUci: null,
    bestSan: null,
    comment: "",
    ...over,
  };
}

/** White queen goes to d6, where a pawn takes it: a move that loses material. */
function hangingQueen() {
  const fenBefore = "4k3/4p3/8/8/8/8/8/3QK3 w - - 0 1";
  const chess = new Chess(fenBefore);
  chess.move("Qd6");
  const m = makeMove({ uci: "d1d6", san: "Qd6", fenBefore, fenAfter: chess.fen() });
  const before = ev(300, ["d1d2"]);
  const after: PositionEval = {
    lines: [{ score: { cp: -300, mate: null }, pv: ["e7d6", "e1e2"] }],
  };
  return { m, before, after };
}

describe("classifyLoss", () => {
  it("maps win-percentage loss to a class", () => {
    expect(classifyLoss(0)).toBe("excellent");
    expect(classifyLoss(2)).toBe("excellent");
    expect(classifyLoss(3)).toBe("good");
    expect(classifyLoss(8)).toBe("inaccuracy");
    expect(classifyLoss(15)).toBe("mistake");
    expect(classifyLoss(40)).toBe("blunder");
  });
});

describe("moveAccuracy", () => {
  it("is 100 for no loss and falls as the loss grows", () => {
    expect(moveAccuracy(0)).toBeGreaterThan(99.9);
    expect(moveAccuracy(10)).toBeLessThan(moveAccuracy(5));
    expect(moveAccuracy(100)).toBeGreaterThanOrEqual(0);
  });
});

describe("judgeMove", () => {
  it("calls the engine move Best", () => {
    const v = judgeMove(makeMove(), ev(30, ["e2e4"]), ev(30));
    expect(v.classification).toBe("best");
    expect(v.cpLoss).toBe(0);
  });

  it("grades other moves by how much they lose", () => {
    const m = makeMove({ uci: "a2a3", san: "a3", fenAfter: AFTER_A3 });
    const before = ev(30, ["e2e4"]);
    expect(judgeMove(m, before, ev(0)).classification).toBe("good");
    expect(judgeMove(m, before, ev(-40)).classification).toBe("inaccuracy");
    expect(judgeMove(m, before, ev(-150)).classification).toBe("mistake");
  });

  it("calls a big drop without lost material or mate a Mistake, not a Blunder", () => {
    const m = makeMove({ uci: "a2a3", san: "a3", fenAfter: AFTER_A3 });
    expect(judgeMove(m, ev(30, ["e2e4"]), ev(-300)).classification).toBe("mistake");
  });

  it("calls a big drop that loses material a Blunder", () => {
    const { m, before, after } = hangingQueen();
    const v = judgeMove(m, before, after);
    expect(v.classification).toBe("blunder");
    expect(sacrificeAmount(m, after, 2)).toBe(9);
  });

  it("sees a Black move from Black's point of view", () => {
    const m = makeMove({ color: "b", uci: "a7a6", san: "a6" });
    const v = judgeMove(m, ev(0, ["e7e5"]), ev(300));
    expect(v.classification).toBe("mistake");
    expect(v.winLoss).toBeGreaterThan(20);
  });

  it("marks a single legal move as Forced", () => {
    // Black king is in check from the rook on e1; d7/f7 block the other flight
    // squares, the bishop on b4 covers f8, so Kd8 is the only legal move.
    const fen = "4k3/3p1p2/8/8/1B6/8/8/4R1K1 b - - 0 1";
    const m = makeMove({ color: "b", uci: "e8d8", san: "Kd8", fenBefore: fen });
    const v = judgeMove(m, ev(-500, ["e8d8"]), ev(-500));
    expect(v.classification).toBe("forced");
  });

  it("does not let a missed forced mate pass as a good move", () => {
    const m = makeMove({ uci: "a2a3", san: "a3", fenAfter: AFTER_A3 });
    const mate3: PositionEval = { lines: [{ score: { cp: 0, mate: 3 }, pv: ["e2e4"] }] };
    // White had mate in 3, plays a quiet move and is still +9: winning chances barely change.
    const v = judgeMove(m, mate3, ev(900));
    expect(["inaccuracy", "mistake", "blunder"]).toContain(v.classification);
    expect(v.winLoss).toBeGreaterThanOrEqual(6);
  });

  it("calls a move that walks into a forced mate a blunder", () => {
    const m = makeMove({ uci: "a2a3", san: "a3", fenAfter: AFTER_A3 });
    const after: PositionEval = { lines: [{ score: { cp: 0, mate: -2 }, pv: ["e7e5"] }] };
    expect(judgeMove(m, ev(300, ["e2e4"]), after).classification).toBe("blunder");
  });

  it("does not punish playing the engine's mating move", () => {
    const mate1: PositionEval = { lines: [{ score: { cp: 0, mate: 1 }, pv: ["e2e4"] }] };
    const v = judgeMove(makeMove(), mate1, ev(10000));
    expect(v.classification).toBe("best");
    expect(v.winLoss).toBe(0);
  });
});

describe("Miss", () => {
  const quiet = () => makeMove({ uci: "a2a3", san: "a3", fenAfter: AFTER_A3 });

  it("is a move that fails to punish the opponent's mistake", () => {
    // White could be clearly better (+3.0) but plays a quiet move and is only equal.
    const v = judgeMove(quiet(), ev(300, ["e2e4"]), ev(0), { opponentLoss: 20 });
    expect(v.classification).toBe("miss");
  });

  it("is an ordinary inaccuracy or mistake when the opponent had not erred", () => {
    const v = judgeMove(quiet(), ev(300, ["e2e4"]), ev(0), { opponentLoss: 0 });
    expect(v.classification).toBe("mistake");
  });

  it("is not used when the best move would not have been winning anyway", () => {
    const v = judgeMove(quiet(), ev(20, ["e2e4"]), ev(-60), { opponentLoss: 20 });
    expect(v.classification).not.toBe("miss");
  });

  it("is not used for the best move or for a move that loses material", () => {
    expect(
      judgeMove(makeMove(), ev(300, ["e2e4"]), ev(300), { opponentLoss: 20 }).classification,
    ).toBe("best");
    const { m, before, after } = hangingQueen();
    expect(judgeMove(m, before, after, { opponentLoss: 20 }).classification).toBe("blunder");
  });

  it("is used when a mate in one was on the board and not played", () => {
    const mate1: PositionEval = { lines: [{ score: { cp: 0, mate: 1 }, pv: ["e2e4"] }] };
    const v = judgeMove(quiet(), mate1, ev(900));
    expect(v.classification).toBe("miss");
  });

  it("is not used when another move also gives checkmate", () => {
    const mate1: PositionEval = { lines: [{ score: { cp: 0, mate: 1 }, pv: ["e2e4"] }] };
    const v = judgeMove(quiet(), mate1, ev(10000));
    expect(v.classification).not.toBe("miss");
  });

  it("is filled in by classifyMoves from the opponent's previous move", () => {
    const blackBlunder = makeMove({
      color: "b",
      uci: "a7a6",
      san: "a6",
      fenBefore: AFTER_E4,
      fenAfter: AFTER_E4,
    });
    const whiteQuiet = makeMove({ uci: "a2a3", san: "a3", fenAfter: AFTER_A3 });
    const game: ParsedGame = {
      moves: [blackBlunder, whiteQuiet],
      fens: [AFTER_E4, AFTER_E4, AFTER_A3],
      headers: {},
      pgn: "1... a6 2. a3",
    };
    // Black's move throws away 3 pawns; White (now +3) answers with a quiet move and is equal.
    classifyMoves(game, [ev(0, ["e7e5"]), ev(300, ["e2e4"]), ev(0)]);
    expect(game.moves[0].classification).toBe("mistake");
    expect(game.moves[1].classification).toBe("miss");
    expect(game.moves[1].comment).toContain("punish");
  });
});

describe("Brilliant", () => {
  // A queen sacrifice that leads to checkmate (Morphy's 16.Qb8+ in the Opera Game).
  const game = new Chess();
  game.loadPgn(
    "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 " +
      "9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 " +
      "15. Bxd7+ Nxd7",
  );
  const fenBefore = game.fen();
  game.move("Qb8+");
  const fenAfter = game.fen();
  const sac = makeMove({ uci: "b3b8", san: "Qb8+", fenBefore, fenAfter });
  const line = (cp: number, pv: string[], mate: number | null = null) => ({
    score: { cp, mate },
    pv,
  });
  const after: PositionEval = { lines: [line(0, ["d7b8", "d1d8"], 1)] };

  it("is a good piece sacrifice when no other move wins as clearly", () => {
    const before: PositionEval = {
      lines: [line(0, ["b3b8", "d7b8"], 2), line(150, ["d1d3"])],
    };
    expect(judgeMove(sac, before, after).classification).toBe("brilliant");
  });

  it("is not brilliant when another move wins just as clearly", () => {
    const before: PositionEval = {
      lines: [line(0, ["b3b8"], 2), line(0, ["d1d3"], 3)],
    };
    expect(judgeMove(sac, before, after).classification).not.toBe("brilliant");
  });

  it("is not brilliant without a sacrifice", () => {
    const quiet = makeMove({ uci: "e2e4", san: "e4" });
    const before: PositionEval = { lines: [line(50, ["e2e4"]), line(-100, ["a2a3"])] };
    expect(judgeMove(quiet, before, ev(50, ["e7e5", "g1f3"])).classification).not.toBe("brilliant");
  });

  it("is not brilliant when the sacrifice leaves the mover in a bad position", () => {
    const before: PositionEval = { lines: [line(0, ["b3b8"]), line(-300, ["d1d3"])] };
    const bad: PositionEval = { lines: [line(-400, ["d7b8", "d1d8"])] };
    expect(judgeMove(sac, before, bad).classification).not.toBe("brilliant");
  });
});

describe("playerElo", () => {
  it("reads the rating from the PGN tags", () => {
    expect(playerElo({ WhiteElo: "420", BlackElo: "1500" }, "w")).toBe(420);
    expect(playerElo({ WhiteElo: "420", BlackElo: "1500" }, "b")).toBe(1500);
  });

  it("ignores missing or odd values", () => {
    expect(playerElo({}, "w")).toBeUndefined();
    expect(playerElo({ WhiteElo: "?" }, "w")).toBeUndefined();
    expect(playerElo({ WhiteElo: "0" }, "w")).toBeUndefined();
    expect(playerElo({ WhiteElo: "99999" }, "w")).toBeUndefined();
    expect(playerElo({ WhiteElo: "12abc" }, "w")).toBeUndefined();
  });
});

describe("classifyMoves", () => {
  it("overrides moves inside the opening book with Book and fills comments", () => {
    const game: ParsedGame = {
      moves: [makeMove()],
      fens: [START, AFTER_E4],
      headers: {},
      pgn: "1. e4",
    };
    classifyMoves(game, [ev(30, ["e2e4"]), ev(30)], {
      name: "King's Pawn Game",
      namesByPly: [null, "King's Pawn Game"],
      bookPlies: 1,
      leftBook: null,
    });
    expect(game.moves[0].classification).toBe("book");
    expect(game.moves[0].accuracy).toBe(100);
    expect(game.moves[0].comment).toContain("King's Pawn Game");
  });

  it("classifies normally without an opening", () => {
    const game: ParsedGame = {
      moves: [makeMove()],
      fens: [START, AFTER_E4],
      headers: {},
      pgn: "1. e4",
    };
    classifyMoves(game, [ev(30, ["e2e4"]), ev(30)]);
    expect(game.moves[0].classification).toBe("best");
    expect(game.moves[0].comment.length).toBeGreaterThan(0);
  });
});

describe("summarize", () => {
  it("counts classes per colour", () => {
    const moves = [
      makeMove({ classification: "best", accuracy: 100, cpLoss: 0, winLoss: 0 }),
      makeMove({ color: "b", classification: "blunder", accuracy: 10, cpLoss: 300, winLoss: 30 }),
      makeMove({ classification: "mistake", accuracy: 40, cpLoss: 120, winLoss: 15 }),
    ];
    const s = summarize(moves);
    expect(s.w.counts.best).toBe(1);
    expect(s.w.counts.mistake).toBe(1);
    expect(s.b.counts.blunder).toBe(1);
    expect(s.w.moves).toBe(2);
  });

  it("leaves book moves out of the rating but keeps them in the move count", () => {
    const moves = [
      ...Array.from({ length: 10 }, () =>
        makeMove({ classification: "book", accuracy: 100, winLoss: 0 }),
      ),
      ...Array.from({ length: 6 }, () =>
        makeMove({ classification: "good", accuracy: 80, winLoss: 5 }),
      ),
    ];
    const s = summarize(moves);
    expect(s.w.moves).toBe(16);
    expect(s.w.ratedMoves).toBe(6);
  });

  it("shows no rating when there are too few moves to judge", () => {
    const s = summarize([makeMove({ classification: "best", accuracy: 100, winLoss: 0 })]);
    expect(s.w.ratedMoves).toBeLessThan(3);
    expect(s.w.rating).toBe(0);
  });

  it("accepts evaluations for the weights and ignores a wrong-sized list", () => {
    const moves = [makeMove({ classification: "best", accuracy: 100, winLoss: 0 })];
    expect(summarize(moves, [ev(0), ev(0)]).w.accuracy).toBeGreaterThan(99);
    expect(summarize(moves, [ev(0)]).w.accuracy).toBeGreaterThan(99);
  });
});
