import { describe, expect, it } from "vitest";
import { forkAt, hangingPiece, lineTacticAt, mateThreat } from "./tactics";

describe("forkAt", () => {
  it("finds a knight that hits the king and a rook", () => {
    const targets = forkAt("r3k3/2N5/8/8/8/8/8/4K3 b q - 1 1", "c7");
    expect(targets?.map((t) => t.square).sort()).toEqual(["a8", "e8"]);
  });

  it("is not a fork when the forking piece can simply be taken", () => {
    expect(forkAt("r2qk3/2N5/8/8/8/8/8/4K3 b q - 1 1", "c7")).toBeNull();
  });
});

describe("lineTacticAt", () => {
  it("finds a pin against the king", () => {
    const tactic = lineTacticAt("4k3/3n4/8/1B6/8/8/8/4K3 b - - 0 1", "b5");
    expect(tactic).toMatchObject({ kind: "pin", front: { square: "d7" } });
  });

  it("finds a skewer through the king", () => {
    // Nothing behind the king on this line.
    expect(lineTacticAt("1r6/8/8/8/4k3/8/8/1Q4K1 b - - 0 1", "b1")).toBeNull();
    expect(lineTacticAt("8/1r6/8/3k4/8/8/6B1/4K3 b - - 0 1", "g2")).toMatchObject({
      kind: "skewer",
      front: { square: "d5" },
      behind: { square: "b7" },
    });
  });
});

describe("mateThreat", () => {
  it("sees the back-rank mate that would follow", () => {
    expect(mateThreat("6k1/5ppp/8/8/8/8/8/R3K3 b - - 0 1", "w")).toEqual({
      from: "a1",
      to: "a8",
    });
  });

  it("finds nothing when there is no mate", () => {
    expect(mateThreat("6k1/5pp1/7p/8/8/8/8/R3K3 b - - 0 1", "w")).toBeNull();
  });
});

describe("hangingPiece", () => {
  it("names the piece that can be won and who takes it", () => {
    expect(hangingPiece("4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1", "b")).toMatchObject({
      square: "d5",
      type: "q",
      attacker: "d1",
    });
  });

  it("returns nothing for a defended even trade", () => {
    expect(hangingPiece("3rk3/8/8/3r4/8/8/8/3RK3 w - - 0 1", "b")).toBeNull();
  });
});

describe("lineTacticAt with queens", () => {
  it("does not call a defended queen behind a piece a pin", () => {
    expect(lineTacticAt("4k3/8/8/3q4/3N4/8/8/3QK3 w - - 0 1", "d5")).toBeNull();
  });

  it("still calls it a pin when the queen behind is undefended", () => {
    expect(lineTacticAt("7k/8/8/3q4/3N4/8/8/3Q3K b - - 0 1", "d5")).toMatchObject({ kind: "pin" });
  });
});
