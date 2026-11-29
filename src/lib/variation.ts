import { Chess } from "chess.js";
import { numberedMoves } from "./explore";

export interface VariationMove {
  san: string;
  uci: string;
  label: string; // with move number, e.g. "12. Nf3" or "12... Nc6"
}

/** Turns an engine line (UCI moves) into readable moves. Stops at the first illegal move. */
export function variationMoves(fen: string, pv: string[], maxMoves = 8): VariationMove[] {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return [];
  }

  const played: { san: string; uci: string }[] = [];
  for (const uci of pv.slice(0, maxMoves)) {
    try {
      const san = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
      played.push({ san, uci });
    } catch {
      break;
    }
  }

  const labels = numberedMoves(
    fen,
    played.map((p) => p.san),
  );
  return played.map((p, i) => ({ san: p.san, uci: p.uci, label: labels[i] }));
}

/** The same line as text, e.g. "12. Nf3 Nc6 13. Bb5". */
export function formatVariation(fen: string, pv: string[], maxMoves = 8): string {
  return variationMoves(fen, pv, maxMoves)
    .map((m) => m.label)
    .join(" ");
}
