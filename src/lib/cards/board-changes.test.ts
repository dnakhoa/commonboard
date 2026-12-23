import { describe, expect, it } from "vitest";
import { changedCards, craneNote, type LatestChange } from "./board-changes";

const card = (id: string, more: object = {}) => ({
  id,
  title: id,
  columnId: "todo",
  dueOn: null,
  startOn: null,
  assigneeId: null,
  labelIds: [] as string[],
  checklist: null,
  ...more,
});

describe("what changed on the board", () => {
  it("lists the cards that are new or look different", () => {
    const before = [card("a"), card("b"), card("c"), card("d", { labelIds: ["x", "y"] })];
    const after = [card("b", { columnId: "doing" }), card("a"), card("c", { dueOn: "2026-12-24" }), card("e")];
    expect(changedCards(before, after)).toEqual(["b", "c", "e"]);
  });

  it("isn't fooled by order: of the cards, or of a card's labels", () => {
    const before = [card("a"), card("d", { labelIds: ["x", "y"] })];
    expect(changedCards(before, [card("d", { labelIds: ["y", "x"] }), card("a")])).toEqual([]);
  });
});

describe("the crane's note", () => {
  const readAt = Date.parse("2026-12-24T09:00:00Z");
  const change = (more: Partial<LatestChange>): LatestChange => ({
    id: 7,
    cardId: "a",
    event: "moved",
    appName: "Claude",
    at: "2026-12-24T09:00:30Z",
    ...more,
  });

  it("names the app and what it did, and can undo a move", () => {
    expect(craneNote(change({}), readAt)).toEqual({ text: "Claude moved this", moveId: 7 });
    expect(craneNote(change({ event: "created" }), readAt)).toEqual({ text: "Claude added this", moveId: null });
    expect(craneNote(change({ event: "field_changed" }), readAt)).toEqual({ text: "Claude changed this", moveId: null });
  });

  it("stays away from what a person did, and from old news", () => {
    expect(craneNote(change({ appName: null }), readAt)).toBeNull();
    expect(craneNote(change({ at: "2026-12-24T08:50:00Z" }), readAt)).toBeNull();
    // The two clocks may be a little apart.
    expect(craneNote(change({ at: "2026-12-24T08:59:20Z" }), readAt)).not.toBeNull();
  });
});
