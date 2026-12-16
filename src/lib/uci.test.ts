import { describe, expect, it } from "vitest";
import { buildGoCommand, isSafeFen, parseBestMove, parseInfoLine, parseTerminalInfo } from "./uci";

const INFO =
  "info depth 14 seldepth 20 multipv 1 score cp 35 nodes 1000 nps 500000 pv e2e4 e7e5 g1f3";

describe("parseInfoLine", () => {
  it("reads a White score as it is", () => {
    const r = parseInfoLine(INFO, true);
    expect(r?.index).toBe(1);
    expect(r?.depth).toBe(14);
    expect(r?.line.score).toEqual({ cp: 35, mate: null });
    expect(r?.line.pv).toEqual(["e2e4", "e7e5", "g1f3"]);
  });

  it("flips the sign when Black is to move", () => {
    expect(parseInfoLine(INFO, false)?.line.score.cp).toBe(-35);
  });

  it("reads mate scores and the MultiPV index", () => {
    const r = parseInfoLine("info depth 20 multipv 2 score mate -3 pv d8h4", false);
    expect(r?.index).toBe(2);
    expect(r?.line.score.mate).toBe(3);
  });

  it("ignores bound scores, lines without a pv and other messages", () => {
    expect(parseInfoLine("info depth 10 score cp 20 lowerbound pv e2e4", true)).toBeNull();
    expect(parseInfoLine("info depth 10 score cp 20", true)).toBeNull();
    expect(parseInfoLine("info string NNUE evaluation using nn.nnue", true)).toBeNull();
    expect(parseInfoLine("readyok", true)).toBeNull();
  });

  it("drops anything in the pv that is not a UCI move", () => {
    expect(parseInfoLine("info depth 5 score cp 1 pv e2e4 hello", true)?.line.pv).toEqual(["e2e4"]);
    expect(parseInfoLine("info depth 5 score cp 1 pv <script>", true)).toBeNull();
  });

  it("limits a principal variation to forty moves", () => {
    const longPv = Array.from({ length: 45 }, () => "e2e4").join(" ");
    expect(parseInfoLine(`info depth 5 score cp 1 pv ${longPv}`, true)?.line.pv).toHaveLength(40);
  });
});

describe("parseBestMove", () => {
  it("reads the move, with or without a ponder move", () => {
    expect(parseBestMove("bestmove e2e4 ponder e7e5")).toBe("e2e4");
    expect(parseBestMove("bestmove e7e8q")).toBe("e7e8q");
  });

  it("returns null when there is no move", () => {
    expect(parseBestMove("bestmove (none)")).toBeNull();
    expect(parseBestMove("info depth 1")).toBeNull();
  });
});

describe("buildGoCommand", () => {
  it("combines the depth and node limits and never uses time", () => {
    expect(buildGoCommand({ depth: 16, nodes: 800000 })).toBe("go depth 16 nodes 800000");
    expect(buildGoCommand({ depth: 16, nodes: 800000 })).not.toContain("movetime");
  });

  it("keeps the limits in a safe range", () => {
    expect(buildGoCommand({ depth: 0, nodes: 1 })).toBe("go depth 1 nodes 1000");
    expect(buildGoCommand({ depth: 500, nodes: 1e12 })).toBe("go depth 40 nodes 50000000");
  });
});

describe("parseTerminalInfo", () => {
  it("reads a checkmate for the side to move as a lost game", () => {
    expect(parseTerminalInfo("info depth 0 score mate 0", true)?.score.cp).toBe(-10000);
    expect(parseTerminalInfo("info depth 0 score mate 0", false)?.score.cp).toBe(10000);
  });

  it("reads a stalemate as a draw", () => {
    expect(parseTerminalInfo("info depth 0 score cp 0", true)?.score).toEqual({
      cp: 0,
      mate: null,
    });
  });

  it("ignores every other line", () => {
    expect(parseTerminalInfo(INFO, true)).toBeNull();
    expect(parseTerminalInfo("bestmove (none)", true)).toBeNull();
  });
});

describe("isSafeFen", () => {
  it("accepts real positions", () => {
    expect(isSafeFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1")).toBe(true);
    expect(isSafeFen("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1")).toBe(true);
    expect(isSafeFen("4k3/8/8/8/8/8/8/4K3 w - - 12 57")).toBe(true);
  });

  it("rejects anything that could carry a second command", () => {
    expect(isSafeFen("4k3/8/8/8/8/8/8/4K3 w - - 0 1\nsetoption name Hash value 99999")).toBe(false);
    expect(isSafeFen("4k3/8/8/8/8/8/8/4K3 w - - 0 1; quit")).toBe(false);
    expect(isSafeFen("4k3/8/8/8/8/8/8/4K3 w - - 0 1 moves e2e4")).toBe(false);
    expect(isSafeFen("")).toBe(false);
    expect(isSafeFen("x".repeat(500))).toBe(false);
  });
});
