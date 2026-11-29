import { useMemo } from "react";
import { formatSigned } from "../lib/score";
import type { EngineLine } from "../lib/types";
import { variationMoves } from "../lib/variation";

interface Props {
  fen: string;
  lines: EngineLine[] | null; // null while the position is being evaluated
  /** Click on a move of a line: play that line up to the move (count moves). */
  onPlay: (uciMoves: string[]) => void;
}

/** The engine's best lines for the position on the board, below the board. */
export default function VariantPanel({ fen, lines, onPlay }: Props) {
  const rows = useMemo(
    () =>
      (lines ?? []).slice(0, 2).map((l) => ({
        score: formatSigned(l.score),
        positive: l.score.mate !== null ? l.score.mate > 0 : l.score.cp >= 0,
        moves: variationMoves(fen, l.pv, 8),
      })),
    [fen, lines],
  );

  return (
    <section className="variants" aria-label="Engine lines">
      {lines === null ? (
        <p className="variant-empty">Analyzing...</p>
      ) : rows.length === 0 || rows[0].moves.length === 0 ? (
        <p className="variant-empty">No engine line for this position.</p>
      ) : (
        rows.map((r, i) => (
          <div className="variant-row" key={i}>
            <span className={`variant-score ${r.positive ? "plus" : "minus"}`}>{r.score}</span>
            <span className="variant-moves">
              {r.moves.map((m, k) => (
                <button
                  type="button"
                  className="variant-move"
                  key={k}
                  title="Play this line on the board"
                  onClick={() => onPlay(r.moves.slice(0, k + 1).map((x) => x.uci))}
                >
                  {m.label}
                </button>
              ))}
            </span>
          </div>
        ))
      )}
    </section>
  );
}
