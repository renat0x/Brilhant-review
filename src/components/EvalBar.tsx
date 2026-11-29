import { barWhitePercent, formatScore } from "../lib/score";
import type { Score } from "../lib/types";

interface Props {
  score: Score | null;
  flipped: boolean;
}

/**
 * Vertical advantage bar. White is at the bottom unless the board is flipped.
 * The number sits at the end of the leading side: at the base when White leads
 * and at the top when Black leads (the other way round when the board is flipped).
 */
export default function EvalBar({ score, flipped }: Props) {
  const white = barWhitePercent(score);
  const whiteLeads = white >= 50;
  const label = score ? formatScore(score) : "";

  const blackPart = (
    <div className="eval-part eval-black" style={{ height: `${100 - white}%` }}>
      {score && !whiteLeads && <span className="eval-label eval-label-light">{label}</span>}
    </div>
  );
  const whitePart = (
    <div className="eval-part eval-white" style={{ height: `${white}%` }}>
      {score && whiteLeads && <span className="eval-label eval-label-dark">{label}</span>}
    </div>
  );

  return (
    <div
      className={`eval-bar ${flipped ? "eval-bar-flipped" : ""}`}
      role="img"
      aria-label={score ? `Evaluation ${label}` : "No evaluation yet"}
    >
      {flipped ? (
        <>
          {whitePart}
          {blackPart}
        </>
      ) : (
        <>
          {blackPart}
          {whitePart}
        </>
      )}
    </div>
  );
}
