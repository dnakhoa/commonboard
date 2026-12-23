import { describe, expect, it } from "vitest";
import type { ColumnType } from "@/lib/boards/column-types";
import {
  calendarHref,
  cardsByDay,
  dueChoices,
  dueText,
  isDay,
  isOverdue,
  longDay,
  monthGrid,
  monthLabel,
  readCalendarQuery,
  shortDay,
  todayIn,
  undatedCards,
  weekDays,
  weekLabel,
} from "./calendar";

describe("days", () => {
  it("takes today from the workspace's clock", () => {
    // 23:30 UTC on the 8th is already the 9th in Melbourne (UTC+11).
    expect(todayIn(new Date("2026-12-08T23:30:00Z"), "Australia/Melbourne")).toBe("2026-12-09");
    expect(todayIn(new Date("2026-12-08T23:30:00Z"), "UTC")).toBe("2026-12-08");
  });

  it("knows a real day from a malformed one", () => {
    expect(isDay("2026-12-09")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("2026-13-01")).toBe(false);
    expect(isDay("2026-12-32")).toBe(false);
    expect(isDay("2026-12-9")).toBe(false);
    expect(isDay("next week")).toBe(false);
  });

  it("writes days the way cards do", () => {
    expect(shortDay("2026-12-10")).toBe("Thu 10 Dec");
    expect(longDay("2026-12-09")).toBe("Wednesday, 9 December");
    expect(monthLabel("2026-12-01")).toBe("December 2026");
  });
});

describe("weeks and months", () => {
  it("runs a week Monday to Sunday", () => {
    expect(weekDays("2026-12-07")).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ]);
  });

  it("names a week by its first and last day", () => {
    expect(weekLabel("2026-12-07")).toBe("7 – 13 December 2026");
    expect(weekLabel("2026-11-30")).toBe("30 Nov – 6 Dec 2026");
    expect(weekLabel("2026-12-28")).toBe("28 Dec 2026 – 3 Jan 2027");
  });

  it("covers a month in whole weeks", () => {
    const december = monthGrid("2026-12-01");
    expect(december).toHaveLength(35);
    expect(december[0]).toBe("2026-11-30");
    expect(december.at(-1)).toBe("2027-01-03");
    // February 2027 starts on a Monday and fills exactly four weeks.
    expect(monthGrid("2027-02-01")).toHaveLength(28);
    // August 2026 starts on a Saturday and needs six.
    expect(monthGrid("2026-08-01")).toHaveLength(42);
  });
});

describe("the calendar's link", () => {
  const today = "2026-12-09";

  it("shows this week when it asks for nothing", () => {
    expect(readCalendarQuery({}, today)).toEqual({ view: "week", start: "2026-12-07", board: null });
  });

  it("opens the week or month a date falls in, for one board", () => {
    expect(readCalendarQuery({ view: "month", date: "2027-01-20", board: "PHD" }, today)).toEqual({
      view: "month",
      start: "2027-01-01",
      board: "PHD",
    });
    expect(readCalendarQuery({ date: "2027-01-20" }, today).start).toBe("2027-01-18");
  });

  it("reads a malformed link as this week", () => {
    expect(readCalendarQuery({ view: "year", date: "soon", board: ["A", "B"] }, today)).toEqual({
      view: "week",
      start: "2026-12-07",
      board: null,
    });
  });

  it("leaves the defaults out of the link it writes", () => {
    expect(calendarHref({ view: "week", start: "2026-12-07", board: null }, today)).toBe("/calendar");
    expect(calendarHref({ view: "month", start: "2026-12-01", board: null }, today)).toBe("/calendar?view=month");
    expect(calendarHref({ view: "week", start: "2026-12-14", board: "PHD" }, today)).toBe(
      "/calendar?date=2026-12-14&board=PHD",
    );
  });
});

describe("cards on the calendar", () => {
  function card(title: string, type: ColumnType, dueOn: string | null) {
    return { title, dueOn, column: { type } };
  }

  it("offers today, tomorrow, next Monday and no date", () => {
    expect(dueChoices("2026-12-09")).toEqual([
      { label: "Today", day: "2026-12-09" },
      { label: "Tomorrow", day: "2026-12-10" },
      { label: "Next Monday", day: "2026-12-14" },
      { label: "No date", day: null },
    ]);
  });

  it("says where a card went", () => {
    expect(dueText("Pay rent", "2026-12-12")).toBe("Moved “Pay rent” to Sat 12 Dec");
    expect(dueText("Pay rent", null)).toBe("Took the date off “Pay rent”");
  });

  it("calls only open cards past their day overdue", () => {
    const today = "2026-12-09";
    expect(isOverdue(card("Renew passport", "todo", "2026-12-07"), today)).toBe(true);
    expect(isOverdue(card("Ethics form", "waiting", "2026-12-08"), today)).toBe(true);
    expect(isOverdue(card("Notes", "doing", "2026-12-09"), today)).toBe(false);
    expect(isOverdue(card("Grocery run", "done", "2026-12-07"), today)).toBe(false);
    expect(isOverdue(card("Old idea", "set_aside", "2026-12-01"), today)).toBe(false);
    expect(isOverdue(card("Someday", "todo", null), today)).toBe(false);
  });

  it("puts each day's cards in hand first and history last", () => {
    const days = cardsByDay([
      card("Grocery run", "done", "2026-12-07"),
      card("Renew passport", "todo", "2026-12-07"),
      card("Notes", "doing", "2026-12-07"),
      card("Pay rent", "todo", "2026-12-12"),
      card("Someday", "todo", null),
    ]);
    expect(days.get("2026-12-07")?.map((each) => each.title)).toEqual(["Notes", "Renew passport", "Grocery run"]);
    expect(days.get("2026-12-12")?.map((each) => each.title)).toEqual(["Pay rent"]);
    expect([...days.keys()]).not.toContain(null);
  });

  it("keeps the open cards with no day for the No date tray", () => {
    const cards = [
      card("Fix the bike brakes", "todo", null),
      card("Old idea", "set_aside", null),
      card("Finished thing", "done", null),
      card("Pay rent", "todo", "2026-12-12"),
    ];
    expect(undatedCards(cards).map((each) => each.title)).toEqual(["Fix the bike brakes"]);
  });
});
