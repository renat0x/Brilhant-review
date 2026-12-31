import { describe, expect, it } from "vitest";
import { describeThreat, threatPosition } from "./threat";
import type { PositionEval } from "./types";

const ev = (cp: number, pv: string[], mate: number | null = null): PositionEval => ({
  lines: [{ score: { cp, mate }, pv }],
});

describe("threatPosition", () => {
  it("hands the turn back to the player who just moved", () => {
    const position = threatPosition("6k1/5ppp/8/8/8/8/8/R3K3 b - - 0 1");
    expect(position).toEqual({ fen: "6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", side: "w" });
  });

  it("is nothing when the move gave check or ended the game", () => {
    expect(threatPosition("R5k1/5ppp/8/8/8/8/8/4K3 b - - 0 1")).toBeNull();
    expect(threatPosition("not a position")).toBeNull();
  });
});

describe("describeThreat", () => {
  const now = { cp: 500, mate: null };

  it("announces a mate threat", () => {
    const position = threatPosition("6k1/5ppp/8/8/8/8/8/R3K3 b - - 0 1")!;
    const threat = describeThreat(position, ev(0, ["a1a8"], 1), now);
    expect(threat).toMatchObject({ from: "a1", to: "a8" });
    expect(threat?.text).toBe("If it is ignored, White mates with Ra8#.");
  });

  it("names the piece that would be won", () => {
    const position = threatPosition("4k3/8/8/3q4/8/8/8/3RK3 b - - 0 1")!;
    const threat = describeThreat(position, ev(500, ["d1d5"]), { cp: -400, mate: null });
    expect(threat?.text).toBe("The threat is Rxd5, winning the queen on d5.");
  });

  it("says so when a free move would not change much", () => {
    const position = threatPosition("4k3/8/8/8/8/8/4P3/4K3 b - - 0 1")!;
    const threat = describeThreat(position, ev(520, ["e2e4"]), now);
    expect(threat?.text).toContain("No big threat");
  });

  it("returns nothing without an engine line", () => {
    const position = threatPosition("4k3/8/8/8/8/8/4P3/4K3 b - - 0 1")!;
    expect(describeThreat(position, { lines: [] }, now)).toBeNull();
    expect(describeThreat(position, ev(0, ["a8a7"]), now)).toBeNull();
  });
});
