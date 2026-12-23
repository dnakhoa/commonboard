import { describe, expect, it } from "vitest";
import { letterWhen } from "./letters";

describe("when a letter came", () => {
  const now = new Date("2026-12-24T01:00:00Z"); // Thursday 14:00 in Auckland
  const when = (at: string) => letterWhen(at, now, "Pacific/Auckland");

  it("is a time today, by the workspace's clock", () => {
    expect(when("2026-12-23T20:20:00Z")).toBe("09:20");
  });

  it("is a day before that", () => {
    expect(when("2026-12-23T10:59:00Z")).toBe("Yesterday");
    expect(when("2026-12-21T22:00:00Z")).toBe("Tue 22 Dec");
  });
});
