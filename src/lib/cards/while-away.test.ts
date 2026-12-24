import { describe, expect, it } from "vitest";
import { type AwayEntry, awayLines, netChanges } from "./while-away";

const entry = (overrides: Partial<AwayEntry>): AwayEntry => ({
  event: "field_changed",
  fromColumn: null,
  toColumn: null,
  field: null,
  oldValue: null,
  newValue: null,
  actorId: "tom",
  appName: null,
  at: "2026-12-24T01:00:00Z",
  ...overrides,
});
const move = (fromColumn: string, toColumn: string, by = "tom") => entry({ event: "moved", fromColumn, toColumn, actorId: by });
const due = (oldValue: string | null, newValue: string | null) => entry({ field: "due_on", oldValue, newValue });

describe("what changed in the end", () => {
  it("makes one move of someone's two, and none of one they took back", () => {
    expect(netChanges([move("To do", "Doing"), move("Doing", "Done")])).toEqual([move("To do", "Done")]);
    expect(netChanges([move("To do", "Doing"), move("Doing", "To do")])).toEqual([]);
    expect(netChanges([move("To do", "Doing"), entry({ event: "move_undone", fromColumn: "Doing", toColumn: "To do" })])).toEqual([]);
  });

  it("goes on after a change that was taken back", () => {
    expect(netChanges([move("To do", "Doing"), move("Doing", "To do"), move("To do", "Done")])).toEqual([move("To do", "Done")]);
  });

  it("keeps each person's own, one after the other", () => {
    const both = [move("To do", "Doing"), move("Doing", "To do", "ines")];
    expect(netChanges(both)).toEqual(both);
    const byApp = [move("To do", "Doing"), { ...move("Doing", "To do"), appName: "Claude Code" }];
    expect(netChanges(byApp)).toEqual(byApp);
  });

  it("does the same for a day or a field, each by itself", () => {
    expect(netChanges([due(null, "2026-12-30"), move("To do", "Doing"), due("2026-12-30", "2026-12-31")])).toEqual([
      move("To do", "Doing"),
      due(null, "2026-12-31"),
    ]);
    const cost = entry({ field: "custom", fieldName: "Cost", newValue: "240" });
    const floor = entry({ field: "custom", fieldName: "Floor", newValue: "Ground" });
    expect(netChanges([cost, floor])).toEqual([cost, floor]);
  });

  it("says nothing of a card archived and brought back", () => {
    expect(netChanges([entry({ event: "archived" }), entry({ event: "restored" })])).toEqual([]);
    expect(netChanges([entry({ event: "archived" })])).toHaveLength(1);
  });
});

describe("a card's news, in words", () => {
  const names: Record<string, string> = { tom: "Tom", ines: "Ines" };
  const lines = (entries: AwayEntry[], commenters: (string | null)[] = []) =>
    awayLines({ id: "1", title: "Desks", isArchived: false, entries, commenters }, (id) => names[id] ?? null, (id) =>
      id === "tom" ? "Tom Baxter" : null,
    );

  it("has a line for each change, and one for the comments", () => {
    expect(lines([move("To do", "Doing")], ["tom", "ines", "tom"])).toEqual([
      "Tom moved this from To do to Doing",
      "Tom and Ines wrote 3 comments",
    ]);
    expect(lines([], [null])).toEqual(["Someone wrote a comment"]);
  });

  it("says who took a card on, or came off it", () => {
    expect(lines([entry({ field: "assignee", newValue: "Tom Baxter" })])).toEqual(["Tom took this on"]);
    expect(lines([entry({ field: "assignee", oldValue: "Tom Baxter" })])).toEqual(["Tom came off this"]);
    expect(lines([entry({ field: "assignee", newValue: "Ines Duarte" })])).toEqual(["Tom gave this to Ines Duarte"]);
  });
});
