import { describe, expect, it } from "vitest";
import { materialDiff, pieceName, playUci } from "./material";
import { legalTargets, numberedMoves, playMove } from "./explore";
import { variationMoves } from "./variation";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

describe("material helpers", () => {
  it("counts material from each side", () => {
    expect(materialDiff(START, "w")).toBe(0);
    expect(materialDiff("4k3/8/8/8/8/8/8/3QK3 w - - 0 1", "w")).toBe(9);
    expect(materialDiff("4k3/8/8/8/8/8/8/3QK3 w - - 0 1", "b")).toBe(-9);
  });

  it("names piece values", () => {
    expect(pieceName(1)).toBe("a pawn");
    expect(pieceName(9)).toBe("a queen");
  });

  it("plays UCI lines and rejects illegal ones", () => {
    expect(playUci(START, ["e2e4"])).toContain("4P3");
    expect(playUci(START, ["e2e5"])).toBeNull();
  });
});

describe("exploring", () => {
  it("lists legal targets only for the side to move", () => {
    expect(legalTargets(START, "e2").sort()).toEqual(["e3", "e4"]);
    expect(legalTargets(START, "e7")).toEqual([]);
  });

  it("plays a move and promotes to a queen automatically", () => {
    const m = playMove("8/P6k/8/8/8/8/8/K7 w - - 0 1", "a7", "a8");
    expect(m?.san).toBe("a8=Q");
    expect(m?.uci).toBe("a7a8q");
    expect(playMove(START, "e2", "e5")).toBeNull();
  });

  it("numbers moves", () => {
    expect(numberedMoves(START, ["e4", "e5", "Nf3"])).toEqual(["1. e4", "e5", "2. Nf3"]);
    const black = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";
    expect(numberedMoves(black, ["e5", "Nf3"])).toEqual(["1... e5", "2. Nf3"]);
  });

  it("builds engine lines with labels and UCI", () => {
    const line = variationMoves(START, ["e2e4", "e7e5", "g1f3"]);
    expect(line.map((m) => m.label)).toEqual(["1. e4", "e5", "2. Nf3"]);
    expect(line[2].uci).toBe("g1f3");
  });
});
