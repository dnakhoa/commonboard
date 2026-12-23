import { describe, expect, it } from "vitest";
import { daysAfter, daysText, TIMELINE_DAYS, timelineDays, timelineMark } from "./timeline";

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

describe("moving a card on the timeline", () => {
  const card = { startOn: "2026-12-30", dueOn: "2027-01-02" };

  it("moves both days together, into the next year too", () => {
    expect(daysAfter(card, "all", 3)).toEqual({ startOn: "2027-01-02", dueOn: "2027-01-05" });
    expect(daysAfter({ startOn: null, dueOn: "2027-01-02" }, "all", -3)).toEqual({ startOn: null, dueOn: "2026-12-30" });
  });

  it("stretches from either end, and neither end passes the other", () => {
    expect(daysAfter(card, "start", -2)).toEqual({ startOn: "2026-12-28", dueOn: "2027-01-02" });
    expect(daysAfter(card, "due", 2)).toEqual({ startOn: "2026-12-30", dueOn: "2027-01-04" });
    expect(daysAfter(card, "start", 9)).toEqual({ startOn: "2027-01-02", dueOn: "2027-01-02" });
    expect(daysAfter(card, "due", -9)).toEqual({ startOn: "2026-12-30", dueOn: "2026-12-30" });
  });

  it("pulls the other day out of a card that has only one", () => {
    const due = { startOn: null, dueOn: "2027-01-02" };
    expect(daysAfter(due, "start", -2)).toEqual({ startOn: "2026-12-31", dueOn: "2027-01-02" });
    expect(daysAfter(due, "start", 1)).toEqual(due);
    const starts = { startOn: "2027-01-02", dueOn: null };
    expect(daysAfter(starts, "due", 2)).toEqual({ startOn: "2027-01-02", dueOn: "2027-01-04" });
    expect(daysAfter(starts, "due", -1)).toEqual(starts);
  });

  it("says the days in words", () => {
    expect(daysText(card)).toBe("Wed 30 Dec to Sat 2 Jan");
    expect(daysText({ startOn: "2027-01-02", dueOn: "2027-01-02" })).toBe("On Sat 2 Jan");
    expect(daysText({ startOn: null, dueOn: "2027-01-02" })).toBe("Due Sat 2 Jan");
    expect(daysText({ startOn: "2027-01-02", dueOn: null })).toBe("Starts Sat 2 Jan");
  });
});
