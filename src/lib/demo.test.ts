import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  attackedPiece,
  buildBestDemo,
  buildDemo,
  countSteps,
  LINE_PLIES,
  SLIDE_MS,
  STEP_MS,
} from "./demo";
import type { DemoInput } from "./demo";
import { rookMoveFor } from "./explore";
import type { PositionEval } from "./types";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const ev = (cp: number, pv: string[], second?: { cp: number; pv: string[] }): PositionEval => ({
  lines: [
    { score: { cp, mate: null }, pv },
    ...(second ? [{ score: { cp: second.cp, mate: null }, pv: second.pv }] : []),
  ],
});

/** The position after the moves, from the start. */
function after(...ucis: string[]): string {
  const chess = new Chess();
  for (const u of ucis) chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return chess.fen();
}

describe("buildDemo for a position (no move played)", () => {
  const input: DemoInput = {
    fenBefore: START,
    before: ev(30, ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6"], { cp: 20, pv: ["d2d4"] }),
  };
  const demo = buildDemo(input);

  it("makes one chapter that starts with a card and ends with a summary", () => {
    expect(demo.chapters).toHaveLength(1);
    const steps = demo.chapters[0].steps;
    expect(steps[0].kind).toBe("intro");
    expect(steps[0].fen).toBe(START);
    expect(steps[steps.length - 1].kind).toBe("summary");
  });

  it("plays the engine line move by move, on the right squares", () => {
    const moves = demo.chapters[0].steps.filter((s) => s.kind === "move");
    expect(moves.map((s) => s.san)).toEqual(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"]);
    expect(moves.length).toBeLessThanOrEqual(LINE_PLIES);
    expect(moves[0].from).toBe("e2");
    expect(moves[0].to).toBe("e4");
    expect(moves[0].fen).toBe(after("e2e4"));
    expect(moves[5].fen).toBe(after("e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6"));
  });

  it("shows the engine's two candidates as arrows on the first card", () => {
    const arrows = demo.chapters[0].steps[0].arrows;
    expect(arrows).toEqual([
      { from: "e2", to: "e4", tone: "best" },
      { from: "d2", to: "d4", tone: "alt" },
    ]);
    expect(demo.chapters[0].steps[0].caption).toContain("e4 (+0.30)");
    expect(demo.chapters[0].steps[0].caption).toContain("d4 (+0.20)");
  });

  it("describes the idea behind the first move and gives every step a caption", () => {
    for (const step of demo.chapters[0].steps) expect(step.caption.length).toBeGreaterThan(10);
    expect(demo.chapters[0].steps[1].caption).toContain("The best move is e4");
  });

  it("is empty when the engine has no line to show", () => {
    expect(buildDemo({ fenBefore: START, before: { lines: [] } }).chapters).toHaveLength(0);
    expect(buildDemo({ fenBefore: START, before: ev(0, []) }).chapters).toHaveLength(0);
  });
});

describe("buildDemo for a move that was the engine's choice", () => {
  const before = ev(30, ["e2e4", "e7e5", "g1f3"]);
  const demo = buildDemo({
    fenBefore: START,
    before,
    played: {
      uci: "e2e4",
      san: "e4",
      color: "w",
      classification: "best",
      comment: "e4 is the best move.",
      after: ev(28, ["e7e5", "g1f3"]),
    },
  });

  it("has a single chapter built on the engine's own line", () => {
    expect(demo.chapters).toHaveLength(1);
    expect(demo.chapters[0].title).toBe("Why e4 works");
    const moves = demo.chapters[0].steps.filter((s) => s.kind === "move");
    expect(moves.map((s) => s.san)).toEqual(["e4", "e5", "Nf3"]);
  });

  it("uses the coach's verdict for the move and puts its icon on the board", () => {
    const first = demo.chapters[0].steps[1];
    expect(first.caption).toBe("e4 is the best move.");
    expect(first.badge).toBe("best");
    expect(demo.chapters[0].steps[2].badge).toBeNull();
  });

  it("says the move is the engine's first choice", () => {
    expect(demo.chapters[0].steps[0].caption).toContain("e4 is the engine's first choice");
  });
});

describe("buildDemo for a mistake", () => {
  // 1.f3 e5 2.g4?? Qh4#: the moves are real, the engine lines are written by hand.
  const fenBefore = after("f2f3", "e7e5");
  const demo = buildDemo({
    fenBefore,
    before: ev(40, ["e2e4", "b8c6"], { cp: 30, pv: ["d2d4"] }),
    played: {
      uci: "g2g4",
      san: "g4",
      color: "w",
      classification: "blunder",
      comment: "g4 is a blunder!",
      after: ev(-10000, ["d8h4"]),
    },
  });

  it("shows the move played and then what the engine prefers", () => {
    expect(demo.chapters).toHaveLength(2);
    expect(demo.chapters[0].title).toBe("The move played: g4");
    expect(demo.chapters[1].title).toContain("What the engine prefers: e4");
  });

  it("follows the played move with the reply that punishes it", () => {
    const moves = demo.chapters[0].steps.filter((s) => s.kind === "move");
    expect(moves.map((s) => s.san)).toEqual(["g4", "Qh4#"]);
    expect(moves[1].caption).toContain("checkmate");
    const steps = demo.chapters[0].steps;
    const summary = steps[steps.length - 1];
    expect(summary.kind).toBe("summary");
    expect(summary.caption).toBe("Checkmate. The game is over.");
  });

  it("goes back to the same starting position for the engine's idea", () => {
    expect(demo.chapters[1].steps[0].fen).toBe(fenBefore);
    expect(demo.chapters[1].steps[0].arrows).toHaveLength(1);
    const moves = demo.chapters[1].steps.filter((s) => s.kind === "move");
    expect(moves.map((s) => s.san)).toEqual(["e4", "Nc6"]);
  });

  it("keeps the advantage bar on the line that is being shown", () => {
    const played = demo.chapters[0].steps.filter((s) => s.kind === "move");
    expect(played[0].score).toEqual({ cp: -10000, mate: null });
    expect(demo.chapters[1].steps[1].score).toEqual({ cp: 40, mate: null });
  });
});

describe("buildDemo for a move that is fine but not the best", () => {
  it("adds the comparison for a Good move, but not for an Excellent one", () => {
    const base = {
      fenBefore: START,
      before: ev(30, ["e2e4", "e7e5"], { cp: 25, pv: ["d2d4"] }),
    };
    const played = (classification: "good" | "excellent") => ({
      uci: "d2d4",
      san: "d4",
      color: "w" as const,
      classification,
      comment: "d4",
      after: ev(25, ["d7d5"]),
    });
    expect(buildDemo({ ...base, played: played("good") }).chapters).toHaveLength(2);
    expect(buildDemo({ ...base, played: played("excellent") }).chapters).toHaveLength(1);
  });
});

describe("steps with captures, castling and promotion", () => {
  it("keeps the captured piece so it can fade out, and names what was taken", () => {
    const fen = after("e2e4", "d7d5");
    const demo = buildDemo({ fenBefore: fen, before: ev(20, ["b1c3", "d5e4", "c3e4", "g8f6"]) });
    const [, take, retake] = demo.chapters[0].steps.filter((s) => s.kind === "move");
    expect(take.captured).toEqual({ square: "e4", type: "p", color: "w" });
    expect(take.caption).toContain("capturing a pawn");
    expect(retake.captured).toEqual({ square: "e4", type: "p", color: "b" });
    expect(retake.caption).toContain("taking back the pawn");
  });

  it("finds the pawn taken by en passant on the right square", () => {
    const fen = "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1";
    const demo = buildDemo({ fenBefore: fen, before: ev(100, ["e5d6"]) });
    const take = demo.chapters[0].steps.find((s) => s.kind === "move")!;
    expect(take.captured).toEqual({ square: "d5", type: "p", color: "b" });
  });

  it("moves the rook with the king when castling", () => {
    const fen = "r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1";
    const demo = buildDemo({ fenBefore: fen, before: ev(20, ["a2a3", "e8c8", "e1g1"]) });
    const [, black, white] = demo.chapters[0].steps.filter((s) => s.kind === "move");
    expect(black.also).toEqual({ from: "a8", to: "d8" });
    expect(white.also).toEqual({ from: "h1", to: "f1" });
    expect(white.caption).toContain("castling");
  });

  it("promotes the pawn", () => {
    const fen = "8/P6k/8/8/8/8/8/K7 b - - 0 1";
    const demo = buildDemo({ fenBefore: fen, before: ev(900, ["h7g7", "a7a8q"]) });
    const move = demo.chapters[0].steps.filter((s) => s.kind === "move")[1];
    expect(move.san).toBe("a8=Q");
    expect(move.caption).toContain("promoting");
  });

  it("stops at a move that is not legal instead of failing", () => {
    const demo = buildDemo({ fenBefore: START, before: ev(20, ["e2e4", "e2e4", "d2d4"]) });
    expect(demo.chapters[0].steps.filter((s) => s.kind === "move")).toHaveLength(1);
  });
});

describe("attackedPiece", () => {
  it("names a piece that is attacked and not defended", () => {
    // The white knight on e5 attacks the undefended bishop on c6... here the queen on d7.
    expect(attackedPiece("4k3/3q4/8/4N3/8/8/8/4K3 b - - 0 1", "e5", "w")).toBe("queen");
  });

  it("ignores a defended piece of the same value", () => {
    // Knight attacks knight, which is defended by a pawn.
    expect(attackedPiece("4k3/8/2p5/3n4/8/2N5/8/4K3 w - - 0 1", "c3", "w")).toBeNull();
  });

  it("does not report pawns or the king", () => {
    expect(attackedPiece("4k3/8/8/3p4/8/2N5/8/4K3 w - - 0 1", "c3", "w")).toBeNull();
  });

  it("is safe on an empty square or a broken position", () => {
    expect(attackedPiece("4k3/8/8/8/8/8/8/4K3 w - - 0 1", "e4", "w")).toBeNull();
    expect(attackedPiece("nonsense", "e4", "w")).toBeNull();
  });
});

describe("rookMoveFor", () => {
  it("gives the rook's squares for castling and nothing for other moves", () => {
    expect(rookMoveFor("O-O", "w")).toEqual({ from: "h1", to: "f1" });
    expect(rookMoveFor("O-O-O", "w")).toEqual({ from: "a1", to: "d1" });
    expect(rookMoveFor("O-O+", "b")).toEqual({ from: "h8", to: "f8" });
    expect(rookMoveFor("O-O-O", "b")).toEqual({ from: "a8", to: "d8" });
    expect(rookMoveFor("Nf3", "w")).toBeNull();
  });
});

describe("timing", () => {
  it("lets a piece finish sliding before the step ends", () => {
    expect(SLIDE_MS).toBeLessThan(STEP_MS.move);
  });

  it("counts the steps of all chapters", () => {
    const demo = buildDemo({ fenBefore: START, before: ev(20, ["e2e4", "e7e5"]) });
    expect(countSteps(demo)).toBe(4); // card, two moves, summary
  });
});

describe("buildBestDemo", () => {
  const input: DemoInput = {
    fenBefore: START,
    before: ev(35, ["e2e4", "e7e5"]),
    played: {
      uci: "a2a3",
      san: "a3",
      color: "w",
      classification: "inaccuracy",
      comment: "",
      after: ev(-20, ["e7e5"]),
    },
  };

  it("takes the move back and then plays the engine's choice", () => {
    const [chapter] = buildBestDemo(input).chapters;
    expect(chapter.title).toBe("Best was e4");
    expect(chapter.steps.map((s) => s.kind)).toEqual(["undo", "move"]);
    const [undo, best] = chapter.steps;
    expect(undo).toMatchObject({ fen: START, from: "a3", to: "a2" });
    expect(best).toMatchObject({ from: "e2", to: "e4", badge: "best", fen: after("e2e4") });
    expect(best.score.cp).toBe(35);
  });

  it("slides the rook home too when castling is taken back", () => {
    const fen = "4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1";
    const [chapter] = buildBestDemo({
      fenBefore: fen,
      before: ev(900, ["a1a8"]),
      played: { ...input.played!, uci: "e1g1", san: "O-O" },
    }).chapters;
    expect(chapter.steps[0]).toMatchObject({
      from: "g1",
      to: "e1",
      also: { from: "f1", to: "h1" },
    });
  });

  it("has nothing to show when the best move was played", () => {
    const played = { ...input.played!, uci: "e2e4", san: "e4" };
    expect(buildBestDemo({ ...input, played }).chapters).toHaveLength(0);
    expect(buildBestDemo({ fenBefore: START, before: input.before }).chapters).toHaveLength(0);
  });
});
