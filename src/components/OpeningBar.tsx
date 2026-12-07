import type { OpeningInfo } from "../lib/types";

interface Props {
  opening: OpeningInfo;
  ply: number; // position shown on the board (0 = start)
}

/** Opening name, and the move where the game left theory. */
export default function OpeningBar({ opening, ply }: Props) {
  if (opening.bookPlies === 0 && !opening.leftBook) return null;

  const shown = Math.min(ply, opening.bookPlies);
  const name = opening.namesByPly[shown] ?? (ply === 0 ? null : opening.name);

  let note = "";
  if (opening.bookPlies === 0 && opening.leftBook) {
    note = "No known opening";
  } else if (opening.leftBook) {
    const { ply: p, san, color } = opening.leftBook;
    const label = `${Math.ceil(p / 2)}${color === "w" ? "." : "..."} ${san}`;
    note =
      ply >= p
        ? `Left theory with ${label}`
        : `Theory continues to move ${Math.ceil(opening.bookPlies / 2)}`;
  } else {
    note = "The whole game is known theory";
  }

  return (
    <div className="opening">
      <span className="opening-name">{name ?? "Opening"}</span>
      <span className="opening-note">{note}</span>
    </div>
  );
}
