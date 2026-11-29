import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { OPENINGS, detectOpening } from "./openings";
import { parsePgn } from "./pgn";

describe("opening book", () => {
  it("only contains legal lines", () => {
    for (const [name, line] of OPENINGS) {
      const chess = new Chess();
      for (const san of line.split(/\s+/).filter(Boolean)) {
        expect(() => chess.move(san), `${name}: ${san}`).not.toThrow();
      }
    }
  });

  it("recognizes the Closed Ruy Lopez and the move that left theory", () => {
    const game = parsePgn(
      "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8",
    );
    const info = detectOpening(game);
    expect(info.name).toBe("Ruy Lopez: Closed Variation");
    expect(info.bookPlies).toBe(16);
    expect(info.leftBook?.ply).toBe(17);
    expect(info.leftBook?.san).toBe("h3");
  });

  it("finds no theory for an unusual first move", () => {
    const info = detectOpening(parsePgn("1. a3 e5"));
    expect(info.bookPlies).toBe(0);
  });
});
