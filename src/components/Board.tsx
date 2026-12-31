import { useMemo } from "react";
import type { CSSProperties } from "react";
import type { Classification, Color } from "../lib/types";
import ClassBadge from "./ClassBadge";
import Piece from "./Piece";
import type { PieceType } from "./Piece";

export interface SquareMark {
  from: string;
  to: string;
}

export interface SlideInfo extends SquareMark {
  key: number; // changes with every new move, so the animation restarts
  also?: SquareMark | null; // the rook, when the move is castling
}

export interface BoardArrow extends SquareMark {
  tone: "best" | "alt" | "threat";
}

/** A piece that was just taken: it stays for a moment and fades out as the other one arrives. */
export interface GhostPiece {
  square: string;
  type: PieceType;
  color: Color;
  key: number;
}

interface Props {
  fen: string;
  flipped: boolean;
  lastMove: SquareMark | null;
  badge: { square: string; type: Classification } | null;
  arrows: BoardArrow[];
  slide: SlideInfo | null;
  ghost?: GhostPiece | null;
  slow?: boolean; // slow, smooth movement (used by Ollie's demonstration)
  selected: string | null;
  targets: string[];
  onSquareClick: (square: string) => void;
  veil: boolean; // play mode: a translucent white mesh over the board
  highlights?: string[]; // squares Ollie is pointing at
}

interface Cell {
  square: string;
  type: PieceType | null;
  color: Color | null;
}

const FILES = "abcdefgh";

/** Reads the piece-placement part of a FEN into 64 cells, rank 8 first. */
function readBoard(fen: string): Cell[] {
  const cells: Cell[] = [];
  const rows = fen.split(" ")[0].split("/");
  rows.forEach((row, r) => {
    let file = 0;
    for (const ch of row) {
      if (ch >= "1" && ch <= "8") {
        for (let i = 0; i < Number(ch); i++) {
          cells.push({ square: FILES[file++] + (8 - r), type: null, color: null });
        }
      } else {
        const lower = ch.toLowerCase() as PieceType;
        cells.push({
          square: FILES[file++] + (8 - r),
          type: lower,
          color: ch === lower ? "b" : "w",
        });
      }
    }
  });
  return cells;
}

/** Column and row (0-7) of a square as drawn on screen. */
function place(square: string, flipped: boolean): { col: number; row: number } {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  return flipped ? { col: 7 - file, row: rank } : { col: file, row: 7 - rank };
}

export default function Board({
  fen,
  flipped,
  lastMove,
  badge,
  arrows,
  slide,
  ghost = null,
  slow = false,
  selected,
  targets,
  onSquareClick,
  veil,
  highlights = [],
}: Props) {
  const cells = useMemo(() => {
    const list = readBoard(fen);
    return flipped ? [...list].reverse() : list;
  }, [fen, flipped]);

  const targetSet = new Set(targets);
  const rankIndex = flipped ? 0 : 7; // screen row that shows the first-file labels
  const fileIndex = flipped ? 7 : 0;

  const arrowShapes = arrows.map((arrow) => {
    const a = place(arrow.from, flipped);
    const b = place(arrow.to, flipped);
    const x1 = a.col + 0.5;
    const y1 = a.row + 0.5;
    const x2 = b.col + 0.5;
    const y2 = b.row + 0.5;
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    const head = 0.42;
    const half = 0.3;
    const bx = x2 - ux * head;
    const by = y2 - uy * head;
    return {
      key: `${arrow.from}${arrow.to}${arrow.tone}`,
      tone: arrow.tone,
      x1,
      y1,
      x2: bx,
      y2: by,
      hx: `${x2},${y2} ${bx - uy * half},${by + ux * half} ${bx + uy * half},${by - ux * half}`,
    };
  });

  /** Where the piece that now stands on `square` came from, if it moved in the current step. */
  const slideOrigin = (square: string): string | null => {
    if (!slide) return null;
    if (square === slide.to) return slide.from;
    if (slide.also && square === slide.also.to) return slide.also.from;
    return null;
  };

  return (
    <div className={`board${slow ? " slow" : ""}`} role="grid" aria-label="Chess board">
      {cells.map((cell, i) => {
        const col = i % 8;
        const row = Math.floor(i / 8);
        const light = (col + row) % 2 === 0;
        const isLast = lastMove && (cell.square === lastMove.from || cell.square === lastMove.to);
        const isTarget = targetSet.has(cell.square);

        let slideStyle: CSSProperties | undefined;
        let sliding = false;
        const origin = cell.type ? slideOrigin(cell.square) : null;
        if (origin) {
          const f = place(origin, flipped);
          const t = place(cell.square, flipped);
          slideStyle = { "--dx": f.col - t.col, "--dy": f.row - t.row } as CSSProperties;
          sliding = true;
        }

        const classes = [
          "square",
          light ? "light" : "dark",
          isLast ? "last-move" : "",
          cell.square === selected ? "selected" : "",
        ]
          .filter(Boolean)
          .join(" ");

        return (
          <div
            key={cell.square}
            className={classes}
            role="gridcell"
            aria-label={cell.square}
            onClick={() => onSquareClick(cell.square)}
          >
            {highlights.includes(cell.square) && <span className="square-flash" />}
            {col === fileIndex && <span className="coord coord-rank">{cell.square[1]}</span>}
            {row === rankIndex && <span className="coord coord-file">{cell.square[0]}</span>}
            {ghost && ghost.square === cell.square && (
              <div key={`g${ghost.key}`} className="piece-slot ghost" aria-hidden="true">
                <Piece type={ghost.type} color={ghost.color} />
              </div>
            )}
            {cell.type && cell.color && (
              <div
                key={sliding ? `s${slide?.key}` : "p"}
                className={`piece-slot ${sliding ? "slide" : ""}`}
                style={slideStyle}
              >
                <Piece type={cell.type} color={cell.color} />
              </div>
            )}
            {isTarget && <span className={cell.type ? "target-ring" : "target-dot"} />}
            {badge && badge.square === cell.square && (
              <span className="square-badge">
                <ClassBadge type={badge.type} />
              </span>
            )}
          </div>
        );
      })}
      {veil && <div className="board-veil" aria-hidden="true" />}
      {arrowShapes.length > 0 && (
        <svg className="board-arrow" viewBox="0 0 8 8" aria-hidden="true">
          {arrowShapes.map((a) => (
            <g key={a.key} className={`arrow arrow-${a.tone}`}>
              <line
                x1={a.x1}
                y1={a.y1}
                x2={a.x2}
                y2={a.y2}
                strokeWidth="0.2"
                strokeLinecap="round"
              />
              <polygon points={a.hx} />
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}
