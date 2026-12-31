import type { Color, Score } from "./types";

/** Centipawn value used for a forced mate or a finished game. */
export const MATE_CP = 10000;

/** Never let the bar disappear completely unless there is a forced mate. */
const BAR_MIN = 2;
const BAR_MAX = 98;

export function scoreToCp(s: Score): number {
  if (s.mate !== null) return s.mate > 0 ? MATE_CP : s.mate < 0 ? -MATE_CP : 0;
  return s.cp;
}

/** Steepness of the logistic curve for strong players (the Lichess model). */
export const DEFAULT_K = 0.00368208;

/** Ratings between these limits get a flatter curve; outside them the limit value is used. */
const LOW_ELO = 400;
const HIGH_ELO = 2300;
/** At LOW_ELO the curve is this share as steep as DEFAULT_K. */
export const LOW_ELO_FACTOR = 0.9;

/**
 * Steepness of the winning-chances curve for a player of the given rating. A small advantage
 * is worth less in the games of weaker players, because they often fail to use it. Chess.com
 * does the same (its Expected Points depend on the rating), but its curve is not published:
 * this one is our own approximation. Without a rating the default curve is used.
 */
export function kForElo(elo?: number): number {
  if (elo === undefined || !Number.isFinite(elo)) return DEFAULT_K;
  const t = Math.max(0, Math.min(1, (elo - LOW_ELO) / (HIGH_ELO - LOW_ELO)));
  return DEFAULT_K * (LOW_ELO_FACTOR + (1 - LOW_ELO_FACTOR) * t);
}

/** White's winning chances in percent (0-100), logistic model. */
export function whiteWinPct(s: Score, elo?: number): number {
  const cp = scoreToCp(s);
  return 50 + 50 * (2 / (1 + Math.exp(-kForElo(elo) * cp)) - 1);
}

/** Winning chances of the given side, in percent. `elo` is that side's rating, if known. */
export function winPctFor(s: Score, color: Color, elo?: number): number {
  const w = whiteWinPct(s, elo);
  return color === "w" ? w : 100 - w;
}

/** Centipawns from the given side's point of view, limited to +-1000. */
export function cappedCpFor(s: Score, color: Color): number {
  const cp = Math.max(-1000, Math.min(1000, scoreToCp(s)));
  return color === "w" ? cp : -cp;
}

/** Share of the advantage bar (0-100) that belongs to White. */
export function barWhitePercent(s: Score | null): number {
  if (s === null) return 50;
  if (s.mate !== null) return s.mate > 0 ? 100 : s.mate < 0 ? 0 : 50;
  if (s.cp >= MATE_CP) return 100;
  if (s.cp <= -MATE_CP) return 0;
  return Math.max(BAR_MIN, Math.min(BAR_MAX, whiteWinPct(s)));
}

/** Text for the advantage bar: "0.4", "M3" or "#". Always positive. */
export function formatScore(s: Score): string {
  if (s.mate !== null) return `M${Math.abs(s.mate)}`;
  if (Math.abs(s.cp) >= MATE_CP) return "#";
  return (Math.abs(s.cp) / 100).toFixed(1);
}

/** Signed text, e.g. "+0.40", "-1.20", "M3", "-M2". */
export function formatSigned(s: Score): string {
  if (s.mate !== null) return `${s.mate < 0 ? "-" : ""}M${Math.abs(s.mate)}`;
  if (Math.abs(s.cp) >= MATE_CP) return s.cp > 0 ? "+#" : "-#";
  const v = (s.cp / 100).toFixed(2);
  return s.cp > 0 ? `+${v}` : v;
}

/** True when the score is a finished game won by checkmate (the engine is not asked about it). */
export function isCheckmateScore(s: Score): boolean {
  return s.mate === null && Math.abs(s.cp) >= MATE_CP;
}

/** Mate distance from `color`'s point of view: >0 `color` mates, <0 `color` gets mated, else null. */
export function mateFor(s: Score, color: Color): number | null {
  if (s.mate === null || s.mate === 0) return null;
  return color === "w" ? s.mate : -s.mate;
}

/**
 * Minimum loss of winning chances (percentage points) for a move that throws away a forced mate
 * or walks into one. Without this, giving up a forced mate while still far ahead would look harmless,
 * because winning chances are already close to 100%.
 * `wBefore` and `wAfter` are the mover's winning chances before (with best play) and after the move.
 */
export function mateLossFloor(
  before: Score,
  after: Score,
  color: Color,
  wAfter: number,
  wBefore = 50,
): number {
  if (isCheckmateScore(after)) return 0; // the move itself delivers mate
  const mb = mateFor(before, color);
  const ma = mateFor(after, color);
  if (ma !== null && ma < 0 && (mb === null || mb > 0)) {
    // Already lost before the move: a mistake, not the move that threw the game away.
    return wBefore <= 20 ? 12 : 25;
  }
  if (mb !== null && mb > 0 && ma === null) {
    if (wAfter >= 90) return 6; // inaccuracy: mate missed, but still clearly winning
    if (wAfter >= 65) return 12; // mistake
    return 22; // blunder: the win is gone
  }
  return 0;
}
