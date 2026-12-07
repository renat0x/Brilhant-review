import { describe, expect, it } from "vitest";
import { classifyLoss, classifyMoves, judgeMove, moveAccuracy, summarize } from "./classify";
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
    expect(judgeMove(m, before, ev(-300)).classification).toBe("blunder");
  });

  it("sees a Black move from Black's point of view", () => {
    const m = makeMove({ color: "b", uci: "a7a6", san: "a6" });
    const v = judgeMove(m, ev(0, ["e7e5"]), ev(300));
    expect(v.classification).toBe("blunder");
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
