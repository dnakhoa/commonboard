import { describe, expect, it } from "vitest";
import { TIMELINE_DAYS, timelineDays, timelineMark } from "./timeline";

const start = "2026-12-07";

describe("a board's timeline", () => {
  it("draws a bar from the start day through the due day", () => {
    expect(timelineMark({ startOn: "2026-12-09", dueOn: "2026-12-11" }, start)).toEqual({
      kind: "bar",
      from: 2,
      to: 5,
      cutStart: false,
      cutEnd: false,
    });
  });

  it("cuts a bar at the window's edges", () => {
    expect(timelineMark({ startOn: "2026-12-01", dueOn: "2027-02-01" }, start)).toEqual({
      kind: "bar",
      from: 0,
      to: TIMELINE_DAYS,
      cutStart: true,
      cutEnd: true,
    });
  });

  it("marks a due day alone with a diamond, and says when a card is outside the window", () => {
    expect(timelineMark({ startOn: null, dueOn: "2026-12-10" }, start)).toEqual({ kind: "diamond", at: 3 });
    expect(timelineMark({ startOn: null, dueOn: "2027-03-01" }, start)).toEqual({ kind: "outside" });
    expect(timelineMark({ startOn: null, dueOn: null }, start)).toBeNull();
  });

  it("lists four weeks of days", () => {
    const days = timelineDays(start);
    expect(days).toHaveLength(28);
    expect(days.at(-1)).toBe("2027-01-03");
  });
});
