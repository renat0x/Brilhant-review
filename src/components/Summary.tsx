import type { GameSummary, OpeningInfo } from "../lib/types";
import { CLASS_LABEL, CLASS_ORDER } from "../lib/types";
import { CONFIDENT_RATED_MOVES, MIN_RATED_MOVES } from "../lib/rating";
import ClassBadge from "./ClassBadge";

const RATING_NOTE =
  "A rough estimate from the average loss of winning chances, blended with the rating in the PGN when there is one. It is not a Chess.com rating.";

interface Props {
  summary: GameSummary;
  opening: OpeningInfo | null;
  whiteName: string;
  blackName: string;
  onReview: () => void;
}

export default function Summary({ summary, opening, whiteName, blackName, onReview }: Props) {
  const players = [
    { key: "w" as const, name: whiteName, data: summary.w },
    { key: "b" as const, name: blackName, data: summary.b },
  ];

  return (
    <section className="panel summary" aria-label="Game summary">
      <h2>Game summary</h2>
      {opening?.name && <p className="summary-opening">{opening.name}</p>}

      <table className="summary-table">
        <thead>
          <tr>
            <th scope="col">Move type</th>
            <th scope="col">White</th>
            <th scope="col">Black</th>
          </tr>
        </thead>
        <tbody>
          {CLASS_ORDER.map((c) => (
            <tr key={c}>
              <th scope="row">
                <ClassBadge type={c} size="sm" />
                <span>{CLASS_LABEL[c]}</span>
              </th>
              <td className={summary.w.counts[c] === 0 ? "zero" : ""}>{summary.w.counts[c]}</td>
              <td className={summary.b.counts[c] === 0 ? "zero" : ""}>{summary.b.counts[c]}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="players-stats">
        {players.map(({ key, name, data }) => (
          <div className="stat-card" key={key}>
            <div className="stat-name">
              <span className={`dot dot-${key}`} />
              <span className="truncate">{name}</span>
            </div>
            <div className="stat-row" title={RATING_NOTE}>
              <span>Estimated rating</span>
              <strong>{data.ratedMoves >= MIN_RATED_MOVES ? data.rating : "–"}</strong>
            </div>
            {data.ratedMoves >= MIN_RATED_MOVES && (
              <div className="stat-sub">
                {data.ratingLow}–{data.ratingHigh}
                {data.ratedMoves < CONFIDENT_RATED_MOVES && " · low confidence"}
              </div>
            )}
            <div className="stat-row">
              <span>Accuracy</span>
              <strong>{data.moves ? `${data.accuracy.toFixed(1)}%` : "–"}</strong>
            </div>
          </div>
        ))}
      </div>

      <p className="hint">The estimated rating is a rough guide, not a Chess.com rating.</p>

      <button type="button" className="primary full" onClick={onReview}>
        Review game
      </button>
    </section>
  );
}
