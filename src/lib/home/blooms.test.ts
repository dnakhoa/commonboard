import { describe, expect, it } from "vitest";
import { BLOOM_SPOTS, weekBlooms } from "./blooms";

describe("the garden's bloom bed", () => {
  it("is empty before anything is finished", () => {
    expect(weekBlooms([])).toBe(0);
    expect(weekBlooms([null, null, null])).toBe(0);
  });

  it("grows one bloom for each card finished this week", () => {
    expect(weekBlooms(["2026-12-14T03:00:00Z", null, "2026-12-15T03:00:00Z"])).toBe(2);
  });

  it("stops at the bed's spots", () => {
    const done = Array.from({ length: BLOOM_SPOTS + 3 }, () => "2026-12-14T03:00:00Z");
    expect(weekBlooms(done)).toBe(BLOOM_SPOTS);
  });
});
