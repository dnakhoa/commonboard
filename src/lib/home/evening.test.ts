import { describe, expect, it } from "vitest";
import { planOrder } from "./evening";

describe("planOrder", () => {
  it("puts My Day first until five in the afternoon where the workspace is", () => {
    // 05:59 UTC is 16:59 in Melbourne (AEDT, UTC+11).
    expect(planOrder(new Date("2026-12-09T05:59:00Z"), "Australia/Melbourne")).toEqual(["day", "evening"]);
  });

  it("puts This evening first from five", () => {
    // 06:00 UTC is 17:00 in Melbourne.
    expect(planOrder(new Date("2026-12-09T06:00:00Z"), "Australia/Melbourne")).toEqual(["evening", "day"]);
    expect(planOrder(new Date("2026-12-09T12:59:00Z"), "Australia/Melbourne")).toEqual(["evening", "day"]);
  });

  it("starts a new day with My Day first after midnight", () => {
    // 13:00 UTC is 00:00 on the 10th in Melbourne.
    expect(planOrder(new Date("2026-12-09T13:00:00Z"), "Australia/Melbourne")).toEqual(["day", "evening"]);
  });

  it("reads the workspace's clock, not the server's", () => {
    // 17:30 UTC is 09:30 in Los Angeles (UTC-8).
    expect(planOrder(new Date("2026-12-09T17:30:00Z"), "America/Los_Angeles")).toEqual(["day", "evening"]);
    expect(planOrder(new Date("2026-12-09T17:30:00Z"), "UTC")).toEqual(["evening", "day"]);
  });
});
