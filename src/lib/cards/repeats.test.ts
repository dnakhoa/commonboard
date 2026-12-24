import { describe, expect, it } from "vitest";
import { afterNext, backText, isRepeatDay, repeatDots, repeatText } from "./repeats";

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
    const dots = repeatDots("weekdays", ["2026-12-07", "2026-12-08"], today, { made: "2026-11-01", due: null }, false);
    expect(dots).toHaveLength(14);
    expect(dots[0].day).toBe("2026-11-26");
    expect(dots.slice(-5).map((dot) => dot.kind)).toEqual(["off", "off", "done", "done", "now"]);
    expect(dots[dots.length - 2].label).toBe("Tue 8 Dec: done");
    expect(dots.find((dot) => dot.day === "2026-12-04")?.kind).toBe("miss"); // a Friday
  });

  it("counts nothing as missed before the card was made", () => {
    const dots = repeatDots("daily", [], today, { made: "2026-12-08", due: null }, true);
    expect(dots.slice(-3).map((dot) => dot.kind)).toEqual(["off", "miss", "done"]);
  });

  it("holds a weekly card to the weekday it is due, not the one it was made on", () => {
    // Made on Thursday 19 November, due on Fridays.
    const card = { made: "2026-11-19", due: "2026-12-11" };
    const missed = (doneDays: string[]) =>
      repeatDots("weekly", doneDays, today, card, false)
        .filter((dot) => dot.kind === "miss")
        .map((dot) => dot.day);
    expect(missed([])).toEqual(["2026-11-27", "2026-12-04"]);
    expect(missed(["2026-12-04"])).toEqual(["2026-11-27"]);
    expect(missed(["2026-12-03"])).toEqual(["2026-11-27"]); // a day early is not a miss
  });

  it("says when a done card comes back", () => {
    expect(backText("2026-12-10", today)).toBe("Back tomorrow");
    expect(backText("2026-12-14", today)).toBe("Back Mon 14 Dec");
  });

  it("names each rule, and how long after done an after card comes back", () => {
    expect(repeatText("weekdays", null)).toBe("Every weekday");
    expect(repeatText("weekly", null)).toBe("Every week");
    expect(repeatText("weekly", null, "2026-12-11")).toBe("Every Friday");
    expect(repeatText("daily", null, "2026-12-11")).toBe("Every day");
    expect(repeatText("after", 5)).toBe("5 days after done");
    expect(repeatText("after", 1)).toBe("A day after done");
    expect(repeatText("after", 7)).toBe("A week after done");
    expect(repeatText("after", 14)).toBe("Two weeks after done");
    expect(repeatText("after", 30)).toBe("A month after done");
    expect(repeatText("after", 21)).toBe("21 days after done");
  });

  it("says when an after card is next back: from today while open, its planned day once done", () => {
    expect(afterNext({ days: 5, comesBackOn: null }, today)).toEqual({ ready: true, back: "Mon 14 Dec" });
    expect(afterNext({ days: 5, comesBackOn: "2026-12-10" }, today)).toEqual({ ready: false, back: "Back tomorrow" });
    expect(afterNext({ days: 5, comesBackOn: "2026-12-14" }, today)).toEqual({ ready: false, back: "Back Mon 14 Dec" });
  });
});
