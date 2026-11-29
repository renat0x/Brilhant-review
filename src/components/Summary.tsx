import type { GameSummary, OpeningInfo } from "../lib/types";
import { CLASS_LABEL, CLASS_ORDER } from "../lib/types";
import ClassBadge from "./ClassBadge";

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
            <div className="stat-row">
              <span>Estimated rating</span>
              <strong>{data.moves ? data.rating : "–"}</strong>
            </div>
            <div className="stat-row">
              <span>Accuracy</span>
              <strong>{data.moves ? `${data.accuracy.toFixed(1)}%` : "–"}</strong>
            </div>
          </div>
        ))}
      </div>

      <button type="button" className="primary full" onClick={onReview}>
        Review game
      </button>
    </section>
  );
}
