// What the board shows while a card is dragged and dropped, before the server has answered.

/** Where a card goes: a column, and the card to land just above in it. */
export type MoveTarget = {
  columnId: string;
  /** The card to land just above; null or omitted (or no longer in that column) means the foot. */
  beforeCardId?: string | null;
};

type Placed = { id: string; columnId: string };

/**
 * The cards (in board order) with `cardId` moved to `target`, or null when it would land
 * where it already is, so there is nothing to send.
 */
export function withCardMoved<T extends Placed>(cards: T[], cardId: string, target: MoveTarget): T[] | null {
  const card = cards.find((c) => c.id === cardId);
  if (!card || target.beforeCardId === cardId) return null;

  const rest = cards.filter((c) => c.id !== cardId);
  const moved = { ...card, columnId: target.columnId };
  const before = target.beforeCardId
    ? rest.findIndex((c) => c.id === target.beforeCardId && c.columnId === target.columnId)
    : -1;
  const lastInColumn = rest.findLastIndex((c) => c.columnId === target.columnId);
  const at = before >= 0 ? before : lastInColumn >= 0 ? lastInColumn + 1 : rest.length;
  const next = [...rest.slice(0, at), moved, ...rest.slice(at)];

  const inColumn = (list: Placed[]) =>
    list.filter((c) => c.columnId === target.columnId).map((c) => c.id).join();
  if (card.columnId === target.columnId && inColumn(next) === inColumn(cards)) return null;
  return next;
}

/**
 * The card a dragged card lands above when the pointer is at `y`: the first one, top to
 * bottom, whose middle is below the pointer. Null means the foot of the column.
 */
export function cardAbove(slots: { id: string; top: number; height: number }[], y: number): string | null {
  return slots.find((slot) => y < slot.top + slot.height / 2)?.id ?? null;
}

/** How far (in px, across plus down) a mouse travels before a press becomes a drag. */
export const DRAG_THRESHOLD = 6;
/** How long a finger holds a card before it lifts for dragging. */
export const HOLD_TO_DRAG_MS = 300;
/** How far a finger may drift during that hold; further, and it is a swipe that scrolls. */
const HOLD_TOLERANCE = 10;

/**
 * What a press on a card has become, `travelled` px and `heldMs` after it started. A mouse drags
 * at once. A finger (or pen) drags only after a press-and-hold, so a swipe across cards scrolls.
 */
export function pressState(
  pointerType: string,
  travelled: number,
  heldMs: number,
): "pressing" | "dragging" | "cancelled" {
  if (pointerType === "mouse") return travelled >= DRAG_THRESHOLD ? "dragging" : "pressing";
  if (heldMs >= HOLD_TO_DRAG_MS) return "dragging";
  return travelled > HOLD_TOLERANCE ? "cancelled" : "pressing";
}

/** The toast after a move. */
export function movedText(title: string, columnName: string): string {
  return `Moved “${title}” to ${columnName}`;
}
