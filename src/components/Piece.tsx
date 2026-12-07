import type { ReactNode } from "react";
import type { Color } from "../lib/types";

export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";

/*
 * Original piece designs, drawn from scratch for this project in a classic
 * "Staunton" style (round head, collar and base for the pawn, crenellated tower for the
 * rook, a mitre with a slit for the bishop, and so on).
 * Every shape lives in a 45 x 45 box and is centered on x = 22.5.
 * Layers are painted from back to front, so each outline shows where parts overlap.
 */

/** Flat base shared by all pieces. */
const Base = ({ y = 34 }: { y?: number }) => (
  <path
    className="body"
    d={`M11 39 V${y + 1.5} Q11 ${y} 12.5 ${y} H32.5 Q34 ${y} 34 ${y + 1.5} V39 Z`}
  />
);

const SHAPES: Record<PieceType, ReactNode> = {
  p: (
    <>
      <path
        className="body"
        d="M18.2 22 H26.8 C26.8 27 29.4 30.5 31 34 H14 C15.6 30.5 18.2 27 18.2 22 Z"
      />
      <Base />
      <rect className="body" x="16.6" y="19.4" width="11.8" height="3.4" rx="1.7" />
      <circle className="body" cx="22.5" cy="13.6" r="5.4" />
    </>
  ),

  r: (
    <>
      <path className="body" d="M16.2 34 L17.4 20.5 H27.6 L28.8 34 Z" />
      <Base />
      <path
        className="body"
        d="M13.2 21 V9.5 H17.4 V13 H20.4 V9.5 H24.6 V13 H27.6 V9.5 H31.8 V21 Z"
      />
      <path className="detail" d="M17.4 24.5 H27.6" />
    </>
  ),

  n: (
    <>
      <path
        className="body"
        d="M14 34 C14 29.5 16 26.5 19.2 23.8 L14.2 25.6 C11.4 26.6 9.4 25.4 9.2 23.2 C9 21.4 10.4 19.8 12.4 17.4 C13.4 16.2 14.4 14.6 15 12.4 L15.8 8.6 L18.6 10.8 C21.8 8.4 27 9.4 30 14.6 C33 20 32.8 28 31.8 34 Z"
      />
      <Base />
      <circle className="eye" cx="16.6" cy="15.4" r="1.15" />
      <path className="detail" d="M11 21.2 L12.6 22.2" />
      <path className="detail" d="M20.8 13 C24 15 25.2 20 23 25" />
    </>
  ),

  b: (
    <>
      <path
        className="body"
        d="M18.4 27.6 H26.6 C26.6 31 28.6 32.4 30.2 34 H14.8 C16.4 32.4 18.4 31 18.4 27.6 Z"
      />
      <Base />
      <rect className="body" x="16.6" y="25" width="11.8" height="3.2" rx="1.6" />
      <path
        className="body"
        d="M22.5 8.4 C27.2 12.6 29.2 17.4 26.6 21.4 C25.6 22.9 25.2 24 25.2 25.2 H19.8 C19.8 24 19.4 22.9 18.4 21.4 C15.8 17.4 17.8 12.6 22.5 8.4 Z"
      />
      <circle className="body" cx="22.5" cy="7" r="2.2" />
      <path className="detail" d="M20.4 15.2 L24.8 19.4" />
    </>
  ),

  q: (
    <>
      <path
        className="body"
        d="M17.6 24 C17.4 28 15.2 30.4 14.4 34 H30.6 C29.8 30.4 27.6 28 27.4 24 Z"
      />
      <Base />
      <path
        className="body"
        d="M16.8 22 L12 13.4 L15.6 17.6 L17.6 10.6 L20.3 16.6 L22.5 8.8 L24.7 16.6 L27.4 10.6 L29.4 17.6 L33 13.4 L28.2 22 Z"
      />
      <rect className="body" x="16.2" y="20.6" width="12.6" height="3.6" rx="1.8" />
      <circle className="body" cx="12" cy="12.4" r="1.9" />
      <circle className="body" cx="17.6" cy="9.6" r="1.9" />
      <circle className="body" cx="22.5" cy="7.8" r="1.9" />
      <circle className="body" cx="27.4" cy="9.6" r="1.9" />
      <circle className="body" cx="33" cy="12.4" r="1.9" />
    </>
  ),

  k: (
    <>
      <path className="body" d="M17.4 24 C17 28 14.6 30.4 14 34 H31 C30.4 30.4 28 28 27.6 24 Z" />
      <Base />
      <path
        className="body"
        d="M22.5 13 C28.6 13 32 17.4 30.6 21.8 H14.4 C13 17.4 16.4 13 22.5 13 Z"
      />
      <rect className="body" x="15.4" y="20.8" width="14.2" height="3.6" rx="1.8" />
      <path
        className="body"
        d="M21.1 3.6 H23.9 V6.4 H26.7 V9.2 H23.9 V13 H21.1 V9.2 H18.3 V6.4 H21.1 Z"
      />
      <path className="detail" d="M18.6 17.4 C20 15.8 21.2 15.2 22.5 15.2" />
    </>
  ),
};

export default function Piece({ type, color }: { type: PieceType; color: Color }) {
  return (
    <svg viewBox="0 0 45 45" className={`piece piece-${color}`} aria-hidden="true">
      {SHAPES[type]}
    </svg>
  );
}
