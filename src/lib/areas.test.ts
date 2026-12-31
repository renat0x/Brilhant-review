import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { gradeAreas, gradeFor, isEndgame, parseTimeControl } from "./areas";
import { classifyMoves, summarize } from "./classify";
import { detectOpening } from "./openings";
import { exportAnnotatedPgn, parseClock, parsePgn } from "./pgn";
import type { PositionEval } from "./types";

function load(name: string, pgnText?: string) {
  const game = parsePgn(pgnText ?? readFileSync(`src/lib/fixtures/${name}.pgn`, "utf8"));
  const { evals } = JSON.parse(readFileSync(`src/lib/fixtures/${name}.evals.json`, "utf8")) as {
    evals: PositionEval[];
  };
  classifyMoves(game, evals, detectOpening(game));
  return game;
}

describe("clock times", () => {
  it("reads [%clk] comments", () => {
    expect(parseClock("[%clk 0:09:58.3]")).toBeCloseTo(598.3);
    expect(parseClock("Book. [%clk 1:00:00]")).toBe(3600);
    expect(parseClock("no clock")).toBeNull();
    expect(parseClock(undefined)).toBeNull();
    const game = parsePgn("1. e4 {[%clk 0:09:58]} e5 2. Nf3 {[%clk 0:09:40]} *");
    expect(game.moves.map((m) => m.clock)).toEqual([598, null, 580]);
  });

  it("reads the time control", () => {
    expect(parseTimeControl("600")).toEqual({ base: 600, inc: 0 });
    expect(parseTimeControl("180+2")).toEqual({ base: 180, inc: 2 });
    expect(parseTimeControl("1/86400")).toBeNull();
    expect(parseTimeControl(undefined)).toBeNull();
  });
});

describe("areas", () => {
  it("knows an endgame from the pieces left", () => {
    expect(isEndgame("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")).toBe(false);
    expect(isEndgame("4k3/pppp4/8/8/8/8/PPPP4/R3K2R w - - 0 1")).toBe(true);
  });

  it("turns a score into a grade", () => {
    expect(gradeFor(99)).toBe("great");
    expect(gradeFor(80)).toBe("excellent");
    expect(gradeFor(10)).toBe("blunder");
  });

  it("grades both players, and leaves Time empty without clocks", () => {
    const game = load("game-two");
    const s = summarize(game.moves, game.headers);
    for (const p of [s.w, s.b]) {
      expect(p.areas.opening.grade).not.toBeNull();
      expect(p.areas.tactics.grade).not.toBeNull();
      expect(p.areas.time.grade).toBeNull();
    }
  });

  it("has nothing to grade in an endgame that never happened", () => {
    const game = load("opera-game");
    const short = game.moves.slice(0, 8);
    expect(gradeAreas(short, "w").endgame.grade).toBeNull();
    expect(gradeAreas(short, "w").time.grade).toBeNull();
  });

  it("grades Time when the clocks are there, and marks down hurried mistakes", () => {
    const calm = load("game-two");
    calm.moves.forEach((m, i) => (m.clock = 600 - (Math.floor(i / 2) + 1) * 10));
    const calmScore = gradeAreas(calm.moves, "w", "600").time;
    expect(calmScore.grade).not.toBeNull();

    // Same moves, but every bad move of White is now played instantly.
    let left = 600;
    calm.moves.forEach((m) => {
      if (m.color !== "w") return;
      const bad = ["inaccuracy", "mistake", "miss", "blunder"].includes(m.classification ?? "");
      left -= bad ? 0 : 15;
      m.clock = left;
    });
    expect(gradeAreas(calm.moves, "w", "600").time.score).toBeLessThan(calmScore.score);
  });
});

describe("clock times in an exported PGN", () => {
  it("are kept, so the Time grade survives export and import", () => {
    const game = parsePgn("1. e4 {[%clk 0:09:58.3]} e5 {[%clk 0:09:05]} *");
    const again = parsePgn(exportAnnotatedPgn(game, []));
    expect(again.moves.map((m) => m.clock)).toEqual(game.moves.map((m) => m.clock));
  });
});
