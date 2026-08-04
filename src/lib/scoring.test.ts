import { describe, expect, it } from "vitest";
import { rankCandidates, scoreCandidate } from "./scoring";

describe("scoreCandidate", () => {
  it("computes max and average", () => {
    expect(scoreCandidate([600, 900, 1200])).toEqual({
      maxSeconds: 1200,
      avgSeconds: 900,
    });
  });
});

describe("rankCandidates", () => {
  it("prefers lower max time, then lower average", () => {
    const ranked = rankCandidates([
      { id: "a", timesSeconds: [600, 1800] }, // max 1800 avg 1200
      { id: "b", timesSeconds: [1000, 1100] }, // max 1100 avg 1050
      { id: "c", timesSeconds: [900, 1000] }, // max 1000 avg 950
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["c", "b", "a"]);
  });
});
