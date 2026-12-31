import { Chess } from "chess.js";
import type { OpeningInfo, ParsedGame } from "./types";

/*
 * A small opening book written for this project: [name, moves in SAN].
 * Every position reached along a line counts as "theory" (Book).
 * Names are given by the last (most specific) line that ends in a position.
 * Lines that are not legal are skipped when the book is built (a test checks them all).
 */
export const OPENINGS: ReadonlyArray<readonly [string, string]> = [
  // ----- 1.e4 e5 -----
  ["King's Pawn Game", "e4"],
  ["Open Game", "e4 e5"],
  ["King's Knight Opening", "e4 e5 Nf3"],
  ["Ruy Lopez", "e4 e5 Nf3 Nc6 Bb5"],
  ["Ruy Lopez: Morphy Defense", "e4 e5 Nf3 Nc6 Bb5 a6"],
  ["Ruy Lopez: Exchange Variation", "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6"],
  ["Ruy Lopez: Open Variation", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4"],
  ["Ruy Lopez: Closed Variation", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O"],
  ["Ruy Lopez: Berlin Defense", "e4 e5 Nf3 Nc6 Bb5 Nf6"],
  [
    "Ruy Lopez: Berlin Defense, Berlin Wall",
    "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8 Kxd8",
  ],
  ["Ruy Lopez: Steinitz Defense", "e4 e5 Nf3 Nc6 Bb5 d6"],
  ["Ruy Lopez: Classical Defense", "e4 e5 Nf3 Nc6 Bb5 Bc5"],
  ["Ruy Lopez: Schliemann Defense", "e4 e5 Nf3 Nc6 Bb5 f5"],
  ["Italian Game", "e4 e5 Nf3 Nc6 Bc4"],
  ["Italian Game: Giuoco Piano", "e4 e5 Nf3 Nc6 Bc4 Bc5"],
  ["Italian Game: Giuoco Pianissimo", "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3"],
  ["Italian Game: Evans Gambit", "e4 e5 Nf3 Nc6 Bc4 Bc5 b4"],
  ["Italian Game: Two Knights Defense", "e4 e5 Nf3 Nc6 Bc4 Nf6"],
  ["Italian Game: Two Knights Defense, Knight Attack", "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5"],
  [
    "Italian Game: Two Knights Defense, Fried Liver Attack",
    "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7",
  ],
  ["Scotch Game", "e4 e5 Nf3 Nc6 d4"],
  ["Scotch Game: Scotch Gambit", "e4 e5 Nf3 Nc6 d4 exd4 Bc4"],
  ["Scotch Game", "e4 e5 Nf3 Nc6 d4 exd4 Nxd4"],
  ["Scotch Game: Classical Variation", "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5"],
  ["Scotch Game: Schmidt Variation", "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6"],
  ["Three Knights Game", "e4 e5 Nf3 Nc6 Nc3"],
  ["Four Knights Game", "e4 e5 Nf3 Nc6 Nc3 Nf6"],
  ["Four Knights Game: Spanish Variation", "e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5"],
  ["Ponziani Opening", "e4 e5 Nf3 Nc6 c3"],
  ["Petrov's Defense", "e4 e5 Nf3 Nf6"],
  ["Petrov's Defense: Three Knights Game", "e4 e5 Nf3 Nf6 Nc3"],
  ["Petrov's Defense: Steinitz Attack", "e4 e5 Nf3 Nf6 d4"],
  ["Petrov's Defense: Classical Attack", "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Be7 O-O Nc6"],
  ["Philidor Defense", "e4 e5 Nf3 d6"],
  ["Latvian Gambit", "e4 e5 Nf3 f5"],
  ["Elephant Gambit", "e4 e5 Nf3 d5"],
  ["Bishop's Opening", "e4 e5 Bc4"],
  ["Vienna Game", "e4 e5 Nc3"],
  ["Vienna Game: Vienna Gambit", "e4 e5 Nc3 Nf6 f4"],
  ["King's Gambit", "e4 e5 f4"],
  ["King's Gambit Accepted", "e4 e5 f4 exf4"],
  ["King's Gambit Accepted: King's Knight's Gambit", "e4 e5 f4 exf4 Nf3"],
  ["King's Gambit Declined", "e4 e5 f4 Bc5"],
  ["King's Gambit Declined: Falkbeer Countergambit", "e4 e5 f4 d5"],
  ["Danish Gambit", "e4 e5 d4 exd4 c3"],
  ["Center Game", "e4 e5 d4 exd4 Qxd4"],

  // ----- Sicilian -----
  ["Sicilian Defense", "e4 c5"],
  ["Sicilian Defense: Alapin Variation", "e4 c5 c3"],
  ["Sicilian Defense: Smith-Morra Gambit", "e4 c5 d4 cxd4 c3"],
  ["Sicilian Defense: Closed Variation", "e4 c5 Nc3"],
  ["Sicilian Defense: Grand Prix Attack", "e4 c5 Nc3 Nc6 f4"],
  ["Sicilian Defense: Moscow Variation", "e4 c5 Nf3 d6 Bb5"],
  ["Sicilian Defense: Rossolimo Variation", "e4 c5 Nf3 Nc6 Bb5"],
  ["Sicilian Defense: Najdorf Variation", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6"],
  [
    "Sicilian Defense: Najdorf Variation, English Attack",
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3",
  ],
  [
    "Sicilian Defense: Najdorf Variation, Poisoned Pawn",
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4 Qb6 Qd2 Qxb2",
  ],
  ["Sicilian Defense: Dragon Variation", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6"],
  [
    "Sicilian Defense: Dragon Variation, Yugoslav Attack",
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6",
  ],
  ["Sicilian Defense: Scheveningen Variation", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6"],
  ["Sicilian Defense: Classical Variation", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6"],
  ["Sicilian Defense: Richter-Rauzer Attack", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5"],
  ["Sicilian Defense: Sveshnikov Variation", "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5"],
  ["Sicilian Defense: Accelerated Dragon", "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6"],
  ["Sicilian Defense: Kan Variation", "e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6"],
  ["Sicilian Defense: Taimanov Variation", "e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6"],
  ["Sicilian Defense: Four Knights Variation", "e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6"],

  // ----- Other replies to 1.e4 -----
  ["French Defense", "e4 e6"],
  ["French Defense: King's Indian Attack", "e4 e6 d3 d5 Nd2"],
  ["French Defense: Advance Variation", "e4 e6 d4 d5 e5"],
  ["French Defense: Exchange Variation", "e4 e6 d4 d5 exd5"],
  ["French Defense: Tarrasch Variation", "e4 e6 d4 d5 Nd2"],
  ["French Defense: Classical Variation", "e4 e6 d4 d5 Nc3 Nf6"],
  ["French Defense: Classical Variation, Steinitz Variation", "e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7"],
  ["French Defense: Winawer Variation", "e4 e6 d4 d5 Nc3 Bb4"],
  ["French Defense: Rubinstein Variation", "e4 e6 d4 d5 Nc3 dxe4"],
  ["Caro-Kann Defense", "e4 c6"],
  ["Caro-Kann Defense: Two Knights Attack", "e4 c6 Nc3 d5 Nf3"],
  ["Caro-Kann Defense: Advance Variation", "e4 c6 d4 d5 e5"],
  ["Caro-Kann Defense: Exchange Variation", "e4 c6 d4 d5 exd5 cxd5"],
  ["Caro-Kann Defense: Panov Attack", "e4 c6 d4 d5 exd5 cxd5 c4"],
  ["Caro-Kann Defense: Classical Variation", "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5"],
  ["Caro-Kann Defense: Karpov Variation", "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7"],
  ["Scandinavian Defense", "e4 d5"],
  ["Scandinavian Defense: Main Line", "e4 d5 exd5 Qxd5 Nc3 Qa5"],
  ["Scandinavian Defense: Modern Variation", "e4 d5 exd5 Nf6"],
  ["Alekhine's Defense", "e4 Nf6"],
  ["Alekhine's Defense: Modern Variation", "e4 Nf6 e5 Nd5 d4 d6 Nf3"],
  ["Alekhine's Defense: Four Pawns Attack", "e4 Nf6 e5 Nd5 d4 d6 c4 Nb6 f4"],
  ["Pirc Defense", "e4 d6 d4 Nf6 Nc3 g6"],
  ["Pirc Defense: Classical Variation", "e4 d6 d4 Nf6 Nc3 g6 Nf3"],
  ["Pirc Defense: Austrian Attack", "e4 d6 d4 Nf6 Nc3 g6 f4"],
  ["Modern Defense", "e4 g6"],
  ["Owen's Defense", "e4 b6"],
  ["Nimzowitsch Defense", "e4 Nc6"],

  // ----- 1.d4 -----
  ["Queen's Pawn Game", "d4"],
  ["Queen's Pawn Game", "d4 d5"],
  ["London System", "d4 d5 Bf4"],
  ["London System", "d4 d5 Nf3 Nf6 Bf4"],
  ["London System", "d4 Nf6 Bf4"],
  ["Queen's Pawn Game: Colle System", "d4 d5 Nf3 Nf6 e3"],
  ["Queen's Pawn Game: Torre Attack", "d4 Nf6 Nf3 e6 Bg5"],
  ["Trompowsky Attack", "d4 Nf6 Bg5"],
  ["Veresov Opening", "d4 d5 Nc3 Nf6 Bg5"],
  ["Queen's Gambit", "d4 d5 c4"],
  ["Queen's Gambit Accepted", "d4 d5 c4 dxc4"],
  ["Queen's Gambit Accepted: Normal Variation", "d4 d5 c4 dxc4 Nf3 Nf6"],
  ["Queen's Gambit Declined", "d4 d5 c4 e6"],
  ["Queen's Gambit Declined: Exchange Variation", "d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5"],
  ["Queen's Gambit Declined: Tarrasch Defense", "d4 d5 c4 e6 Nc3 c5"],
  ["Queen's Gambit Declined: Orthodox Defense", "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7"],
  ["Slav Defense", "d4 d5 c4 c6"],
  ["Slav Defense: Main Line", "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4"],
  ["Semi-Slav Defense", "d4 d5 c4 c6 Nf3 Nf6 Nc3 e6"],
  ["Semi-Slav Defense: Meran Variation", "d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5"],
  ["Semi-Slav Defense: Botvinnik Variation", "d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 Bg5 dxc4 e4 b5"],
  ["Albin Countergambit", "d4 d5 c4 e5"],
  ["Chigorin Defense", "d4 d5 c4 Nc6"],
  ["Indian Defense", "d4 Nf6"],
  ["King's Indian Defense", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6"],
  ["King's Indian Defense: Fianchetto Variation", "d4 Nf6 c4 g6 g3 Bg7 Bg2"],
  ["King's Indian Defense: Samisch Variation", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3"],
  ["King's Indian Defense: Four Pawns Attack", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4"],
  ["King's Indian Defense: Classical Variation", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5"],
  ["Grunfeld Defense", "d4 Nf6 c4 g6 Nc3 d5"],
  ["Grunfeld Defense: Exchange Variation", "d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7"],
  ["Grunfeld Defense: Russian System", "d4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7 Qb3"],
  ["Nimzo-Indian Defense", "d4 Nf6 c4 e6 Nc3 Bb4"],
  ["Nimzo-Indian Defense: Classical Variation", "d4 Nf6 c4 e6 Nc3 Bb4 Qc2"],
  ["Nimzo-Indian Defense: Rubinstein System", "d4 Nf6 c4 e6 Nc3 Bb4 e3"],
  ["Nimzo-Indian Defense: Leningrad Variation", "d4 Nf6 c4 e6 Nc3 Bb4 Bg5"],
  ["Nimzo-Indian Defense: Samisch Variation", "d4 Nf6 c4 e6 Nc3 Bb4 a3 Bxc3 bxc3"],
  ["Queen's Indian Defense", "d4 Nf6 c4 e6 Nf3 b6"],
  ["Queen's Indian Defense: Fianchetto Variation", "d4 Nf6 c4 e6 Nf3 b6 g3"],
  ["Bogo-Indian Defense", "d4 Nf6 c4 e6 Nf3 Bb4"],
  ["Catalan Opening", "d4 Nf6 c4 e6 g3"],
  ["Catalan Opening: Open Defense", "d4 Nf6 c4 e6 g3 d5 Bg2 dxc4"],
  ["Benoni Defense", "d4 Nf6 c4 c5"],
  ["Benoni Defense: Modern Variation", "d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6"],
  ["Benko Gambit", "d4 Nf6 c4 c5 d5 b5"],
  ["Old Indian Defense", "d4 Nf6 c4 d6"],
  ["Budapest Gambit", "d4 Nf6 c4 e5"],
  ["Dutch Defense", "d4 f5"],
  ["Dutch Defense: Leningrad Variation", "d4 f5 g3 Nf6 Bg2 g6"],
  ["Dutch Defense: Stonewall Variation", "d4 f5 g3 Nf6 Bg2 e6 Nf3 d5"],
  ["Englund Gambit", "d4 e5"],

  // ----- Flank openings -----
  ["English Opening", "c4"],
  ["English Opening: Symmetrical Variation", "c4 c5"],
  ["English Opening: Reversed Sicilian", "c4 e5"],
  ["English Opening: Anglo-Indian Defense", "c4 Nf6"],
  ["Zukertort Opening", "Nf3"],
  ["Reti Opening", "Nf3 d5 c4"],
  ["King's Indian Attack", "Nf3 d5 g3 Nf6 Bg2 e6 O-O"],
  ["Bird Opening", "f4"],
  ["Larsen's Opening", "b3"],
  ["Polish Opening", "b4"],
  ["Grob Opening", "g4"],
  ["King's Fianchetto Opening", "g3"],
  // ----- Further main lines -----
  ["Caro-Kann Defense", "e4 c6"],
  ["Caro-Kann Defense", "e4 c6 d4 d5"],
  ["Caro-Kann Defense: Advance Variation", "e4 c6 d4 d5 e5"],
  ["Caro-Kann Defense: Advance Variation, Short System", "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2"],
  ["Caro-Kann Defense: Advance, Botvinnik-Carls Defense", "e4 c6 d4 d5 e5 c5 dxc5"],
  ["Caro-Kann Defense: Advance, Botvinnik-Carls Defense", "e4 c6 d4 d5 e5 c5 Nf3 Nc6 c4 cxd4 Nxd4"],
  ["Caro-Kann Defense: Advance, Botvinnik-Carls Defense", "e4 c6 d4 d5 e5 c5 c3 Nc6 Nf3 Bg4"],
  ["Caro-Kann Defense: Exchange Variation", "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6"],
  ["Caro-Kann Defense: Panov Attack", "e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3"],
  ["Caro-Kann Defense: Classical Variation", "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6"],
  ["Caro-Kann Defense: Karpov Variation", "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7"],
  ["Queen's Indian Setup", "Nf3 b6"],
  ["Queen's Indian Setup: Fianchetto", "Nf3 b6 g3 Bb7 Bg2"],
  ["Reti Opening", "Nf3 d5"],
  ["King's Indian Attack", "Nf3 d5 g3"],
  ["King's Indian Attack", "Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3"],
  ["Sicilian Defense: Open", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3"],
  ["Sicilian Defense: Najdorf Variation", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6"],
  ["Sicilian Defense: Dragon Variation", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6"],
  ["Sicilian Defense: Sveshnikov Variation", "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5"],
  ["Sicilian Defense: Taimanov Variation", "e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6"],
  ["Sicilian Defense: Alapin Variation", "e4 c5 c3 d5 exd5 Qxd5 d4"],
  ["French Defense: Advance Variation", "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6"],
  ["French Defense: Tarrasch Variation", "e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7"],
  ["French Defense: Winawer Variation", "e4 e6 d4 d5 Nc3 Bb4 e5 c5"],
  ["Scandinavian Defense: Main Line", "e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3"],
  ["Italian Game: Giuoco Piano", "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4"],
  ["Queen's Gambit Declined: Orthodox", "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3"],
  ["Slav Defense: Main Line", "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5"],
  ["London System", "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2"],
  ["King's Indian Defense: Classical", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5"],
];

interface OpeningIndex {
  book: Set<string>; // every position that is part of a line
  names: Map<string, string>; // positions that end a named line
}

/** Position key: pieces, side to move, castling rights and en passant square. */
const keyOf = (fen: string): string => fen.split(" ").slice(0, 4).join(" ");

let index: OpeningIndex | null = null;

function getIndex(): OpeningIndex {
  if (index) return index;
  const book = new Set<string>();
  const names = new Map<string, string>();
  for (const [name, line] of OPENINGS) {
    const chess = new Chess();
    try {
      for (const san of line.split(" ")) {
        chess.move(san);
        book.add(keyOf(chess.fen()));
      }
      const end = keyOf(chess.fen());
      if (!names.has(end)) names.set(end, name);
    } catch {
      /* an illegal line is ignored (it is also reported by the tests) */
    }
  }
  index = { book, names };
  return index;
}

const START_KEY = keyOf(new Chess().fen());

/** Finds the opening of a game and the move where it left theory. */
export function detectOpening(game: ParsedGame): OpeningInfo {
  const none: OpeningInfo = { name: null, namesByPly: [null], bookPlies: 0, leftBook: null };
  if (keyOf(game.fens[0]) !== START_KEY) return none;

  const { book, names } = getIndex();
  const namesByPly: (string | null)[] = [null];
  let current: string | null = null;
  let bookPlies = 0;

  for (let i = 0; i < game.moves.length; i++) {
    const key = keyOf(game.fens[i + 1]);
    if (!book.has(key)) break;
    bookPlies = i + 1;
    current = names.get(key) ?? current;
    namesByPly.push(current);
  }

  const next = game.moves[bookPlies];
  return {
    name: current,
    namesByPly,
    bookPlies,
    leftBook: next ? { ply: bookPlies + 1, san: next.san, color: next.color } : null,
  };
}
