import { describe, expect, it } from "vitest";
import { moveTalk } from "./talk";
import type { TalkInput } from "./talk";

const queenBlunder: TalkInput = {
  uci: "d1d5",
  color: "w",
  fenBefore: "4k3/8/4p3/8/8/8/8/3QK3 w - - 0 1",
  fenAfter: "4k3/8/4p3/3Q4/8/8/8/4K3 b - - 0 1",
  classification: "blunder",
  bestUci: "e1e2",
  ply: 3,
};

const fork: TalkInput = {
  uci: "d5c7",
  color: "w",
  fenBefore: "r3k3/8/8/3N4/8/8/8/4K3 w q - 0 1",
  fenAfter: "r3k3/2N5/8/8/8/8/8/4K3 b q - 1 1",
  classification: "best",
  bestUci: "d5c7",
  ply: 4,
};

describe("moveTalk", () => {
  it("points at a piece that was left to be taken", () => {
    const talk = moveTalk(queenBlunder);
    expect(talk?.text).toContain("queen on d5");
    expect(talk?.squares).toEqual(["d5"]);
    expect(talk?.arrows).toEqual([{ from: "e6", to: "d5", tone: "threat" }]);
  });

  it("praises a fork and lights up both targets", () => {
    const talk = moveTalk(fork);
    expect(talk?.text.toLowerCase()).toContain("fork");
    expect(talk?.squares).toEqual(expect.arrayContaining(["c7", "a8", "e8"]));
  });

  it("does not praise a move that was judged as a mistake", () => {
    expect(moveTalk({ ...fork, classification: "mistake" })).toBeNull();
  });

  it("says the same thing about the same move every time", () => {
    expect(moveTalk(queenBlunder)).toEqual(moveTalk(queenBlunder));
  });

  it("stays quiet when there is nothing concrete to say", () => {
    expect(
      moveTalk({
        ...fork,
        uci: "e1d2",
        fenBefore: "4k3/8/8/8/8/8/8/4K3 w - - 0 1",
        fenAfter: "4k3/8/8/8/8/8/3K4/8 b - - 1 1",
      }),
    ).toBeNull();
  });
});
