/*
 * What Ollie says about a move while the board shows it: one short, friendly remark tied to
 * squares and arrows. Every remark comes from a fact on the board, and the same move always
 * gets the same remark.
 */
import { Chess } from "chess.js";
import type { Square } from "chess.js";
import { forkAt, hangingPiece, lineTacticAt, mateThreat, PIECE_NAME } from "./tactics";
import { bestCapture, PIECE_POINTS } from "./exchange";
import type { Classification, Color } from "./types";

export type TalkTone = "best" | "alt" | "threat";

export interface Talk {
  text: string;
  squares: string[]; // squares to light up
  arrows: { from: string; to: string; tone: TalkTone }[];
}

export interface TalkInput {
  uci: string;
  color: Color;
  fenBefore: string;
  fenAfter: string;
  classification: Classification | null;
  bestUci: string | null;
  ply: number;
}

/** Counts by the player's own moves, so two moves in a row do not get the same words. */
const pick = (options: string[], ply: number): string =>
  options[Math.floor(ply / 2) % options.length];
const SIDE: Record<Color, string> = { w: "White", b: "Black" };
const BAD: Classification[] = ["inaccuracy", "mistake", "miss", "blunder"];

const talk = (text: string, squares: string[] = [], arrows: Talk["arrows"] = []): Talk => ({
  text,
  squares,
  arrows,
});

/** The remark about a move, or null when there is nothing concrete to point at. */
export function moveTalk(m: TalkInput): Talk | null {
  let before: Chess;
  let after: Chess;
  try {
    before = new Chess(m.fenBefore);
    after = new Chess(m.fenAfter);
  } catch {
    return null;
  }
  const from = m.uci.slice(0, 2) as Square;
  const to = m.uci.slice(2, 4) as Square;
  const moved = after.get(to);
  if (!moved) return null;
  const piece = PIECE_NAME[moved.type];
  const bad = m.classification !== null && BAD.includes(m.classification);
  const enemy: Color = m.color === "w" ? "b" : "w";

  if (after.isCheckmate()) {
    return talk(pick(["Checkmate! What a finish.", "That is mate. Well played!"], m.ply), [to]);
  }

  // Something of the mover can now be taken, and the move did not get enough for it.
  const hanging = hangingPiece(m.fenAfter, m.color);
  const taken = before.get(to);
  if (bad && hanging && hanging.gain - (taken ? PIECE_POINTS[taken.type] : 0) >= 2) {
    const name = PIECE_NAME[hanging.type];
    return talk(
      pick(
        [
          `Look at the ${name} on ${hanging.square}. It can be taken now.`,
          `Careful with the ${name} on ${hanging.square}: ${SIDE[enemy]} can win it.`,
          `Before moving, check every piece. The ${name} on ${hanging.square} is in trouble.`,
        ],
        m.ply,
      ),
      [hanging.square],
      [{ from: hanging.attacker, to: hanging.square, tone: "threat" }],
    );
  }

  // The opponent left something free before this move and it was not taken.
  const free = bestCapture(m.fenBefore, m.color);
  if (
    bad &&
    free &&
    free.gain >= 2 &&
    free.square !== to &&
    m.bestUci?.slice(2, 4) === free.square
  ) {
    const target = before.get(free.square);
    if (target) {
      return talk(
        pick(
          [
            `The ${PIECE_NAME[target.type]} on ${free.square} was there for the taking.`,
            `There was a chance to win the ${PIECE_NAME[target.type]} on ${free.square}.`,
          ],
          m.ply,
        ),
        [free.square],
        [{ from: m.bestUci.slice(0, 2), to: free.square, tone: "best" }],
      );
    }
  }

  // Below here Ollie praises what the move does, so a poor move gets no praise.
  if (bad) return null;

  const fork = forkAt(m.fenAfter, to);
  if (fork) {
    const names = fork.map((t) => PIECE_NAME[t.type]).join(" and the ");
    return talk(
      pick(
        [
          `One ${piece}, two targets: the ${names}. That is a fork!`,
          `Nice fork! The ${piece} hits the ${names} at once.`,
        ],
        m.ply,
      ),
      [to, ...fork.map((t) => t.square)],
      fork.map((t) => ({ from: to, to: t.square, tone: "best" as const })),
    );
  }

  const line = lineTacticAt(m.fenAfter, to);
  if (line) {
    const front = PIECE_NAME[line.front.type];
    const behind = PIECE_NAME[line.behind.type];
    return talk(
      line.kind === "pin"
        ? `The ${front} is pinned: if it moves, the ${behind} behind it is exposed.`
        : `A skewer! The ${front} has to step aside, and the ${behind} behind it is next.`,
      [line.front.square, line.behind.square],
      [{ from: to, to: line.behind.square, tone: "best" }],
    );
  }

  const threat = mateThreat(m.fenAfter, m.color);
  if (threat) {
    return talk(
      pick(
        [
          "This threatens checkmate. The other side has to answer it.",
          "Watch out, there is a mate threat now!",
        ],
        m.ply,
      ),
      [threat.to],
      [{ ...threat, tone: "threat" }],
    );
  }

  if (moved.type === "k" && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2) {
    return talk("Castling: the king gets safe and the rook comes into play.", [to]);
  }
  const home = m.color === "w" ? "1" : "8";
  if ((moved.type === "n" || moved.type === "b") && from[1] === home) {
    return talk(
      pick(
        [
          "A new piece joins the game. Developing early is a good habit.",
          `The ${piece} comes out. Every piece that helps counts.`,
          `Good: the ${piece} leaves home and starts working.`,
        ],
        m.ply,
      ),
      [to],
    );
  }
  if (moved.type === "p" && !taken && ["d4", "d5", "e4", "e5"].includes(to)) {
    return talk(
      pick(
        [
          "A pawn in the center gives your pieces more room.",
          "Good idea: whoever holds the center has more choices.",
          `This pawn on ${to} claims space in the middle of the board.`,
        ],
        m.ply,
      ),
      [to],
    );
  }
  return null;
}
