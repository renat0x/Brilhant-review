import { describe, expect, it } from "vitest";
import { EvalCache, isPositionEval } from "./cache";
import { PROFILES, limitsFor } from "./limits";
import { formatVariation } from "./variation";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1";

describe("formatVariation", () => {
  it("numbers moves when White starts", () => {
    expect(formatVariation(START, ["e2e4", "e7e5", "g1f3"])).toBe("1. e4 e5 2. Nf3");
  });

  it("uses dots when Black starts", () => {
    expect(formatVariation(AFTER_E4, ["e7e5", "g1f3"])).toBe("1... e5 2. Nf3");
  });

  it("stops at an illegal move and at the move limit", () => {
    expect(formatVariation(START, ["e2e4", "e2e4"])).toBe("1. e4");
    expect(formatVariation(START, ["e2e4", "e7e5", "g1f3", "b8c6"], 2)).toBe("1. e4 e5");
  });
});

describe("limitsFor (adaptive search limits)", () => {
  const standard = PROFILES.find((p) => p.id === "standard")!;

  it("uses the full profile for normal positions", () => {
    expect(limitsFor(standard, 30)).toEqual({ depth: 14, movetimeMs: 1000 });
  });

  it("searches less when there are very few legal moves", () => {
    expect(limitsFor(standard, 1).depth).toBeLessThan(standard.depth);
    expect(limitsFor(standard, 3).movetimeMs).toBeLessThan(standard.movetimeMs);
  });
});

describe("isPositionEval (cache validation)", () => {
  const good = { lines: [{ score: { cp: 10, mate: null }, pv: ["e2e4", "e7e5"] }] };

  it("accepts a well-formed evaluation", () => {
    expect(isPositionEval(good)).toBe(true);
  });

  it("rejects malformed data", () => {
    expect(isPositionEval(null)).toBe(false);
    expect(isPositionEval({ lines: [] })).toBe(false);
    expect(isPositionEval({ lines: [{ score: { cp: "x", mate: null }, pv: [] }] })).toBe(false);
    expect(isPositionEval({ lines: [{ score: { cp: 1, mate: null }, pv: ["<b>"] }] })).toBe(false);
  });
});

describe("EvalCache keys", () => {
  it("keeps positions with different fifty-move counters separate", () => {
    const cache = new EvalCache("brilhant-review:test-cache");
    const limits = { depth: 14, movetimeMs: 1000 };
    const early = "8/8/8/8/8/8/4K3/4k3 w - - 0 1";
    const nearDraw = "8/8/8/8/8/8/4K3/4k3 w - - 99 1";
    expect(cache.key(early, limits)).not.toBe(cache.key(nearDraw, limits));
  });
});
