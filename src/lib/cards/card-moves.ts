// What the board shows while a card is dragged and dropped, before the server has answered.

/** Where a card goes: a column, and the card to land just above in it. */
export type MoveTarget = {
  columnId: string;
  /** The card to land just above; null or omitted (or no longer in that column) means the foot. */
  beforeCardId?: string | null;
  /** On a board shown in groups, the group it goes under: what its cards have, "" for nothing. */
  group?: string;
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
 * The cards with all of `cardIds` moved to `target`, keeping the order given, or null when none of
 * them would move.
 */
export function withCardsMoved<T extends Placed>(cards: T[], cardIds: string[], target: MoveTarget): T[] | null {
  let next: T[] | null = null;
  for (const cardId of cardIds) next = withCardMoved(next ?? cards, cardId, target) ?? next;
  return next;
}

/** Those of `cardIds` that `target` moves: with only a column named, the ones not in it already. */
export function cardsGoing<T extends Placed>(cards: T[], cardIds: string[], target: MoveTarget): string[] {
  if (target.beforeCardId !== undefined) return cardIds;
  return cardIds.filter((cardId) => cards.find((card) => card.id === cardId)?.columnId !== target.columnId);
}

/**
 * Whether moving `cardIds` to `target` changes anything on show. `shown` are the ids of the cards on
 * show there: a view can leave cards out, and groups can part them. A card put back between the two
 * it was between hasn't moved, whatever else is between them.
 */
export function movesOnShow<T extends Placed>(
  cards: T[],
  shown: ReadonlySet<string>,
  cardIds: string[],
  target: MoveTarget,
): boolean {
  const { beforeCardId } = target;
  const isAllOnShow = !beforeCardId || shown.has(beforeCardId);
  const seen = isAllOnShow ? cards.filter((card) => shown.has(card.id) || cardIds.includes(card.id)) : cards;
  return withCardsMoved(seen, cardIds, target) !== null;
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

/** The toast after a move, of one card or several. */
export function movedText(titles: string[], columnName: string): string {
  return `Moved ${cardsText(titles)} to ${columnName}`;
}

/** The most of a title a toast shows: what happened to the card comes after it, and has to fit. */
const LONGEST_TITLE = 28;

/** What a toast calls the cards it is about: “Book the movers”, or "3 cards". */
export function cardsText(titles: string[]): string {
  if (titles.length !== 1) return `${titles.length} cards`;
  const [title] = titles;
  return `“${title.length > LONGEST_TITLE ? `${title.slice(0, LONGEST_TITLE - 1).trimEnd()}…` : title}”`;
}
