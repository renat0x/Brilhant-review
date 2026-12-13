import { describe, expect, it } from "vitest";
import {
  CONFIDENT_RATED_MOVES,
  PRIOR_WEIGHT_MOVES,
  blendWithPrior,
  MIN_RATED_MOVES,
  estimateRating,
  gameAccuracy,
  ratedLosses,
  ratingFromLoss,
  volatilityWeights,
} from "./rating";
import type { RatedMove } from "./rating";

const move = (over: Partial<RatedMove> = {}): RatedMove => ({
  winLoss: 3,
  winBefore: 50,
  book: false,
  forced: false,
  bad: false,
  ...over,
});

describe("volatilityWeights", () => {
  it("gives one weight per move, between 0.5 and 12", () => {
    for (const moves of [1, 2, 5, 20, 80]) {
      const series = Array.from({ length: moves + 1 }, (_, i) => 50 + 40 * Math.sin(i));
      const w = volatilityWeights(series);
      expect(w).toHaveLength(moves);
      w.forEach((x) => {
        expect(x).toBeGreaterThanOrEqual(0.5);
        expect(x).toBeLessThanOrEqual(12);
      });
    }
  });

  it("weights swinging positions more than quiet ones", () => {
    const quiet = Array.from({ length: 41 }, () => 50);
    const sharp = Array.from({ length: 41 }, (_, i) => (i % 2 === 0 ? 20 : 80));
    expect(volatilityWeights(sharp)[10]).toBeGreaterThan(volatilityWeights(quiet)[10]);
  });

  it("returns nothing when there are no moves", () => {
    expect(volatilityWeights([50])).toEqual([]);
    expect(volatilityWeights([])).toEqual([]);
  });
});

describe("gameAccuracy", () => {
  it("is 100 for perfect play and 0 for no moves", () => {
    expect(gameAccuracy([100, 100, 100])).toBeCloseTo(100, 5);
    expect(gameAccuracy([])).toBe(0);
  });

  it("is hurt more by one blunder than a plain average would be", () => {
    const accs = [100, 100, 100, 100, 5];
    const plain = accs.reduce((s, a) => s + a, 0) / accs.length;
    expect(gameAccuracy(accs)).toBeLessThan(plain);
  });

  it("lets a heavily weighted move count for more", () => {
    const accs = [100, 20];
    expect(gameAccuracy(accs, [1, 10])).toBeLessThan(gameAccuracy(accs, [10, 1]));
  });

  it("ignores weights of the wrong length", () => {
    expect(gameAccuracy([90, 80], [1])).toBeCloseTo(gameAccuracy([90, 80]), 8);
  });
});

describe("ratingFromLoss", () => {
  it("falls as the average loss grows and stays inside 100-3200", () => {
    expect(ratingFromLoss(0)).toBe(3200);
    expect(ratingFromLoss(2)).toBeGreaterThan(ratingFromLoss(5));
    expect(ratingFromLoss(5)).toBeGreaterThan(ratingFromLoss(12));
    expect(ratingFromLoss(500)).toBe(100);
    expect(ratingFromLoss(-4)).toBe(3200);
  });
});

describe("ratedLosses", () => {
  it("leaves out book moves and forced moves", () => {
    const losses = ratedLosses([
      move({ book: true, winLoss: 0 }),
      move({ forced: true, winLoss: 0 }),
      move({ winLoss: 4 }),
    ]);
    expect(losses).toEqual([4]);
  });

  it("leaves out quiet moves in decided positions but keeps bad ones", () => {
    const losses = ratedLosses([
      move({ winBefore: 99, winLoss: 1 }),
      move({ winBefore: 2, winLoss: 1 }),
      move({ winBefore: 99, winLoss: 40, bad: true }),
    ]);
    expect(losses).toEqual([40]);
  });
});

describe("estimateRating", () => {
  it("gives no estimate with too few moves", () => {
    const e = estimateRating([2, 3]);
    expect(e.moves).toBe(2);
    expect(e.rating).toBe(0);
    expect(MIN_RATED_MOVES).toBe(3);
  });

  it("keeps the rating inside its own range", () => {
    const e = estimateRating([1, 8, 2, 15, 3, 4, 0, 6, 2, 9, 5, 1]);
    expect(e.low).toBeLessThanOrEqual(e.rating);
    expect(e.rating).toBeLessThanOrEqual(e.high);
  });

  it("gives a wider range with fewer moves", () => {
    const few = estimateRating([2, 9, 4, 6]);
    const many = estimateRating(Array.from({ length: 40 }, (_, i) => [2, 9, 4, 6][i % 4]));
    expect(few.high - few.low).toBeGreaterThan(many.high - many.low);
    expect(CONFIDENT_RATED_MOVES).toBeGreaterThan(few.moves);
  });

  it("rates a cleaner game higher", () => {
    expect(estimateRating([1, 1, 2, 1, 0, 2]).rating).toBeGreaterThan(
      estimateRating([9, 12, 8, 15, 10, 7]).rating,
    );
  });
});

describe("blendWithPrior", () => {
  it("stays at the known rating when there are no moves, and moves to the performance with more", () => {
    expect(blendWithPrior(2000, 400, 0)).toBe(400);
    expect(blendWithPrior(2000, 400, 5)).toBeLessThan(blendWithPrior(2000, 400, 80));
    expect(blendWithPrior(2000, 400, 10000)).toBeGreaterThan(1900);
  });

  it("is halfway after PRIOR_WEIGHT_MOVES moves", () => {
    expect(blendWithPrior(1000, 600, PRIOR_WEIGHT_MOVES)).toBe(800);
  });

  it("never leaves the 100-3200 range", () => {
    expect(blendWithPrior(5000, 3000, 500)).toBeLessThanOrEqual(3200);
    expect(blendWithPrior(-500, 100, 500)).toBeGreaterThanOrEqual(100);
  });
});

describe("estimateRating with a known rating", () => {
  const losses = Array.from({ length: 20 }, () => 1);

  it("is pulled towards the known rating", () => {
    const free = estimateRating(losses);
    const blended = estimateRating(losses, 500);
    expect(blended.rating).toBeLessThan(free.rating);
    expect(blended.rating).toBeGreaterThan(500);
    expect(blended.low).toBeLessThanOrEqual(blended.rating);
    expect(blended.high).toBeGreaterThanOrEqual(blended.rating);
  });

  it("still shows no estimate for too few moves", () => {
    expect(estimateRating([1, 2], 500).rating).toBe(0);
  });
});
