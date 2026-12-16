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

describe("limitsFor (repeatable search limits)", () => {
  const standard = PROFILES.find((p) => p.id === "standard")!;

  it("gives every position of a game the same limits", () => {
    expect(limitsFor(standard)).toEqual({ depth: 16, nodes: 800000 });
  });

  it("has no time limit anywhere, so the result does not depend on the computer", () => {
    for (const profile of PROFILES) {
      expect(Object.keys(limitsFor(profile)).sort()).toEqual(["depth", "nodes"]);
    }
  });

  it("searches more in the slower profiles", () => {
    const [fast, normal, deep] = PROFILES;
    expect(fast.depth).toBeLessThan(normal.depth);
    expect(normal.depth).toBeLessThan(deep.depth);
    expect(fast.nodes).toBeLessThan(normal.nodes);
    expect(normal.nodes).toBeLessThan(deep.nodes);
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
    const cache = new EvalCache("brillhant-review:test-cache");
    const limits = { depth: 16, nodes: 800000 };
    const early = "8/8/8/8/8/8/4K3/4k3 w - - 0 1";
    const nearDraw = "8/8/8/8/8/8/4K3/4k3 w - - 99 1";
    expect(cache.key(early, limits)).not.toBe(cache.key(nearDraw, limits));
  });

  it("keeps evaluations made with other limits separate", () => {
    const cache = new EvalCache("brillhant-review:test-cache");
    const fen = "8/8/8/8/8/8/4K3/4k3 w - - 0 1";
    expect(cache.key(fen, { depth: 16, nodes: 800000 })).not.toBe(
      cache.key(fen, { depth: 20, nodes: 2500000 }),
    );
  });

  it("ignores the move number, which does not change the position", () => {
    const cache = new EvalCache("brillhant-review:test-cache");
    const limits = { depth: 16, nodes: 800000 };
    expect(cache.key("8/8/8/8/8/8/4K3/4k3 w - - 4 30", limits)).toBe(
      cache.key("8/8/8/8/8/8/4K3/4k3 w - - 4 31", limits),
    );
  });
});
