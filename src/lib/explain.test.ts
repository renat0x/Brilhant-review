import { describe, expect, it } from "vitest";
import { describeBest, detailedExplanation } from "./explain";
import type { PositionEval } from "./types";

const cp = (n: number, pv: string[] = []): PositionEval => ({
  lines: [{ score: { cp: n, mate: null }, pv }],
});
const mate = (n: number, pv: string[] = []): PositionEval => ({
  lines: [{ score: { cp: 0, mate: n }, pv }],
});

describe("describeBest", () => {
  it("names the move and mentions a forced mate", () => {
    const fen = "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1";
    const text = describeBest(fen, "a1a8", mate(1, ["a1a8"]), "w");
    expect(text).toContain("Ra8#");
    expect(text.toLowerCase()).toContain("checkmate");
  });

  it("mentions a capture", () => {
    const fen = "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1";
    const text = describeBest(fen, "e4d5", cp(150, ["e4d5"]), "w");
    expect(text).toContain("captures a pawn");
  });
});

describe("detailedExplanation", () => {
  it("explains the evaluation change and the preferred move", () => {
    const fen = "4k3/8/8/8/1b6/8/8/3QK3 w - - 0 1";
    const lines = detailedExplanation({
      san: "Qd2",
      uci: "d1d2",
      color: "w",
      fenBefore: fen,
      fenAfter: "4k3/8/8/8/1b6/8/3Q4/4K3 b - - 1 1",
      classification: "blunder",
      comment: "Qd2 is a blunder!",
      bestSan: "Qd4",
      bestUci: "d1d4",
      before: cp(900, ["d1d4"]),
      after: cp(-200, ["b4d2"]),
      accuracy: 5,
      openingName: null,
    });
    const text = lines.join(" ");
    expect(text).toContain("Winning chances");
    expect(text).toContain("Qd4");
    expect(text).toContain("captures a queen");
  });
});
