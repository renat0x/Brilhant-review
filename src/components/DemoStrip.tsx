import { formatSigned } from "../lib/score";
import type { Score } from "../lib/types";

export interface StripMove {
  label: string; // with move number, e.g. "12. Nf3"
  state: "done" | "current" | "next";
}

interface Props {
  score: Score;
  moves: StripMove[];
}

/** The line Ollie is playing, under the board: moves already played, the current one, the rest. */
export default function DemoStrip({ score, moves }: Props) {
  const positive = score.mate !== null ? score.mate > 0 : score.cp >= 0;
  return (
    <section className="variants demo-strip" aria-label="The line being shown">
      <div className="variant-row">
        <span className={`variant-score ${positive ? "plus" : "minus"}`}>
          {formatSigned(score)}
        </span>
        <span className="variant-moves">
          {moves.length === 0 ? (
            <span className="demo-move next">Watch the board...</span>
          ) : (
            moves.map((m, i) => (
              <span key={i} className={`demo-move ${m.state}`}>
                {m.label}{" "}
              </span>
            ))
          )}
        </span>
      </div>
    </section>
  );
}
