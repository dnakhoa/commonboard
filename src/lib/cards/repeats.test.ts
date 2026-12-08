import { describe, expect, it } from "vitest";
import { backText, isRepeatDay, repeatDots } from "./repeats";

// Wednesday 9 December 2026.
const today = "2026-12-09";

describe("repeating cards", () => {
  it("knows which days each rule is due on", () => {
    expect(isRepeatDay("weekdays", "2026-12-12", today)).toBe(false); // Saturday
    expect(isRepeatDay("weekdays", "2026-12-14", today)).toBe(true); // Monday
    expect(isRepeatDay("weekly", "2026-12-16", "2026-12-02")).toBe(true); // both Wednesdays
    expect(isRepeatDay("weekly", "2026-12-15", "2026-12-02")).toBe(false);
  });

  it("shows two weeks of days: done, missed, not due, and today", () => {
    const dots = repeatDots("weekdays", ["2026-12-07", "2026-12-08"], today, "2026-11-01", false);
    expect(dots).toHaveLength(14);
    expect(dots[0].day).toBe("2026-11-26");
    expect(dots.slice(-5).map((dot) => dot.kind)).toEqual(["off", "off", "done", "done", "now"]);
    expect(dots[dots.length - 2].label).toBe("Tue 8 Dec: done");
    expect(dots.find((dot) => dot.day === "2026-12-04")?.kind).toBe("miss"); // a Friday
  });

  it("counts nothing as missed before the card was made", () => {
    const dots = repeatDots("daily", [], today, "2026-12-08", true);
    expect(dots.slice(-3).map((dot) => dot.kind)).toEqual(["off", "miss", "done"]);
  });

  it("says when a done card comes back", () => {
    expect(backText("2026-12-10", today)).toBe("Back tomorrow");
    expect(backText("2026-12-14", today)).toBe("Back Mon 14 Dec");
  });
});
