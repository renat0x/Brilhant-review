interface Props {
  ply: number;
  total: number; // number of moves
  locked: boolean; // true while a variation is being explored
  onChange: (ply: number) => void;
  onFlip: () => void;
}

export default function Controls({ ply, total, locked, onChange, onFlip }: Props) {
  return (
    <div className="controls" role="group" aria-label="Move navigation">
      <button
        type="button"
        disabled={locked || ply === 0}
        onClick={() => onChange(0)}
        aria-label="Go to start"
        title="Start (Home)"
      >
        ⏮
      </button>
      <button
        type="button"
        disabled={locked || ply === 0}
        onClick={() => onChange(ply - 1)}
        aria-label="Previous move"
        title="Previous (←)"
      >
        ◀
      </button>
      <button
        type="button"
        disabled={locked || ply === total}
        onClick={() => onChange(ply + 1)}
        aria-label="Next move"
        title="Next (→)"
      >
        ▶
      </button>
      <button
        type="button"
        disabled={locked || ply === total}
        onClick={() => onChange(total)}
        aria-label="Go to end"
        title="End (End)"
      >
        ⏭
      </button>
      <button type="button" onClick={onFlip} aria-label="Flip board" title="Flip board (F)">
        ⇅
      </button>
    </div>
  );
}
