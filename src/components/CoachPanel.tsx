import { COACH_INTRO, COACH_NAME } from "../lib/coach";
import { formatSigned } from "../lib/score";
import type { Classification, Score } from "../lib/types";
import { CLASS_LABEL } from "../lib/types";
import ClassBadge from "./ClassBadge";
import CoachAvatar from "./CoachAvatar";

export interface CoachMove {
  san: string;
  classification: Classification | null;
  comment: string;
}

interface Props {
  move: CoachMove | null; // null at the start position
  score: Score | null;
  note: string | null; // replaces the comment (for example after "Retry")
  thinking: boolean; // the engine is still looking at an explored move
  canRetry: boolean;
  onRetry: () => void;
  bestOn: boolean;
  canBest: boolean;
  onBest: () => void;
  detailOn: boolean;
  canDetail: boolean;
  onDetail: () => void;
}

/** The coach's speech bubble, in the style of Chess.com's Game Review. */
export default function CoachPanel({
  move,
  score,
  note,
  thinking,
  canRetry,
  onRetry,
  bestOn,
  canBest,
  onBest,
  detailOn,
  canDetail,
  onDetail,
}: Props) {
  const c = move?.classification ?? null;
  const text =
    note ?? (thinking ? "Let me take a look at that move..." : (move?.comment ?? COACH_INTRO));

  return (
    <section className="panel coach" aria-live="polite">
      <div className="coach-row">
        <div className="coach-who">
          <CoachAvatar />
          <span className="coach-name">{COACH_NAME}</span>
          <button
            type="button"
            className={`star-btn ${detailOn ? "on" : ""}`}
            aria-pressed={detailOn}
            aria-label="Detailed explanation"
            title="Detailed explanation of this move"
            disabled={!canDetail}
            onClick={onDetail}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <polygon points="12,3.2 14.9,9.1 21.4,10 16.7,14.6 17.8,21 12,18 6.2,21 7.3,14.6 2.6,10 9.1,9.1" />
            </svg>
          </button>
        </div>
        <div className="coach-bubble">
          {move && !note && (
            <div className="coach-title">
              {c && !thinking && <ClassBadge type={c} />}
              <strong>{move.san}</strong>
              {c && !thinking && <span className="coach-label">{CLASS_LABEL[c]}</span>}
              {score && !thinking && <span className="coach-eval">{formatSigned(score)}</span>}
            </div>
          )}
          <p className="coach-text">{text}</p>
        </div>
      </div>

      <div className="coach-actions">
        {canRetry && (
          <button type="button" onClick={onRetry}>
            Retry
          </button>
        )}
        <button
          type="button"
          aria-pressed={bestOn}
          className={bestOn ? "on" : ""}
          disabled={!canBest}
          onClick={onBest}
        >
          Best move
        </button>
      </div>
    </section>
  );
}
