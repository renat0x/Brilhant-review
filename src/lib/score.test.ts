import { describe, expect, it } from "vitest";
import {
  DEFAULT_K,
  MATE_CP,
  barWhitePercent,
  cappedCpFor,
  formatScore,
  formatSigned,
  isCheckmateScore,
  kForElo,
  mateFor,
  mateLossFloor,
  whiteWinPct,
  winPctFor,
} from "./score";

const cp = (value: number) => ({ cp: value, mate: null });
const mate = (n: number) => ({ cp: 0, mate: n });

describe("whiteWinPct", () => {
  it("is 50% for an equal position", () => {
    expect(whiteWinPct(cp(0))).toBeCloseTo(50, 5);
  });

  it("grows with the score and stays between 0 and 100", () => {
    expect(whiteWinPct(cp(100))).toBeGreaterThan(whiteWinPct(cp(50)));
    expect(whiteWinPct(cp(MATE_CP))).toBeLessThanOrEqual(100);
    expect(whiteWinPct(cp(-MATE_CP))).toBeGreaterThanOrEqual(0);
  });

  it("is symmetric between White and Black", () => {
    expect(whiteWinPct(cp(200)) + whiteWinPct(cp(-200))).toBeCloseTo(100, 5);
  });

  it("treats a mate as a decided game", () => {
    expect(whiteWinPct(mate(3))).toBeGreaterThan(99);
    expect(whiteWinPct(mate(-3))).toBeLessThan(1);
  });
});

describe("winPctFor and cappedCpFor", () => {
  it("looks at the position from the side's point of view", () => {
    expect(winPctFor(cp(300), "w")).toBeGreaterThan(50);
    expect(winPctFor(cp(300), "b")).toBeLessThan(50);
    expect(cappedCpFor(cp(300), "b")).toBe(-300);
  });

  it("caps huge scores at 1000 centipawns", () => {
    expect(cappedCpFor(mate(2), "w")).toBe(1000);
    expect(cappedCpFor(cp(-5000), "w")).toBe(-1000);
  });
});

describe("barWhitePercent (centipawns to advantage bar)", () => {
  it("is half and half without an evaluation or at 0.00", () => {
    expect(barWhitePercent(null)).toBe(50);
    expect(barWhitePercent(cp(0))).toBeCloseTo(50, 5);
  });

  it("moves toward the side that is better", () => {
    expect(barWhitePercent(cp(150))).toBeGreaterThan(50);
    expect(barWhitePercent(cp(-150))).toBeLessThan(50);
  });

  it("never fills the whole bar without a forced mate", () => {
    expect(barWhitePercent(cp(3000))).toBe(98);
    expect(barWhitePercent(cp(-3000))).toBe(2);
  });

  it("fills the whole bar for a mate or a finished game", () => {
    expect(barWhitePercent(mate(4))).toBe(100);
    expect(barWhitePercent(mate(-1))).toBe(0);
    expect(barWhitePercent(cp(MATE_CP))).toBe(100);
    expect(barWhitePercent(cp(-MATE_CP))).toBe(0);
  });
});

describe("score text", () => {
  it("shows the bar label without a sign", () => {
    expect(formatScore(cp(-123))).toBe("1.2");
    expect(formatScore(mate(-3))).toBe("M3");
    expect(formatScore(cp(MATE_CP))).toBe("#");
  });

  it("shows signed scores for the move panel", () => {
    expect(formatSigned(cp(40))).toBe("+0.40");
    expect(formatSigned(cp(-120))).toBe("-1.20");
    expect(formatSigned(cp(0))).toBe("0.00");
    expect(formatSigned(mate(3))).toBe("M3");
    expect(formatSigned(mate(-2))).toBe("-M2");
  });
});

describe("mate helpers", () => {
  it("reads mate distance from the mover's point of view", () => {
    expect(mateFor({ cp: 0, mate: 3 }, "w")).toBe(3);
    expect(mateFor({ cp: 0, mate: 3 }, "b")).toBe(-3);
    expect(mateFor({ cp: 0, mate: -2 }, "b")).toBe(2);
    expect(mateFor({ cp: 120, mate: null }, "w")).toBeNull();
  });

  it("recognizes a finished game won by checkmate", () => {
    expect(isCheckmateScore({ cp: 10000, mate: null })).toBe(true);
    expect(isCheckmateScore({ cp: 900, mate: null })).toBe(false);
    expect(isCheckmateScore({ cp: 0, mate: 2 })).toBe(false);
  });

  it("sets a minimum loss for a missed forced mate", () => {
    const mate = { cp: 0, mate: 3 };
    expect(mateLossFloor(mate, { cp: 900, mate: null }, "w", 97)).toBe(6);
    expect(mateLossFloor(mate, { cp: 300, mate: null }, "w", 80)).toBe(12);
    expect(mateLossFloor(mate, { cp: 0, mate: null }, "w", 50)).toBe(22);
  });

  it("sets a big minimum loss for walking into a mate", () => {
    expect(mateLossFloor({ cp: 200, mate: null }, { cp: 0, mate: -2 }, "w", 0)).toBe(25);
    expect(mateLossFloor({ cp: 0, mate: 2 }, { cp: 0, mate: -2 }, "w", 0)).toBe(25);
  });

  it("does not punish keeping a mate, delivering mate, or an already lost game", () => {
    expect(mateLossFloor({ cp: 0, mate: 3 }, { cp: 0, mate: 2 }, "w", 100)).toBe(0);
    expect(mateLossFloor({ cp: 0, mate: 1 }, { cp: 10000, mate: null }, "w", 100)).toBe(0);
    expect(mateLossFloor({ cp: 0, mate: -3 }, { cp: 0, mate: -2 }, "w", 0)).toBe(0);
    expect(mateLossFloor({ cp: 100, mate: null }, { cp: 50, mate: null }, "w", 55)).toBe(0);
  });
});

describe("kForElo", () => {
  it("uses the default curve when the rating is unknown", () => {
    expect(kForElo(undefined)).toBe(DEFAULT_K);
    expect(kForElo(Number.NaN)).toBe(DEFAULT_K);
  });

  it("makes the curve flatter for weaker players, never steeper than the default", () => {
    expect(kForElo(400)).toBeLessThan(kForElo(1200));
    expect(kForElo(1200)).toBeLessThan(kForElo(2300));
    expect(kForElo(2300)).toBe(DEFAULT_K);
    expect(kForElo(3000)).toBe(DEFAULT_K);
    expect(kForElo(100)).toBe(kForElo(400));
  });

  it("gives a weaker player lower winning chances for the same advantage", () => {
    expect(winPctFor(cp(300), "w", 400)).toBeLessThan(winPctFor(cp(300), "w", 2000));
    expect(winPctFor(cp(300), "b", 400)).toBeGreaterThan(winPctFor(cp(300), "b", 2000));
  });
});

describe("mateLossFloor when already lost", () => {
  it("is smaller for a move that walks into mate in a position that was already lost", () => {
    const lost = mateLossFloor(cp(-900), mate(-3), "w", 0, 3);
    const notLost = mateLossFloor(cp(0), mate(-3), "w", 0, 50);
    expect(lost).toBeLessThan(notLost);
    expect(notLost).toBeGreaterThanOrEqual(20);
  });
});
