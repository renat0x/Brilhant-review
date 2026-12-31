import type { ReactNode } from "react";
import { AREA_LABEL, AREA_ORDER } from "../lib/areas";
import type { Area, AreaGrade } from "../lib/areas";
import type { GameSummary, OpeningInfo } from "../lib/types";
import { CLASS_LABEL, CLASS_ORDER } from "../lib/types";
import ClassBadge from "./ClassBadge";

const RATING_NOTE =
  "Our own estimate from how accurate this game was, starting from the rating in the PGN when there is one. It is not a Chess.com rating.";

const AREA_NOTE = "Our own grades. Chess.com does not publish its method, so they can differ.";

/** A grade badge, or a dash that says why there is none. */
function AreaCell({ area, data }: { area: Area; data: AreaGrade }) {
  if (data.grade === null) {
    const why =
      area === "time" ? "Needs clock times in the PGN" : "Not enough moves of this kind to judge";
    return (
      <span className="area-none" title={why}>
        —
      </span>
    );
  }
  const title = `${AREA_LABEL[area]}: ${CLASS_LABEL[data.grade]} (${data.moves} moves)`;
  return (
    <>
      <ClassBadge type={data.grade} title={title} />
      <span className="sr-only">{CLASS_LABEL[data.grade]}</span>
    </>
  );
}

interface Props {
  graph?: ReactNode; // the game graph, shown on top
  summary: GameSummary;
  opening: OpeningInfo | null;
  whiteName: string;
  blackName: string;
  onReview: () => void;
}

export default function Summary({
  graph,
  summary,
  opening,
  whiteName,
  blackName,
  onReview,
}: Props) {
  const players = [
    { key: "w" as const, name: whiteName, data: summary.w },
    { key: "b" as const, name: blackName, data: summary.b },
  ];

  return (
    <section className="panel summary" aria-label="Game summary">
      <h2>Game summary</h2>
      {opening?.name && <p className="summary-opening">{opening.name}</p>}

      {graph}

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
              <strong>{data.rating || "–"}</strong>
            </div>
            <div className="stat-row">
              <span>Accuracy</span>
              <strong>{data.moves ? `${data.accuracy.toFixed(1)}%` : "–"}</strong>
            </div>
          </div>
        ))}
      </div>

      <table className="summary-table area-table" title={AREA_NOTE}>
        <thead>
          <tr>
            <th scope="col">Skill</th>
            <th scope="col">White</th>
            <th scope="col">Black</th>
          </tr>
        </thead>
        <tbody>
          {AREA_ORDER.map((area) => (
            <tr key={area}>
              <th scope="row">{AREA_LABEL[area]}</th>
              {players.map(({ key, data }) => (
                <td key={key}>
                  <AreaCell area={area} data={data.areas[area]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      <p className="hint">
        Rating and skill grades are our own estimates, not Chess.com&apos;s numbers.
      </p>

      <button type="button" className="primary full" onClick={onReview}>
        Review game
      </button>
    </section>
  );
}
