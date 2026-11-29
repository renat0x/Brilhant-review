import { describe, expect, it } from "vitest";
import { describeMove } from "./coach";
import type { PositionEval } from "./types";

const cp = (n: number, pv: string[] = []): PositionEval => ({
  lines: [{ score: { cp: n, mate: null }, pv }],
});
const mate = (n: number, pv: string[] = []): PositionEval => ({
  lines: [{ score: { cp: 0, mate: n }, pv }],
});

const base = {
  san: "Qd2",
  uci: "d1d2",
  color: "w" as const,
  fenBefore: "4k3/8/8/8/1b6/8/8/3QK3 w - - 0 1",
  fenAfter: "4k3/8/8/8/1b6/8/3Q4/4K3 b - - 1 1",
  bestSan: "Qd4",
  bestUci: "d1d4",
  ply: 0,
  openingName: null,
};

describe("describeMove", () => {
  it("warns about a lost queen", () => {
    const text = describeMove({
      ...base,
      classification: "blunder",
      before: cp(900, ["d1d4"]),
      after: cp(-200, ["b4d2"]),
    });
    expect(text).toContain("queen");
  });

  it("mentions a missed forced mate", () => {
    const text = describeMove({
      ...base,
      classification: "mistake",
      before: mate(2, ["d1d4"]),
      after: cp(300),
    });
    expect(text.toLowerCase()).toContain("mate in 2");
  });

  it("mentions a mate that the move allows", () => {
    const text = describeMove({
      ...base,
      classification: "blunder",
      before: cp(100, ["d1d4"]),
      after: mate(-3),
    });
    expect(text.toLowerCase()).toContain("mate in 3");
  });

  it("names the opening for book moves", () => {
    const text = describeMove({
      ...base,
      classification: "book",
      before: cp(20),
      after: cp(20),
      openingName: "Italian Game",
    });
    expect(text).toContain("Italian Game");
  });
});
