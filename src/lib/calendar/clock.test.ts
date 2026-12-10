import { describe, expect, it } from "vitest";
import { clockIn } from "./clock";

describe("clockIn", () => {
  it("reads the hour and minute on the workspace's clock, not the server's", () => {
    // 06:30 UTC is 17:30 in Melbourne (daylight time) and 06:30 in London (GMT in December).
    const now = new Date("2026-12-09T06:30:00Z");
    expect(clockIn(now, "Australia/Melbourne")).toEqual({ hour: 17, minute: 30, minutes: 17 * 60 + 30 });
    expect(clockIn(now, "Europe/London")).toEqual({ hour: 6, minute: 30, minutes: 6 * 60 + 30 });
  });

  it("counts midnight as hour 0, not 24", () => {
    expect(clockIn(new Date("2026-12-09T13:00:00Z"), "Australia/Melbourne")).toEqual({ hour: 0, minute: 0, minutes: 0 });
  });
});
