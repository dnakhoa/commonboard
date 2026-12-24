import { describe, expect, it } from "vitest";
import type { ColumnType } from "@/lib/boards/column-types";
import { greeting, todaySections } from "./today";

describe("greeting", () => {
  it("says the day and the time of day where the workspace is", () => {
    // 07:30 UTC is 20:30 in Auckland (NZDT, UTC+13) on the same day.
    expect(greeting(new Date("2026-12-08T07:30:00Z"), "Pacific/Auckland", "Mara")).toEqual({
      day: "Tuesday 8 December",
      hello: "Good evening, Mara",
    });
  });

  it("turns over the day by the workspace's clock, not the server's", () => {
    // 23:30 UTC on the 7th is already the 8th, 10:30 in the morning, in Melbourne (UTC+11).
    expect(greeting(new Date("2026-12-07T23:30:00Z"), "Australia/Melbourne", null)).toEqual({
      day: "Tuesday 8 December",
      hello: "Good morning",
    });
  });

  it("says afternoon from noon", () => {
    expect(greeting(new Date("2026-12-08T12:00:00Z"), "UTC", "Mai").hello).toBe("Good afternoon, Mai");
  });

  it("says evening from five, when This evening comes first", () => {
    expect(greeting(new Date("2026-12-08T16:59:00Z"), "UTC", null).hello).toBe("Good afternoon");
    expect(greeting(new Date("2026-12-08T17:00:00Z"), "UTC", null).hello).toBe("Good evening");
  });

  it("keeps quiet from midnight until five, then says morning", () => {
    expect(greeting(new Date("2026-12-08T23:59:00Z"), "UTC", "Mai").hello).toBe("Good evening, Mai");
    expect(greeting(new Date("2026-12-08T00:00:00Z"), "UTC", "Mai").hello).toBe("Quiet hours");
    expect(greeting(new Date("2026-12-08T04:59:00Z"), "UTC", null).hello).toBe("Quiet hours");
    expect(greeting(new Date("2026-12-08T05:00:00Z"), "UTC", "Mai").hello).toBe("Good morning, Mai");
  });
});

function card(title: string, type: ColumnType, finishedAt: string | null = null) {
  return { title, finishedAt, column: { type } };
}

describe("today's sections", () => {
  const now = new Date("2026-12-08T10:00:00Z");

  it("splits cards into doing, waiting, the next few to do, and this week's done", () => {
    const sections = todaySections(
      [
        card("Draft chapter", "doing"),
        card("Reply from supervisor", "waiting"),
        card("Read A", "todo"),
        card("Read B", "todo"),
        card("Read C", "todo"),
        card("Read D", "todo"),
        card("Read E", "todo"),
        card("Old win", "done", "2026-11-20T10:00:00Z"),
        card("Yesterday's win", "done", "2026-12-07T10:00:00Z"),
        card("Monday's win", "done", "2026-12-06T09:00:00Z"),
        card("Not now", "set_aside"),
      ],
      now,
    );

    expect(sections.doing.map((c) => c.title)).toEqual(["Draft chapter"]);
    expect(sections.waiting.map((c) => c.title)).toEqual(["Reply from supervisor"]);
    expect(sections.upNext.map((c) => c.title)).toEqual(["Read A", "Read B", "Read C", "Read D"]);
    expect(sections.toDoCount).toBe(5);
    // Newest first, and only the last seven days.
    expect(sections.doneThisWeek.map((c) => c.title)).toEqual(["Yesterday's win", "Monday's win"]);
  });

  it("leave out what somebody else is doing, and keep what nobody has", () => {
    const now = new Date("2026-12-24T00:00:00Z");
    const card = (id: string, type: "doing" | "waiting" | "todo", assigneeId: string | null) => ({
      id,
      finishedAt: null,
      assigneeId,
      column: { type },
    });
    const cards = [
      card("mine", "doing", "me"),
      card("toms", "doing", "tom"),
      card("nobodys", "doing", null),
      card("ines-waits", "waiting", "ines"),
      card("toms-next", "todo", "tom"),
    ];
    const sections = todaySections(cards, now, "me");
    expect(sections.doing.map(({ id }) => id)).toEqual(["mine", "nobodys"]);
    expect(sections.waiting).toEqual([]);
    expect(sections.upNext.map(({ id }) => id)).toEqual(["toms-next"]);
    expect(todaySections(cards, now).doing).toHaveLength(3);
  });
});
