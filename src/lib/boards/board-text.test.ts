import { describe, expect, it } from "vitest";
import { boardText } from "./board-text";

const card = (title: string, columnId: string, more: { finishedAt?: string; dueOn?: string; assigneeId?: string } = {}) => ({
  title,
  columnId,
  finishedAt: null,
  dueOn: null,
  assigneeId: null,
  ...more,
});
const BOARD = {
  name: "Office move",
  timeZone: "Pacific/Auckland",
  columns: [
    { id: "todo", name: "To do", type: "todo" as const },
    { id: "review", name: "In review", type: "doing" as const },
    { id: "waiting", name: "Waiting", type: "waiting" as const },
    { id: "done", name: "Done", type: "done" as const },
    { id: "aside", name: "Not doing", type: "set_aside" as const },
  ],
};
const text = (cards: ReturnType<typeof card>[]) =>
  boardText({ ...BOARD, cards }, "2026-12-24", "https://example.test/b/1", (id) => ({ ines: "Ines" })[id] ?? null);

describe("a board as text", () => {
  it("says what is done this week, in hand, waiting and next, and leaves out what isn't happening", () => {
    expect(
      text([
        card("Order keycards", "todo"),
        card("Return keys", "todo", { dueOn: "2026-12-30" }),
        card("Carpet quote", "todo", { dueOn: "2026-12-22" }),
        card("Seating plan", "review", { assigneeId: "ines", dueOn: "2027-01-04" }),
        card("Lease copy", "waiting", { assigneeId: "gone" }),
        card("Old contract", "done", { finishedAt: "2026-12-10T00:00:00Z" }),
        card("Plants", "done", { finishedAt: "2026-12-23T00:00:00Z", assigneeId: "ines" }),
        // Still 17 December in UTC, and the 18th in Auckland: the first day that counts.
        card("Meeting room", "done", { finishedAt: "2026-12-17T12:00:00Z" }),
        card("New logo", "aside"),
      ]),
    ).toBe(`Office move, Thu 24 Dec

Done in the last week
- Meeting room
- Plants

In review
- Seating plan (Ines, due Mon 4 Jan)

Waiting
- Lease copy

Next
- Carpet quote (was due Tue 22 Dec)
- Return keys (due Wed 30 Dec)
- Order keycards

https://example.test/b/1`);
  });

  it("names five still to do and counts the rest", () => {
    const lines = text(Array.from({ length: 7 }, (_, i) => card(`Card ${i + 1}`, "todo"))).split("\n");
    expect(lines.slice(2, -2)).toEqual(["Next", "- Card 1", "- Card 2", "- Card 3", "- Card 4", "- Card 5", "and 2 more to do"]);
  });

  it("is a name, a day and a link for an empty board", () => {
    expect(text([])).toBe("Office move, Thu 24 Dec\n\nhttps://example.test/b/1");
  });
});
