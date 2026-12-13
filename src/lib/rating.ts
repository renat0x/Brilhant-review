/*
 * Game accuracy and estimated rating. Pure functions (no chess library), so they are easy to test.
 *
 * Game accuracy follows the method Lichess describes publicly: a volatility-weighted mean of the
 * per-move accuracies, averaged with their harmonic mean. The window size and the weight limits
 * below are an approximation of that description, not a copy of Chess.com's (unpublished) CAPS2.
 *
 * The estimated rating is OUR OWN heuristic. It is only roughly calibrated on one reference game
 * and it is not Chess.com's Game Rating.
 */

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

function stdDev(values: number[]): number {
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
}

/**
 * One weight per move. `winSeries[i]` is White's winning chances (%) in position i, so the
 * series has one more entry than there are moves. Moves played in sharp, swinging positions
 * get a bigger weight than moves played in quiet ones.
 */
export function volatilityWeights(winSeries: number[]): number[] {
  const moves = winSeries.length - 1;
  if (moves <= 0) return [];
  const size = clamp(Math.floor(moves / 10), 2, 8);

  const windows: number[][] = [];
  for (let i = 0; i < size - 2; i++) windows.push(winSeries.slice(0, size));
  for (let i = 0; i + size <= winSeries.length; i++) windows.push(winSeries.slice(i, i + size));

  return windows.slice(0, moves).map((w) => clamp(stdDev(w), 0.5, 12));
}

/** Game accuracy (0-100): average of the weighted mean and the harmonic mean of move accuracies. */
export function gameAccuracy(accuracies: number[], weights?: number[]): number {
  if (accuracies.length === 0) return 0;
  const w = weights && weights.length === accuracies.length ? weights : accuracies.map(() => 1);
  const totalWeight = w.reduce((s, x) => s + x, 0);
  const weighted = accuracies.reduce((s, a, i) => s + a * w[i], 0) / totalWeight;
  const harmonic = accuracies.length / accuracies.reduce((s, a) => s + 1 / Math.max(a, 0.5), 0);
  return (weighted + harmonic) / 2;
}

/** Fewer rated moves than this: no estimate is shown. */
export const MIN_RATED_MOVES = 3;
/** Fewer rated moves than this: the estimate is marked as low confidence. */
export const CONFIDENT_RATED_MOVES = 10;

const TOP_RATING = 3200;
const SLOPE = 0.139; // per percentage point of winning chances lost, on average

/** Rating that matches an average loss of winning chances per move (percentage points). */
export function ratingFromLoss(avgLoss: number): number {
  const raw = TOP_RATING * Math.exp(-SLOPE * Math.max(0, avgLoss));
  return clamp(Math.round(raw / 10) * 10, 100, TOP_RATING);
}

export interface RatedMove {
  winLoss: number; // winning chances lost by the move (percentage points)
  winBefore: number; // mover's winning chances before the move (%)
  book: boolean;
  forced: boolean;
  bad: boolean; // inaccuracy, mistake or blunder
}

/**
 * The losses that count for the rating. Book moves and forced moves say nothing about skill,
 * and neither do quiet moves in positions that were already decided. A bad move always counts,
 * so throwing away a won game is not ignored.
 */
export function ratedLosses(moves: RatedMove[]): number[] {
  return moves
    .filter((m) => {
      if (m.book || m.forced) return false;
      const decided = m.winBefore >= 95 || m.winBefore <= 5;
      return !decided || m.bad;
    })
    .map((m) => m.winLoss);
}

export interface RatingEstimate {
  rating: number;
  low: number;
  high: number;
  moves: number; // how many moves the estimate is based on
}

/**
 * How many rated moves the player's known rating is "worth" when it is blended with the
 * performance in this one game. A single game says little, so the estimate stays near the
 * known rating unless the game was long and clearly different.
 */
export const PRIOR_WEIGHT_MOVES = 18;

/** Pulls a performance rating towards the player's known rating, more so for fewer moves. */
export function blendWithPrior(performance: number, prior: number, moves: number): number {
  const w = moves / (moves + PRIOR_WEIGHT_MOVES);
  return clamp(Math.round((prior + w * (performance - prior)) / 10) * 10, 100, TOP_RATING);
}

/**
 * Estimated rating with an 80% range that gets wider when there are few moves.
 * With `knownRating` (from the PGN) the estimate is blended with it, see `blendWithPrior`.
 */
export function estimateRating(losses: number[], knownRating?: number): RatingEstimate {
  const n = losses.length;
  if (n < MIN_RATED_MOVES) return { rating: 0, low: 0, high: 0, moves: n };

  const mean = losses.reduce((s, v) => s + v, 0) / n;
  const variance = losses.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1);
  const se = Math.max(Math.sqrt(variance / n), 0.5);
  const z = 1.28;

  const rating = ratingFromLoss(mean);
  const low = ratingFromLoss(mean + z * se);
  const high = ratingFromLoss(mean - z * se);
  if (knownRating === undefined) return { rating, low, high, moves: n };
  return {
    rating: blendWithPrior(rating, knownRating, n),
    low: blendWithPrior(low, knownRating, n),
    high: blendWithPrior(high, knownRating, n),
    moves: n,
  };
}
