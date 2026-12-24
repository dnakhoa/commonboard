import { describe, expect, it } from "vitest";
import { cardsGoing, cardsText, HOLD_TO_DRAG_MS, movedText, movesOnShow, pressState, withCardMoved, withCardsMoved } from "./card-moves";

const board = [
  { id: "a", columnId: "todo" },
  { id: "b", columnId: "todo" },
  { id: "c", columnId: "todo" },
  { id: "x", columnId: "doing" },
];
const order = (cards: { id: string; columnId: string }[], columnId: string) =>
  cards.filter((card) => card.columnId === columnId).map((card) => card.id);

describe("the board as it looks the moment a card is dropped", () => {
  it("puts the card above the card it was dropped on, in that column", () => {
    const after = withCardMoved(board, "x", { columnId: "todo", beforeCardId: "b" });

    expect(after && order(after, "todo")).toEqual(["a", "x", "b", "c"]);
    expect(after && order(after, "doing")).toEqual([]);
  });

  it("puts the card at the foot when dropped below the last card", () => {
    const after = withCardMoved(board, "a", { columnId: "doing", beforeCardId: null });

    expect(after && order(after, "doing")).toEqual(["x", "a"]);
  });

  it("reorders within a column", () => {
    const after = withCardMoved(board, "c", { columnId: "todo", beforeCardId: "a" });

    expect(after && order(after, "todo")).toEqual(["c", "a", "b"]);
  });

  it("is null when the card would land where it already is", () => {
    expect(withCardMoved(board, "b", { columnId: "todo", beforeCardId: "c" })).toBeNull();
    expect(withCardMoved(board, "b", { columnId: "todo", beforeCardId: "b" })).toBeNull();
    expect(withCardMoved(board, "c", { columnId: "todo", beforeCardId: null })).toBeNull();
    expect(withCardMoved(board, "gone", { columnId: "todo", beforeCardId: null })).toBeNull();
  });
});

describe("several cards moved at once", () => {
  it("land together in the order given, above the card they were dropped on", () => {
    const moved = withCardsMoved(board, ["a", "c"], { columnId: "doing", beforeCardId: "x" })!;
    expect(order(moved, "doing")).toEqual(["a", "c", "x"]);
    expect(order(moved, "todo")).toEqual(["b"]);
  });

  it("move only the ones that aren't there yet", () => {
    expect(order(withCardsMoved(board, ["x", "a"], { columnId: "doing" })!, "doing")).toEqual(["x", "a"]);
    expect(withCardsMoved(board, ["x"], { columnId: "doing" })).toBeNull();
    expect(withCardsMoved(board, [], { columnId: "doing" })).toBeNull();
  });
});

describe("cards sent to a column by its name or number", () => {
  it("leave the ones already there where they are", () => {
    expect(cardsGoing(board, ["a"], { columnId: "todo" })).toEqual([]);
    expect(cardsGoing(board, ["a", "x"], { columnId: "todo" })).toEqual(["x"]);
  });

  it("all go when a place in the column is named, its foot included", () => {
    expect(cardsGoing(board, ["a", "x"], { columnId: "todo", beforeCardId: null })).toEqual(["a", "x"]);
  });
});

describe("a card dropped on a board that leaves some cards out", () => {
  // Only a and c show; b is there between them, unseen.
  const shown = new Set(["a", "c"]);
  const moves = (id: string, columnId: string, beforeCardId: string | null) =>
    movesOnShow(board, shown, [id], { columnId, beforeCardId });

  it("hasn't moved when it is put back where it was", () => {
    expect(moves("a", "todo", "c")).toBe(false);
    expect(moves("c", "todo", null)).toBe(false);
    expect(movesOnShow(board, new Set(["a"]), ["a"], { columnId: "todo", beforeCardId: null })).toBe(false);
  });

  it("has moved when it passes a card on show, or changes column", () => {
    expect(moves("a", "todo", null)).toBe(true);
    expect(moves("c", "todo", "a")).toBe(true);
    expect(moves("x", "todo", "c")).toBe(true);
    expect(movesOnShow(board, new Set(["x"]), ["a"], { columnId: "doing", beforeCardId: null })).toBe(true);
  });

  it("goes by the whole column when told to go above a card that isn't on show", () => {
    expect(moves("c", "todo", "b")).toBe(true);
  });
});

describe("when a press on a card becomes a drag", () => {
  it("with a mouse, as soon as the pointer travels a few pixels, however briefly held", () => {
    expect(pressState("mouse", 3, 0)).toBe("pressing");
    expect(pressState("mouse", 6, 0)).toBe("dragging");
    expect(pressState("mouse", 40, 50)).toBe("dragging");
  });

  it("with a finger, only after it is held still for a moment", () => {
    expect(pressState("touch", 0, 0)).toBe("pressing");
    expect(pressState("touch", 4, HOLD_TO_DRAG_MS - 1)).toBe("pressing");
    expect(pressState("touch", 4, HOLD_TO_DRAG_MS)).toBe("dragging");
  });

  it("never, with a finger that moves before the hold is up: that is a swipe, which scrolls", () => {
    expect(pressState("touch", 20, 100)).toBe("cancelled");
    expect(pressState("pen", 20, 100)).toBe("cancelled");
  });
});

describe("the toast after a move", () => {
  it("names the card and the column it went to", () => {
    expect(movedText(["Book the hall"], "Doing")).toBe("Moved “Book the hall” to Doing");
    expect(movedText(["Book the hall", "Order tea"], "Doing")).toBe("Moved 2 cards to Doing");
    expect(cardsText(["Order tea"])).toBe("“Order tea”");
    expect(cardsText(["Label the store room shelves by floor"])).toBe("“Label the store room shelve…”");
  });
});
