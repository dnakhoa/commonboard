import { describe, expect, it } from "vitest";
import type { ColumnType } from "@/lib/boards/column-types";
import {
  cardsToList,
  checklistLabel,
  dueBucket,
  dueLabel,
  emptyListText,
  groupList,
  type ListCard,
  listHref,
  readListQuery,
  repeatLabel,
} from "./list";

// A Wednesday; its week runs Mon 7 to Sun 13 December.
const today = "2026-12-09";

const thesis: ListCard["board"] = { id: "b1", code: "1a2b3c4d", name: "Thesis", icon: "📚" };
const home: ListCard["board"] = { id: "b2", code: "5e6f7a8b", name: "Home", icon: null };

function card(title: string, type: ColumnType, dueOn: string | null = null, board = thesis) {
  return { title, dueOn, board, column: { type } };
}

const titles = (cards: { title: string }[]) => cards.map((each) => each.title);

describe("the list link", () => {
  it("reads an empty link as every open card, by board", () => {
    expect(readListQuery({})).toEqual({ group: "board", board: null, finished: false });
  });

  it("reads a grouping, a board and finished cards", () => {
    expect(readListQuery({ group: "due", board: "1a2b3c4d", finished: "1" })).toEqual({
      group: "due",
      board: "1a2b3c4d",
      finished: true,
    });
    expect(readListQuery({ group: "type", finished: "true" })).toMatchObject({ group: "type", finished: true });
  });

  it("reads a malformed link as the default", () => {
    expect(readListQuery({ group: "person", board: ["a", "b"], finished: "yes" })).toEqual({
      group: "board",
      board: null,
      finished: false,
    });
    expect(readListQuery({ board: "   " }).board).toBeNull();
  });

  it("writes only what isn't the default, and reads back what it wrote", () => {
    expect(listHref({ group: "board", board: null, finished: false })).toBe("/list");
    const query = { group: "type", board: "1a2b3c4d", finished: true } as const;
    expect(listHref(query)).toBe("/list?group=type&board=1a2b3c4d&finished=1");
    const search = new URLSearchParams(listHref(query).split("?")[1]);
    expect(readListQuery(Object.fromEntries(search))).toEqual(query);
  });
});

describe("which cards are listed", () => {
  const cards = [
    card("Draft", "doing"),
    card("Submitted", "done"),
    card("Dropped", "set_aside"),
    card("Groceries", "todo", null, home),
  ];

  it("leaves out done and set-aside cards unless asked, and counts them", () => {
    expect(cardsToList(cards, { board: null, finished: false })).toEqual({
      shown: [cards[0], cards[3]],
      hidden: 2,
    });
    expect(cardsToList(cards, { board: null, finished: true })).toEqual({ shown: cards, hidden: 0 });
  });

  it("keeps to one board when one is chosen", () => {
    expect(titles(cardsToList(cards, { board: home.code, finished: true }).shown)).toEqual(["Groceries"]);
    expect(cardsToList(cards, { board: thesis.code, finished: false }).hidden).toBe(2);
  });
});

