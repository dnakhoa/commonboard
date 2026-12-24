import { describe, expect, it } from "vitest";
import { historyLine, historyText, historyWhen, type HistoryEntry } from "./history-text";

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
    expect(historyText(entry({ ...budget, oldValue: "300" }))).toBe("Budget cleared, which said 300");
    expect(historyText(entry({ event: "focused", field: "minutes", newValue: "25" }))).toBe("Focused for 25 min");
  });

  it("says when, in the workspace's time zone", () => {
    expect(historyWhen("2026-12-09T03:05:00Z", "Australia/Sydney")).toBe("9 Dec, 14:05");
  });
});

describe("a history line with who did it", () => {
  const names: Record<string, string> = { me: "You", tom: "Tom" };
  const line = (entry: Partial<Parameters<typeof historyLine>[0]>) =>
    historyLine(
      {
        event: "moved",
        fromColumn: "To do",
        toColumn: "Doing",
        field: null,
        oldValue: null,
        newValue: null,
        actorId: "tom",
        appName: null,
        ...entry,
      },
      (id) => names[id] ?? null,
    );

  it("names the person", () => {
    expect(line({})).toBe("Tom moved this from To do to Doing");
    expect(line({ actorId: "me", event: "created" })).toBe("You added this to Doing");
    expect(line({ event: "field_changed", field: "due_on", newValue: "2026-12-24" })).toBe("Tom set it due Thu 24 Dec");
    expect(line({ event: "field_changed", field: "assignee", newValue: "Ines Duarte" })).toBe("Tom gave this to Ines Duarte");
    expect(line({ event: "field_changed", field: "assignee", oldValue: "Ines Duarte" })).toBe("Tom took this off Ines Duarte");
    expect(line({ event: "field_changed", field: "custom", fieldName: "Cost", newValue: "120" })).toBe("Tom set Cost to 120");
  });

  it("names the app, and whom it did it for", () => {
    expect(line({ appName: "Claude" })).toBe("Claude moved this from To do to Doing, for Tom");
    expect(line({ appName: "Claude", actorId: "me" })).toBe("Claude moved this from To do to Doing, for you");
  });

  it("says someone when they have come off the board", () => {
    expect(line({ actorId: "gone" })).toBe("Someone moved this from To do to Doing");
    expect(line({ actorId: null, appName: "Claude" })).toBe("Claude moved this from To do to Doing, for someone");
  });

  it("puts nobody's name on time spent", () => {
    expect(line({ event: "focused", newValue: "25" })).toBe("Focused for 25 min");
  });

  it("names nobody when a repeating card comes back by itself", () => {
    expect(line({ event: "came_back", fromColumn: "Done", toColumn: "To do" })).toBe("Came back to To do");
  });
});
