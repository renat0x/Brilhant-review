import { useEffect, useRef } from "react";
import type { MoveInfo } from "../lib/types";
import ClassBadge from "./ClassBadge";

interface Props {
  moves: MoveInfo[];
  ply: number; // 0 = start, i = after move i
  onSelect: (ply: number) => void;
}

export default function MoveList({ moves, ply, onSelect }: Props) {
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Scroll only the list itself, never the page (scrollIntoView would move the whole page).
  useEffect(() => {
    const box = scrollRef.current;
    const el = activeRef.current;
    if (!box || !el) return;
    const top = el.offsetTop - box.offsetTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top + el.offsetHeight - box.clientHeight;
    }
  }, [ply]);

  const rows = [];
  for (let i = 0; i < moves.length; i += 2) {
    const cells = [moves[i], moves[i + 1]];
    rows.push(
      <div className="move-row" key={i}>
        <span className="move-number">{i / 2 + 1}</span>
        {cells.map((m, j) => {
          if (!m) return <span key={j} />;
          const index = i + j + 1; // ply after this move
          const active = ply === index;
          return (
            <button
              key={j}
              type="button"
              ref={active ? activeRef : undefined}
              className={`move-btn ${active ? "active" : ""}`}
              onClick={() => onSelect(index)}
            >
              <span>{m.san}</span>
              {m.classification && <ClassBadge type={m.classification} size="sm" />}
            </button>
          );
        })}
      </div>,
    );
  }

  return (
    <section className="panel move-list" aria-label="Move list">
      <h2>Moves</h2>
      <div className="move-scroll" ref={scrollRef}>
        {rows}
      </div>
    </section>
  );
}
