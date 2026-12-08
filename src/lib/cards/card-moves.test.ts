import { describe, expect, it } from "vitest";
import { cardAbove, HOLD_TO_DRAG_MS, movedText, pressState, withCardMoved } from "./card-moves";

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

describe("which card a dragged card lands above", () => {
  // Cards stacked down a column: each is 40px tall with 8px between.
  const slots = [
    { id: "a", top: 100, height: 40 },
    { id: "b", top: 148, height: 40 },
    { id: "c", top: 196, height: 40 },
  ];

  it("is the first card whose middle is below the pointer", () => {
    expect(cardAbove(slots, 90)).toBe("a");
    expect(cardAbove(slots, 125)).toBe("b");
    expect(cardAbove(slots, 167)).toBe("b");
    expect(cardAbove(slots, 170)).toBe("c");
  });

  it("is none (the foot) below the last card's middle, or in an empty column", () => {
    expect(cardAbove(slots, 230)).toBeNull();
    expect(cardAbove([], 100)).toBeNull();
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
    expect(movedText("Book the hall", "Doing")).toBe("Moved “Book the hall” to Doing");
  });
});
