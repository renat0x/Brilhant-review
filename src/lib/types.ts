import type { AreaGrades } from "./areas";

export type Color = "w" | "b";

/** Engine score from White's point of view. If `mate` is not null, cp is ignored. */
export interface Score {
  cp: number;
  mate: number | null; // >0: White mates in N, <0: Black mates in N
}

export interface EngineLine {
  score: Score;
  pv: string[]; // UCI moves, e.g. ["e2e4", "e7e5"]
}

export interface PositionEval {
  lines: EngineLine[]; // lines[0] is the best line
}

export type Classification =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "inaccuracy"
  | "mistake"
  | "miss"
  | "blunder"
  | "forced"
  | "book";

export interface MoveInfo {
  san: string;
  uci: string;
  color: Color;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  classification: Classification | null;
  accuracy: number | null; // 0-100
  cpLoss: number | null; // centipawns lost vs. best move (capped)
  winLoss: number | null; // winning chances lost vs. the best move (percentage points)
  bestUci: string | null; // engine's best move in the position before this move
  bestSan: string | null;
  comment: string; // short sentence from the coach
  clock: number | null; // seconds left after the move ([%clk] in the PGN)
  tactical: boolean; // material was hanging, or only one move was good
}

/** A move played while exploring an alternative line. */
export interface ExploreMove {
  san: string;
  uci: string;
  color: Color;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  classification: Classification | null;
  comment: string;
  bestSan: string | null;
  eval: PositionEval | null; // evaluation of fenAfter, null while it is being calculated
}

export interface ParsedGame {
  moves: MoveInfo[];
  fens: string[]; // fens[0] = start position, fens[i] = after move i
  headers: Record<string, string>;
  pgn: string;
}

export interface OpeningInfo {
  /** Name of the last recognized opening or variation, or null if none. */
  name: string | null;
  /** namesByPly[i] is the opening name after i plies (only up to bookPlies). */
  namesByPly: (string | null)[];
  /** How many plies (half-moves) of the game are known theory. */
  bookPlies: number;
  /** The first move that left theory (ply is 1-based), or null if the game never left it. */
  leftBook: { ply: number; san: string; color: Color } | null;
}

export interface PlayerSummary {
  counts: Record<Classification, number>;
  accuracy: number; // percent
  rating: number; // estimated (0 when there are too few moves)
  ratedMoves: number; // moves the player really chose (not book, not forced)
  moves: number;
  areas: AreaGrades;
}

export interface GameSummary {
  w: PlayerSummary;
  b: PlayerSummary;
}

export const CLASS_ORDER: Classification[] = [
  "brilliant",
  "great",
  "best",
  "excellent",
  "good",
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
  "forced",
  "book",
];

export const CLASS_LABEL: Record<Classification, string> = {
  brilliant: "Brilliant",
  great: "Great",
  best: "Best",
  excellent: "Excellent",
  good: "Good",
  inaccuracy: "Inaccuracy",
  mistake: "Mistake",
  miss: "Miss",
  blunder: "Blunder",
  forced: "Forced",
  book: "Book",
};

/** Text symbols. The other classes are drawn as small icons (see ClassBadge). */
export const CLASS_SYMBOL: Partial<Record<Classification, string>> = {
  brilliant: "!!",
  great: "!",
  inaccuracy: "?!",
  mistake: "?",
  miss: "Ø",
  blunder: "??",
};

/** One-line explanation of every class, shown as a tooltip. */
export const CLASS_HINT: Record<Classification, string> = {
  brilliant:
    "A good piece sacrifice: the best or nearly best move, in a position you are not already winning.",
  great: "A critical move: the only good move, or one that turns the game around.",
  best: "The engine's first choice.",
  excellent: "Almost as good as the best move.",
  good: "A fine move that gives up a little.",
  inaccuracy: "A move that is clearly weaker than the best one.",
  mistake: "A move that gives away a lot.",
  miss: "A missed chance: to punish your opponent's mistake, or to finish off a won game.",
  blunder:
    "A move that loses material or allows a forced checkmate, and changes the result of the game.",
  forced: "The only legal move.",
  book: "A move from known opening theory.",
};

export const BAD_CLASSES: Classification[] = ["inaccuracy", "mistake", "miss", "blunder"];
