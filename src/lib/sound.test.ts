import { describe, expect, it } from "vitest";
import { soundForSan } from "./sound";

describe("soundForSan", () => {
  it("picks a sound for each kind of move", () => {
    expect(soundForSan("e4")).toBe("move");
    expect(soundForSan("Nxe5")).toBe("capture");
    expect(soundForSan("Bb5+")).toBe("check");
    expect(soundForSan("Qxf7#")).toBe("checkmate");
    expect(soundForSan("O-O-O")).toBe("castle");
    expect(soundForSan("e8=Q+")).toBe("promote");
  });
});
