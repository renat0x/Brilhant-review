import { Chess } from "chess.js";
import { formatSigned } from "./score";
import type { MoveInfo, ParsedGame, PositionEval } from "./types";
import { BAD_CLASSES, CLASS_LABEL } from "./types";

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/** Safety limits, so a huge paste or a malicious link cannot freeze the page. */
export const MAX_PGN_CHARS = 100_000;
export const MAX_PLIES = 500;
const MAX_LINK_CHARS = 60_000;

export const EXAMPLE_PGN = `[Event "Opera Game"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke of Brunswick and Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

/** Seconds left on the clock from a move comment like "[%clk 1:02:03.4]", or null. */
export function parseClock(comment: string | undefined): number | null {
  const match = /\[%clk\s+(\d{1,3}):(\d{1,2}):(\d{1,2}(?:\.\d+)?)\]/.exec(comment ?? "");
  if (!match) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

/** The clock as PGN writes it, so an exported game keeps its times. */
function clockTag(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.round((seconds % 60) * 10) / 10;
  const two = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `[%clk ${h}:${two(m)}:${two(s)}]`;
}

/** Reads a PGN text. Throws an Error with a friendly message if it is not a valid PGN. */
export function parsePgn(text: string): ParsedGame {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Paste a game in PGN format first.");
  if (trimmed.length > MAX_PGN_CHARS)
    throw new Error("This PGN is too large. Paste a single game.");

  const chess = new Chess();
  try {
    chess.loadPgn(trimmed);
  } catch {
    throw new Error(
      "This is not a valid PGN. Paste a full game, for example: 1. e4 e5 2. Nf3 Nc6 ...",
    );
  }

  const history = chess.history({ verbose: true });
  if (history.length === 0) {
    throw new Error("No moves found. Paste a game in PGN format.");
  }
  if (history.length > MAX_PLIES) {
    throw new Error(`This game has more than ${MAX_PLIES / 2} moves, which is not supported.`);
  }

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(chess.header())) {
    if (typeof v === "string") headers[k] = v;
  }

  // Chess.com and Lichess write the clock after each move as a comment: {[%clk 0:09:58]}.
  const clocks = new Map<string, number>();
  for (const { fen, comment } of chess.getComments()) {
    const clock = parseClock(comment);
    if (clock !== null) clocks.set(fen, clock);
  }

  const moves: MoveInfo[] = history.map((h) => ({
    san: h.san,
    uci: h.from + h.to + (h.promotion ?? ""),
    color: h.color,
    from: h.from,
    to: h.to,
    fenBefore: h.before,
    fenAfter: h.after,
    classification: null,
    accuracy: null,
    cpLoss: null,
    winLoss: null,
    bestUci: null,
    bestSan: null,
    comment: "",
    clock: clocks.get(h.after) ?? null,
    tactical: false,
  }));

  return {
    moves,
    fens: [moves[0].fenBefore, ...moves.map((m) => m.fenAfter)],
    headers,
    pgn: chess.pgn(),
  };
}

/** PGN with an evaluation and a classification comment after every move. */
export function exportAnnotatedPgn(game: ParsedGame, evals: PositionEval[]): string {
  const startFen = game.fens[0];
  const chess = new Chess(startFen);
  for (const [k, v] of Object.entries(game.headers)) {
    if (k !== "FEN" && k !== "SetUp") chess.setHeader(k, v);
  }
  if (startFen !== START_FEN) {
    chess.setHeader("SetUp", "1");
    chess.setHeader("FEN", startFen);
  }

  game.moves.forEach((m, i) => {
    chess.move(m.san);
    const label = m.classification ? CLASS_LABEL[m.classification] : "";
    const evalText = evals[i + 1] ? formatSigned(evals[i + 1].lines[0].score) : "";
    const bad = m.classification !== null && BAD_CLASSES.includes(m.classification);
    const best = bad && m.bestSan ? ` Best: ${m.bestSan}.` : "";
    const clock = m.clock === null ? "" : ` ${clockTag(m.clock)}`;
    chess.setComment(`${label}. Eval ${evalText}.${best}${clock}`.replace(/[{}]/g, ""));
  });
  return chess.pgn();
}

/* ---------- Share links (PGN stored in the URL hash) ---------- */

function toB64Url(bytes: Uint8Array): string {
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Runs data through a (de)compression stream and stops if the output gets too big. */
async function transform(
  data: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  maxBytes: number,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer.write(data as BufferSource).catch(() => undefined);
  void writer.close().catch(() => undefined);

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("Data is too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export async function buildShareLink(pgn: string): Promise<string> {
  const data = new TextEncoder().encode(pgn);
  let payload: string;
  if (typeof CompressionStream !== "undefined") {
    const packed = await transform(data, new CompressionStream("deflate-raw"), MAX_PGN_CHARS * 4);
    payload = "z" + toB64Url(packed);
  } else {
    payload = "p" + toB64Url(data);
  }
  return `${location.origin}${location.pathname}#pgn=${payload}`;
}

/** Returns the PGN stored in the current URL, or null. */
export async function readSharedPgn(): Promise<string | null> {
  const match = /^#pgn=([zp])([\w-]+)$/.exec(location.hash);
  if (!match || match[2].length > MAX_LINK_CHARS) return null;
  try {
    const bytes = fromB64Url(match[2]);
    const out =
      match[1] === "z"
        ? await transform(bytes, new DecompressionStream("deflate-raw"), MAX_PGN_CHARS * 4)
        : bytes;
    return new TextDecoder().decode(out);
  } catch {
    return null;
  }
}
