/*
 * Game accuracy and estimated rating. Pure functions (no chess library), so they are easy to test.
 *
 * Both formulas are OUR OWN. Chess.com does not publish CAPS2 or its Game Rating, so the
 * constants below were fitted on three real games with their Game Review numbers (six players):
 * accuracy came within 3 points, and the rating within 100 points for five of the six players
 * (270 for the sixth). Three games are a small sample: expect larger differences elsewhere.
 */

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** How fast the accuracy of one move falls with what it gives away. */
const ACCURACY_DECAY = 0.09;
/** Every 100 centipawns given away count like this many points of winning chances. */
const CP_WEIGHT = 0.5;
const CP_CAP = 500;
/** One terrible move cannot pull the game accuracy down more than a move this accurate. */
const ACCURACY_FLOOR = 30;

/**
 * Accuracy (0-100) of one move, from the winning chances it lost (percentage points) and the
 * centipawns it lost. The centipawns matter in lost or won positions, where the winning
 * chances hardly move even when a move drops a lot of material.
 */
export function moveAccuracy(winLoss: number, cpLoss = 0): number {
  const loss = Math.max(0, winLoss) + (CP_WEIGHT * clamp(cpLoss, 0, CP_CAP)) / 100;
  return clamp(103.1668 * Math.exp(-ACCURACY_DECAY * loss) - 3.1669, 0, 100);
}

/** Game accuracy (0-100): the harmonic mean of the move accuracies, so bad moves weigh more. */
export function gameAccuracy(accuracies: number[]): number {
  if (accuracies.length === 0) return 0;
  return accuracies.length / accuracies.reduce((s, a) => s + 1 / Math.max(a, ACCURACY_FLOOR), 0);
}

/** Fewer rated moves than this: no estimate is shown. */
export const MIN_RATED_MOVES = 3;
/** Fewer rated moves than this: the estimate leans towards the starting point. */
export const FULL_RATED_MOVES = 10;

const MIN_RATING = 100;
const TOP_RATING = 3200;
/** Rating points for each point of accuracy above what is usual for the player's rating. */
const POINTS_PER_ACCURACY = 43;
const USUAL_ACCURACY = 70;
/** Above this rating, players are expected to be more accurate. */
const STRONG_FROM = 900;
const EXTRA_ACCURACY_PER_POINT = 0.011;
/** Where a short game without a known rating leans to. */
const UNKNOWN_BASE = 1000;

/** Accuracy -> rating, used when the PGN does not give the player's rating. */
const CURVE: ReadonlyArray<readonly [number, number]> = [
  [30, 100],
  [55, 600],
  [65, 1000],
  [75, 1400],
  [85, 1900],
  [90, 2200],
  [95, 2600],
  [100, 2900],
];

export function ratingFromAccuracy(accuracy: number): number {
  const a = clamp(accuracy, CURVE[0][0], CURVE[CURVE.length - 1][0]);
  let i = 1;
  while (a > CURVE[i][0]) i++;
  const [x0, y0] = CURVE[i - 1];
  const [x1, y1] = CURVE[i];
  return y0 + ((a - x0) / (x1 - x0)) * (y1 - y0);
}

/**
 * Estimated rating of the play in this game. `ratedMoves` counts the moves the player really
 * chose (not book, not forced). With the rating from the PGN, the estimate starts from it and
 * moves up or down with how accurate the game was for a player of that level.
 * Returns 0 when there are too few moves.
 */
export function estimateRating(accuracy: number, ratedMoves: number, knownRating?: number): number {
  if (ratedMoves < MIN_RATED_MOVES) return 0;

  let rating: number;
  if (knownRating === undefined) {
    rating = ratingFromAccuracy(accuracy);
  } else {
    const usual =
      USUAL_ACCURACY + EXTRA_ACCURACY_PER_POINT * Math.max(0, knownRating - STRONG_FROM);
    rating = knownRating + POINTS_PER_ACCURACY * (accuracy - usual);
  }

  const base = knownRating ?? UNKNOWN_BASE;
  const trust = Math.min(1, ratedMoves / FULL_RATED_MOVES);
  rating = base + trust * (rating - base);
  return clamp(Math.round(rating / 10) * 10, MIN_RATING, TOP_RATING);
}
