import { describe, expect, it } from "vitest";
import { FEELINGS, closedLine, closedStreak, closingStamp, feltLine, lineCount, stillOpen } from "./close-day";

const card = (id: string, type: "todo" | "done" = "todo", dueOn: string | null = null) => ({
  id,
  title: id,
  dueOn,
  board: { name: "Personal to-dos", colour: "mint" as const },
  column: { type },
});

describe("Closing the day", () => {
  it("lists the open My Day picks and then the open evening picks, with where each comes from", () => {
    const work = [card("Pay rent", "todo", "2026-12-12"), card("Stretch", "done"), card("Call mum"), card("Dentist")];
    const open = stillOpen(work, { day: ["Pay rent", "Stretch", "Dentist"], evening: ["Call mum", "Gone"] });

    expect(open.map((o) => [o.card.id, o.part, o.meta])).toEqual([
      ["Pay rent", "day", "Personal to-dos · due Sat 12 Dec"],
      ["Dentist", "day", "Personal to-dos"],
      ["Call mum", "evening", "Personal to-dos · this evening"],
    ]);
  });

  it("names five feelings by their words", () => {
    expect(FEELINGS.map((f) => f.word)).toEqual(["Calm", "Good", "Tired", "Meh", "Stressed"]);
    expect(FEELINGS.map((f) => f.face)).toEqual(["feel-calm", "feel-good", "feel-tired", "feel-meh", "feel-stressed"]);
    expect(feltLine("tired")).toBe("Today felt tired");
  });

  it("shows the count only near the 80-character limit", () => {
    expect(lineCount("x".repeat(59))).toBeNull();
    expect(lineCount("x".repeat(60))).toBe("60/80");
    expect(lineCount("x".repeat(80))).toBe("80/80");
  });

  it("says what tomorrow starts with", () => {
    expect(closedLine(2)).toBe("Nothing more tonight. Tomorrow starts with what you kept.");
    expect(closedLine(0)).toBe("Nothing more tonight. Tomorrow starts fresh.");
  });

  it("stamps the closing with the day and the time on the workspace's clock", () => {
    const now = new Date("2026-12-09T10:30:00Z");
    expect(closingStamp(now, "Australia/Sydney")).toEqual({
      long: "Wednesday 9 December · 9:30 pm",
      short: "Wed 9 Dec · 9:30 pm",
    });
  });
});

describe("closedStreak", () => {
  it("counts back from a closed today", () => {
    expect(closedStreak(["2026-12-24", "2026-12-23", "2026-12-22"], "2026-12-24")).toBe(3);
  });

  it("waits for today while it is still open", () => {
    expect(closedStreak(["2026-12-23", "2026-12-22"], "2026-12-24")).toBe(2);
  });

  it("breaks at the first day without a closing", () => {
    expect(closedStreak(["2026-12-23", "2026-12-21"], "2026-12-24")).toBe(1);
  });

  it("is zero with nothing closed", () => {
    expect(closedStreak([], "2026-12-24")).toBe(0);
  });

  it("crosses a month", () => {
    expect(closedStreak(["2026-12-01", "2026-11-30", "2026-11-29"], "2026-12-01")).toBe(3);
  });
});
