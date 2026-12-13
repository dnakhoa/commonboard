import { describe, expect, it } from "vitest";
import { cairnStones } from "./cairn";

describe("the cairn in Home's garden", () => {
  it("is its base stone alone while nothing on My Day is finished", () => {
    expect(cairnStones([], "2026-12-14", "UTC")).toBe(0);
    expect(cairnStones([null, null], "2026-12-14", "UTC")).toBe(0);
  });

  it("adds a stone for each My Day card finished today, on the workspace's clock", () => {
    // 22:30 UTC on the 13th is already the 14th in Sydney.
    expect(cairnStones(["2026-12-13T22:30:00Z", null], "2026-12-14", "Australia/Sydney")).toBe(1);
    expect(cairnStones(["2026-12-13T22:30:00Z", null], "2026-12-14", "UTC")).toBe(0);
  });

  it("stands whole at three", () => {
    const done = Array.from({ length: 4 }, () => "2026-12-14T03:00:00Z");
    expect(cairnStones(done, "2026-12-14", "UTC")).toBe(3);
  });
});
