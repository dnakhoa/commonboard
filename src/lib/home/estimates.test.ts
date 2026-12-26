import { describe, expect, it } from "vitest";
import { formatEstimate, sumEstimates } from "./estimates";

describe("estimate formatting", () => {
  it("uses minutes for short estimates and hours for longer ones", () => {
    expect(formatEstimate(25)).toBe("25m");
    expect(formatEstimate(60)).toBe("1h");
    expect(formatEstimate(90)).toBe("1h 30m");
    expect(formatEstimate(120)).toBe("2h");
  });

  it("sums provided estimates and ignores missing ones", () => {
    expect(sumEstimates([{ estimateMinutes: 25 }, { estimateMinutes: null }, { estimateMinutes: 35 }, {}])).toBe(60);
  });
});
