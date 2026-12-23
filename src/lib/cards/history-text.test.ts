import { describe, expect, it } from "vitest";
import { type HistoryEntry, historyText, historyWhen } from "./history-text";

const none = { fromColumn: null, toColumn: null, field: null, oldValue: null, newValue: null };
const entry = (overrides: Partial<HistoryEntry>): HistoryEntry => ({ event: "created", ...none, ...overrides });

describe("a card's history, in words", () => {
  it("says where the card went", () => {
    expect(historyText(entry({ toColumn: "To do" }))).toBe("Added to To do");
    expect(historyText(entry({ event: "moved", fromColumn: "To do", toColumn: "Doing" }))).toBe(
      "Moved from To do to Doing",
    );
    expect(historyText(entry({ event: "move_undone", toColumn: "To do" }))).toBe("Move undone: back in To do");
    expect(historyText(entry({ event: "moved_board", field: "board", oldValue: "Ideas", newValue: "Launch", toColumn: "Doing" }))).toBe(
      "Moved here from Ideas, to Doing",
    );
  });

  it("says what changed", () => {
    expect(historyText(entry({ event: "field_changed", field: "due_on", newValue: "2026-12-10" }))).toBe("Due Thu 10 Dec");
    expect(historyText(entry({ event: "field_changed", field: "start_on" }))).toBe("Start date taken off");
    expect(historyText(entry({ event: "field_changed", field: "title", oldValue: "Old" }))).toBe("Renamed from “Old”");
    expect(historyText(entry({ event: "field_changed", field: "assignee", newValue: "Sam" }))).toBe("Assigned to Sam");
    expect(historyText(entry({ event: "field_changed", field: "assignee", oldValue: "Sam" }))).toBe("Assigned to nobody");
    const budget = { event: "field_changed", field: "custom", fieldName: "Budget" } as const;
    expect(historyText(entry({ ...budget, newValue: "300" }))).toBe("Budget: 300");
    expect(historyText(entry({ ...budget, oldValue: "300" }))).toBe("Budget cleared");
    expect(historyText(entry({ event: "focused", field: "minutes", newValue: "25" }))).toBe("Focused for 25 min");
  });

  it("says when, in the workspace's time zone", () => {
    expect(historyWhen("2026-12-09T03:05:00Z", "Australia/Sydney")).toBe("9 Dec, 14:05");
  });
});
