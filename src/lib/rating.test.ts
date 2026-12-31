import { describe, expect, it } from "vitest";
import {
  FULL_RATED_MOVES,
  MIN_RATED_MOVES,
  estimateRating,
  gameAccuracy,
  moveAccuracy,
  ratingFromAccuracy,
} from "./rating";

describe("moveAccuracy", () => {
  it("is full for a move that gives nothing away and never leaves 0..100", () => {
    expect(moveAccuracy(0)).toBeGreaterThan(99.9);
    expect(moveAccuracy(10)).toBeLessThan(moveAccuracy(5));
    expect(moveAccuracy(1000)).toBe(0);
    expect(moveAccuracy(-5)).toBeLessThanOrEqual(100);
  });

  it("also counts centipawns lost, up to a limit", () => {
    expect(moveAccuracy(2, 300)).toBeLessThan(moveAccuracy(2));
    expect(moveAccuracy(2, 5000)).toBe(moveAccuracy(2, 500));
  });
});

describe("gameAccuracy", () => {
  it("handles empty and perfect games", () => {
    expect(gameAccuracy([])).toBe(0);
    expect(gameAccuracy([100, 100, 100])).toBeCloseTo(100, 5);
  });

  it("lets a bad move weigh more than in a plain average, but not without limit", () => {
    expect(gameAccuracy([100, 100, 40])).toBeLessThan(80);
    expect(gameAccuracy([100, 100, 0])).toBe(gameAccuracy([100, 100, 30]));
  });
});

describe("ratingFromAccuracy", () => {
  it("grows with accuracy and stays inside its limits", () => {
    expect(ratingFromAccuracy(0)).toBe(100);
    expect(ratingFromAccuracy(100)).toBe(2900);
    for (let a = 31; a <= 100; a++) {
      expect(ratingFromAccuracy(a)).toBeGreaterThan(ratingFromAccuracy(a - 1));
    }
  });
});

describe("estimateRating", () => {
  it("gives no estimate for too few moves", () => {
    expect(estimateRating(90, MIN_RATED_MOVES - 1)).toBe(0);
    expect(estimateRating(90, MIN_RATED_MOVES)).toBeGreaterThan(0);
  });

  it("starts from the rating in the PGN and moves with the accuracy", () => {
    expect(estimateRating(70, 30, 900)).toBe(900);
    expect(estimateRating(80, 30, 900)).toBeGreaterThan(900);
    expect(estimateRating(60, 30, 900)).toBeLessThan(900);
  });

  it("expects more accuracy from strong players", () => {
    expect(estimateRating(80, 30, 2400)).toBeLessThan(2400);
    expect(estimateRating(92, 30, 2400)).toBeGreaterThan(2400);
  });

  it("leans towards the starting point after a very short game", () => {
    const short = estimateRating(95, FULL_RATED_MOVES / 2, 800);
    expect(short).toBeGreaterThan(800);
    expect(short).toBeLessThan(estimateRating(95, FULL_RATED_MOVES, 800));
  });

  it("is rounded to tens and never absurd", () => {
    expect(estimateRating(30, 40, 200)).toBe(100);
    expect(estimateRating(100, 40, 3200)).toBeLessThanOrEqual(3200);
    expect(estimateRating(77.7, 40) % 10).toBe(0);
  });
});