describe("when a card is due", () => {
  it("sorts open cards by their day, Monday-start weeks", () => {
    expect(dueBucket(card("a", "todo", "2026-12-08"), today)).toBe("overdue");
    expect(dueBucket(card("a", "todo", today), today)).toBe("today");
    expect(dueBucket(card("a", "todo", "2026-12-13"), today)).toBe("this_week");
    expect(dueBucket(card("a", "todo", "2026-12-14"), today)).toBe("next_week");
    expect(dueBucket(card("a", "todo", "2026-12-20"), today)).toBe("next_week");
    expect(dueBucket(card("a", "todo", "2026-12-21"), today)).toBe("later");
    expect(dueBucket(card("a", "waiting"), today)).toBe("none");
  });

  it("calls done and set-aside cards finished, never overdue", () => {
    expect(dueBucket(card("a", "done", "2026-12-01"), today)).toBe("finished");
    expect(dueBucket(card("a", "set_aside", "2026-12-01"), today)).toBe("finished");
    expect(dueBucket(card("a", "done"), today)).toBe("finished");
  });

  it("has no 'later this week' on a Sunday", () => {
    expect(dueBucket(card("a", "todo", "2026-12-14"), "2026-12-13")).toBe("next_week");
  });

  it("says the day, or that it was due", () => {
    const open = { dueOn: "2026-12-10", repeats: null, column: { type: "todo" as const } };
    expect(dueLabel(open, today)).toEqual({ text: "Thu 10 Dec", late: false });
    expect(dueLabel({ ...open, dueOn: "2026-12-07" }, today)).toEqual({ text: "Was due Mon 7 Dec", late: true });
    expect(dueLabel({ ...open, dueOn: "2026-12-07", column: { type: "done" } }, today)).toEqual({
      text: "Mon 7 Dec",
      late: false,
    });
  });

  it("says how an undated card repeats, or nothing", () => {
    const undated = { dueOn: null, repeats: null, column: { type: "todo" as const } };
    expect(dueLabel(undated, today)).toBeNull();
    expect(dueLabel({ ...undated, repeats: "weekdays" }, today)).toEqual({ text: "Every weekday", late: false });
    expect(repeatLabel("daily")).toBe("Repeats every day");
    expect(dueLabel({ ...undated, repeats: "after", repeatDays: 5 }, today)).toEqual({
      text: "5 days after done",
      late: false,
    });
    expect(repeatLabel("after", 7)).toBe("Repeats a week after done");
  });
});

describe("groups", () => {
  const cards = [
    card("Read chapter", "todo", null),
    card("Email supervisor", "doing", "2026-12-12"),
    card("Fix sink", "waiting", "2026-12-08", home),
    card("Outline", "todo", "2026-12-10"),
    card("Book flights", "todo", "2027-01-05", home),
    card("Submit form", "done", "2026-12-01"),
  ];

  it("groups by board in the order the boards come, soonest due first", () => {
    const groups = groupList(cards, "board", today);
    expect(groups.map((group) => [group.label, titles(group.cards)])).toEqual([
      ["Thesis", ["Submit form", "Outline", "Email supervisor", "Read chapter"]],
      ["Home", ["Fix sink", "Book flights"]],
    ]);
    expect(groups[0]).toMatchObject({ key: "b1", board: thesis, type: null });
  });

  it("groups by column type, what's in hand first, leaving out empty types", () => {
    const groups = groupList(cards, "type", today);
    expect(groups.map((group) => [group.label, group.type, titles(group.cards)])).toEqual([
      ["Doing", "doing", ["Email supervisor"]],
      ["Waiting", "waiting", ["Fix sink"]],
      ["To do", "todo", ["Outline", "Book flights", "Read chapter"]],
      ["Done", "done", ["Submit form"]],
    ]);
  });

  it("groups by due, overdue first and undated last", () => {
    const groups = groupList(cards, "due", today);
    expect(groups.map((group) => [group.label, titles(group.cards)])).toEqual([
      ["Overdue", ["Fix sink"]],
      ["Later this week", ["Outline", "Email supervisor"]],
      ["Later", ["Book flights"]],
      ["Finished", ["Submit form"]],
      ["No date", ["Read chapter"]],
    ]);
  });

  it("has no groups for no cards", () => {
    expect(groupList([], "board", today)).toEqual([]);
  });
});

describe("row text", () => {
  it("counts a checklist", () => {
    expect(checklistLabel({ done: 2, total: 4 })).toBe("2 of 4");
    expect(checklistLabel(null)).toBeNull();
  });

  it("says why the list is empty", () => {
    expect(emptyListText(null, 0)).toEqual({
      text: "No cards on your boards yet. Cards you add to a board show up here.",
      offerFinished: false,
    });
    expect(emptyListText("Thesis", 3)).toEqual({
      text: "Nothing open on Thesis. Everything there is done or set aside.",
      offerFinished: true,
    });
  });
});
