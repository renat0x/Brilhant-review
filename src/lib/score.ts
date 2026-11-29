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

/** White's winning chances in percent (0-100), logistic model. */
export function whiteWinPct(s: Score): number {
  const cp = scoreToCp(s);
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

/** Winning chances of the given side, in percent. */
export function winPctFor(s: Score, color: Color): number {
  const w = whiteWinPct(s);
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
