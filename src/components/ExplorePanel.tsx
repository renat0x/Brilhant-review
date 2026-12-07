import { numberedMoves } from "../lib/explore";
import type { ExploreMove } from "../lib/types";
import ClassBadge from "./ClassBadge";

interface Props {
  baseFen: string; // position where the exploration started
  moves: ExploreMove[];
  busy: boolean; // the engine is evaluating the last move
  error: string | null;
  onUndo: () => void;
  onExit: () => void;
  onRetryEval: () => void;
}

/** The side line being tested, with the engine's verdict on each move. */
export default function ExplorePanel({
  baseFen,
  moves,
  busy,
  error,
  onUndo,
  onExit,
  onRetryEval,
}: Props) {
  const labels = numberedMoves(
    baseFen,
    moves.map((m) => m.san),
  );

  return (
    <section className="panel explore" aria-label="Play mode">
      <h2>Play mode</h2>
      <div className="explore-moves">
        {moves.map((m, i) => (
          <span className="explore-move" key={`${m.fenAfter}-${i}`}>
            {labels[i]}
            {m.classification && <ClassBadge type={m.classification} size="sm" />}
          </span>
        ))}
      </div>
      {moves.length === 0 && (
        <p className="hint">
          Move any piece to test a move. You play both sides, and Ollie rates every move.
        </p>
      )}
      {busy && <p className="hint">The engine is evaluating...</p>}
      {error && (
        <p className="error" role="alert">
          {error}{" "}
          <button type="button" className="link inline" onClick={onRetryEval}>
            Try again
          </button>
        </p>
      )}
      <div className="row">
        <button type="button" disabled={moves.length === 0} onClick={onUndo}>
          Undo move
        </button>
        <button type="button" className="primary" onClick={onExit}>
          Exit play mode
        </button>
      </div>
    </section>
  );
}
