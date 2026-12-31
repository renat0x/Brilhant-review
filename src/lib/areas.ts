/*
 * Grades per area of the game (Opening, Tactics, Strategy, Endgame, Time), like the "Advanced
 * Stats" of a game review. Chess.com does not publish how it grades these: the rules here are
 * our own, and the grades will not always match.
 */
import { gameAccuracy } from "./rating";
import { BAD_CLASSES } from "./types";
import type { Classification, Color, MoveInfo } from "./types";

export type Area = "opening" | "tactics" | "strategy" | "endgame" | "time";

export const AREA_ORDER: Area[] = ["opening", "tactics", "strategy", "endgame", "time"];

export const AREA_LABEL: Record<Area, string> = {
  opening: "Opening",
  tactics: "Tactics",
  strategy: "Strategy",
  endgame: "Endgame",
  time: "Time",
};

export interface AreaGrade {
  grade: Classification | null; // null: not enough to judge
  score: number; // 0-100
  moves: number; // moves the grade is based on
}

export type AreaGrades = Record<Area, AreaGrade>;

/** The opening lasts this many half-moves (ten moves each). */
const OPENING_PLIES = 20;
/** Endgame: the pieces left on the board (without kings and pawns) are worth this or less. */
const ENDGAME_MATERIAL = 20;
const MIN_AREA_MOVES = 2;

const PIECE_VALUE: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 };

export function isEndgame(fen: string): boolean {
  let total = 0;
  for (const ch of fen.split(" ")[0]) total += PIECE_VALUE[ch.toLowerCase()] ?? 0;
  return total <= ENDGAME_MATERIAL;
}

export function gradeFor(score: number): Classification {
  if (score >= 95) return "great";
  if (score >= 88) return "best";
  if (score >= 75) return "excellent";
  if (score >= 45) return "good";
  if (score >= 35) return "inaccuracy";
  if (score >= 25) return "mistake";
  return "blunder";
}

const none = (moves = 0): AreaGrade => ({ grade: null, score: 0, moves });

function fromAccuracy(moves: MoveInfo[]): AreaGrade {
  if (moves.length < MIN_AREA_MOVES) return none(moves.length);
  const score = gameAccuracy(moves.map((m) => m.accuracy ?? 0));
  return { grade: gradeFor(score), score, moves: moves.length };
}

/** "600" or "600+5" (seconds, increment). Other forms are not supported. */
export function parseTimeControl(value: string | undefined): { base: number; inc: number } | null {
  const match = /^(\d{1,6})(?:\+(\d{1,4}))?$/.exec(value?.trim() ?? "");
  if (!match) return null;
  const base = Number(match[1]);
  return base > 0 ? { base, inc: Number(match[2] ?? 0) } : null;
}

/** A quick bad move is one made in less than this share of the player's average time. */
const HURRIED_SHARE = 1 / 3;
/** Time trouble: less than this share of the starting time left. */
const TROUBLE_SHARE = 0.1;

/**
 * Time: how often time management cost something. A bad move made in a hurry counts in full,
 * a bad move made in time trouble counts half.
 */
function timeGrade(moves: MoveInfo[], timeControl: string | undefined): AreaGrade {
  const control = parseTimeControl(timeControl);
  const timed = moves.filter((m) => m.clock !== null);
  if (!control || moves.length < MIN_AREA_MOVES || timed.length < moves.length * 0.8) return none();

  let previous = control.base;
  const spent = moves.map((m) => {
    const before = previous;
    if (m.clock === null) return { before, used: null as number | null };
    previous = m.clock;
    return { before, used: Math.max(0, before - m.clock + control.inc) };
  });
  const known = spent.flatMap((s) => (s.used === null ? [] : [s.used]));
  const average = known.reduce((a, b) => a + b, 0) / known.length;

  let judged = 0;
  let penalty = 0;
  moves.forEach((m, i) => {
    if (m.classification === "book" || m.classification === "forced") return;
    judged++;
    const { used, before } = spent[i];
    if (!m.classification || !BAD_CLASSES.includes(m.classification)) return;
    if (used !== null && used < average * HURRIED_SHARE) penalty += 1;
    else if (before < control.base * TROUBLE_SHARE) penalty += 0.5;
  });
  if (judged < MIN_AREA_MOVES) return none(judged);
  const score = 100 * (1 - penalty / judged);
  return { grade: gradeFor(score), score, moves: judged };
}

/** Grades for one player. The moves must already be classified. */
export function gradeAreas(moves: MoveInfo[], color: Color, timeControl?: string): AreaGrades {
  const opening: MoveInfo[] = [];
  const tactics: MoveInfo[] = [];
  const strategy: MoveInfo[] = [];
  const endgame: MoveInfo[] = [];
  const own: MoveInfo[] = [];

  moves.forEach((m, ply) => {
    if (m.color !== color) return;
    own.push(m);
    if (m.classification === "forced") return; // nothing was chosen
    const late = isEndgame(m.fenBefore);
    const early = ply < OPENING_PLIES && !late;
    if (early) opening.push(m);
    if (late) endgame.push(m);
    if (m.classification === "book") return;
    if (m.tactical) tactics.push(m);
    else if (!early && !late) strategy.push(m);
  });

  return {
    opening: fromAccuracy(opening),
    tactics: fromAccuracy(tactics),
    strategy: fromAccuracy(strategy),
    endgame: fromAccuracy(endgame),
    time: timeGrade(own, timeControl),
  };
}
