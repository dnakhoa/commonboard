import { describe, expect, it } from "vitest";
import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import { nextDueLabel, quietNote, railGroups, showsGroupLabels, weekStrip } from "./rail";

const TODAY = "2026-12-16"; // a Wednesday

const card = (board: string, type: ColumnType, dueOn: string | null = null, colour: BoardColour = "peach") => ({
  dueOn,
  column: { type },
  board: { id: board, colour },
});
const boards = (...ids: string[]) => ids.map((id) => ({ id }));

describe("this week on Home's rail", () => {
  it("runs Monday to Sunday of today's week, with today and the weekend marked", () => {
    const week = weekStrip([], TODAY);

    expect(week.map((day) => day.day)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(week.map((day) => day.weekday)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(week.filter((day) => day.today).map((day) => day.number)).toEqual([16]);
    expect(week.filter((day) => day.weekend).map((day) => day.number)).toEqual([19, 20]);
  });

  it("puts a dot in its board's colour for each open card due that day, at most four", () => {
    const week = weekStrip(
      [
        card("a", "todo", "2026-12-17", "sky"),
        card("b", "doing", "2026-12-17", "mint"),
        card("c", "done", "2026-12-17", "rose"),
        card("d", "set_aside", "2026-12-17", "lime"),
        ...Array.from({ length: 5 }, () => card("e", "waiting", "2026-12-18", "lavender")),
      ],
      TODAY,
    );

    expect(week[3].dots).toEqual(["sky", "mint"]);
    expect(week[4].dots).toHaveLength(4);
    expect(week[4].label).toBe("Friday, 18 December, 5 due");
    expect(week[2].label).toBe("Wednesday, 16 December, today");
  });
});

describe("the boards on Home's rail", () => {
  it("puts boards with something in doing, or due by Sunday, in motion and the rest quiet", () => {
    const groups = railGroups(
      boards("doing", "due", "late", "next-week", "idle", "finished"),
      [
        card("doing", "doing"),
        card("due", "todo", "2026-12-20"),
        card("late", "waiting", "2026-12-01"),
        card("next-week", "todo", "2026-12-21"),
        card("idle", "todo"),
        card("finished", "done", "2026-12-16"),
      ],
      TODAY,
    );

    expect(groups.inMotion.map(({ board }) => board.id)).toEqual(["late", "due", "doing"]);
    expect(groups.quiet.map((board) => board.id)).toEqual(["next-week", "idle", "finished"]);
  });

  it("orders boards in motion by their soonest due day, and keeps the given order otherwise", () => {
    const groups = railGroups(
      boards("a", "b", "c", "d"),
      [card("a", "doing"), card("b", "todo", "2026-12-18"), card("b", "todo", "2026-12-16"), card("c", "doing"), card("d", "todo", "2026-12-17")],
      TODAY,
    );

    expect(groups.inMotion).toEqual([
      { board: { id: "b" }, nextDue: { day: "2026-12-16", late: false, today: true } },
      { board: { id: "d" }, nextDue: { day: "2026-12-17", late: false, today: false } },
      { board: { id: "a" }, nextDue: null },
      { board: { id: "c" }, nextDue: null },
    ]);
  });

  it("shows the group labels only when both groups have boards", () => {
    const one = railGroups(boards("a"), [card("a", "todo")], TODAY);
    const two = railGroups(boards("a", "b"), [card("a", "todo"), card("b", "doing")], TODAY);

    expect(showsGroupLabels(one)).toBe(false);
    expect(showsGroupLabels(two)).toBe(true);
  });

  it("says when a board's next card is due", () => {
    expect(nextDueLabel({ day: "2026-12-16", late: false, today: true }).short).toBe("Today");
    expect(nextDueLabel({ day: "2026-12-18", late: false, today: false })).toEqual({
      short: "Fri",
      full: "Next card due Fri 18 Dec",
    });
    expect(nextDueLabel({ day: "2026-12-07", late: true, today: false })).toEqual({
      short: "Late",
      full: "Was due Mon 7 Dec",
    });
  });

  it("gives a quiet board the first part of its summary", () => {
    expect(quietNote("2 waiting · 6 to do")).toBe("2 waiting");
    expect(quietNote("No cards yet")).toBe("No cards yet");
  });
});
