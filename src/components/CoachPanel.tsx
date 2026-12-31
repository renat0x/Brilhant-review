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

/** Ollie's demonstration: what is playing, and the controls for it. */
export interface DemoControls {
  title: string; // the chapter, e.g. "The move played: Nf6"
  progress: string; // e.g. "3 / 9"
  playing: boolean;
  atEnd: boolean; // the last step of the last chapter is on screen
  canBack: boolean;
  onToggle: () => void;
  onBack: () => void;
  onNext: () => void;
  onClose: () => void;
  slow: boolean;
  onSpeed: () => void;
  /** Set while "Best" is being shown: the buttons under the bubble are different. */
  best: { onExplain: () => void; onReplay: () => void } | null;
}

/** A second line in the bubble that points at the board. */
export interface CoachRemark {
  text: string;
  threat: boolean;
}

interface Props {
  move: CoachMove | null; // null at the start position
  score: Score | null;
  note: string | null; // replaces the comment (for example after "Retry")
  thinking: boolean; // the engine is still looking at an explored move
  remark: CoachRemark | null;
  canRetry: boolean;
  onRetry: () => void;
  canBest: boolean;
  bestHint: string;
  onBest: () => void;
  threatOn: boolean;
  canThreat: boolean;
  threatHint: string;
  onThreat: () => void;
  detailOn: boolean;
  canDetail: boolean;
  onDetail: () => void;
  canExplain: boolean;
  onExplain: () => void;
  demo: DemoControls | null; // while Ollie is explaining
}

/** The coach's speech bubble, in the style of Chess.com's Game Review. */
export default function CoachPanel({
  move,
  score,
  note,
  thinking,
  remark,
  canRetry,
  onRetry,
  canBest,
  bestHint,
  onBest,
  threatOn,
  canThreat,
  threatHint,
  onThreat,
  detailOn,
  canDetail,
  onDetail,
  canExplain,
  onExplain,
  demo,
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
          {demo && (
            <div className="coach-title">
              <strong>{demo.title}</strong>
              <span className="coach-eval">{demo.progress}</span>
            </div>
          )}
          {!demo && move && !note && (
            <div className="coach-title">
              {c && !thinking && <ClassBadge type={c} />}
              <strong>{move.san}</strong>
              {c && !thinking && <span className="coach-label">{CLASS_LABEL[c]}</span>}
              {score && !thinking && <span className="coach-eval">{formatSigned(score)}</span>}
            </div>
          )}
          <p className="coach-text">{text}</p>
          {remark && !demo && (
            <p className={`coach-remark${remark.threat ? " threat" : ""}`}>{remark.text}</p>
          )}
        </div>
      </div>

      {demo?.best ? (
        <div className="coach-actions demo-actions">
          <button type="button" className="primary" onClick={demo.onClose} title="Esc">
            Back to game
          </button>
          <button type="button" onClick={demo.best.onExplain}>
            Explain
          </button>
          <button type="button" onClick={demo.best.onReplay}>
            Replay
          </button>
        </div>
      ) : demo ? (
        <div className="coach-actions demo-actions">
          <button
            type="button"
            disabled={!demo.canBack}
            onClick={demo.onBack}
            title="Previous step (←)"
          >
            Back
          </button>
          <button
            type="button"
            className="primary"
            onClick={demo.onToggle}
            title="Pause or play (Space)"
          >
            {demo.playing ? "Pause" : demo.atEnd ? "Replay" : "Play"}
          </button>
          <button type="button" disabled={demo.atEnd} onClick={demo.onNext} title="Next step (→)">
            Next
          </button>
          <button type="button" onClick={demo.onClose} title="Stop the demonstration (Esc)">
            Close
          </button>
          <button type="button" onClick={demo.onSpeed} title="How fast the demonstration plays">
            {demo.slow ? "Speed: slow" : "Speed: normal"}
          </button>
        </div>
      ) : (
        <div className="coach-actions">
          {canRetry && (
            <button type="button" onClick={onRetry}>
              Retry
            </button>
          )}
          <button type="button" disabled={!canBest} onClick={onBest} title={bestHint}>
            Best
          </button>
          <button
            type="button"
            disabled={!canExplain}
            onClick={onExplain}
            title="Ollie plays the engine's idea on the board, step by step"
          >
            Explain
          </button>
          <button
            type="button"
            aria-pressed={threatOn}
            className={threatOn ? "on" : ""}
            disabled={!canThreat}
            onClick={onThreat}
            title={threatHint}
          >
            Show threat
          </button>
        </div>
      )}
    </section>
  );
}
