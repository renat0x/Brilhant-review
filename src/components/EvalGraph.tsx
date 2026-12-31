import { useRef } from "react";
import type { PointerEvent } from "react";
import { numberedMoves } from "../lib/explore";
import { barWhitePercent, formatSigned } from "../lib/score";
import { CLASS_LABEL } from "../lib/types";
import type { Classification, MoveInfo, PositionEval } from "../lib/types";

/** Moves worth a dot on the graph. */
const NOTABLE: Classification[] = [
  "brilliant",
  "great",
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
];
const WIDTH = 1000;

interface Props {
  evals: PositionEval[]; // one per position
  moves: MoveInfo[];
  ply: number;
  onSelect: (ply: number) => void;
}

/** Who was better, move by move: white area from below, dark area from above. */
export default function EvalGraph({ evals, moves, ply, onSelect }: Props) {
  const dragging = useRef(false);
  const last = evals.length - 1;
  if (last < 1) return null;

  // Heights in percent from the top: White's share of the advantage bar fills from the bottom.
  const tops = evals.map((e) => 100 - barWhitePercent(e.lines[0]?.score ?? null));
  const x = (i: number) => (i / last) * WIDTH;
  const area = `M0,100 ${tops.map((y, i) => `L${x(i).toFixed(1)},${y.toFixed(2)}`).join(" ")} L${WIDTH},100 Z`;

  const select = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const share = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
    const target = Math.round(share * last);
    if (target !== ply) onSelect(target);
  };

  const current = evals[ply]?.lines[0]?.score;
  const labels = numberedMoves(
    moves[0]?.fenBefore ?? "",
    moves.map((m) => m.san),
  );
  const description =
    ply === 0
      ? "Start position"
      : `${labels[ply - 1]}${current ? `, ${formatSigned(current)}` : ""}`;

  return (
    <div
      className="eval-graph"
      role="slider"
      tabIndex={0}
      aria-label="Game graph"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={ply}
      aria-valuetext={description}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        select(e);
      }}
      onPointerMove={(e) => dragging.current && select(e)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
    >
      <svg viewBox={`0 0 ${WIDTH} 100`} preserveAspectRatio="none" aria-hidden="true">
        <path d={area} className="graph-area" />
        <line x1="0" y1="50" x2={WIDTH} y2="50" className="graph-mid" />
      </svg>
      <div className="graph-now" style={{ left: `${(ply / last) * 100}%` }} />
      {moves.map((m, i) =>
        m.classification && NOTABLE.includes(m.classification) ? (
          <span
            key={i}
            className={`graph-dot dot-${m.classification}`}
            // Kept a little inside the edges, so a dot is never cut in half.
            style={{
              left: `${((i + 1) / last) * 100}%`,
              top: `${Math.max(7, Math.min(93, tops[i + 1]))}%`,
            }}
            title={`${labels[i]}: ${CLASS_LABEL[m.classification]}`}
          />
        ) : null,
      )}
    </div>
  );
}
