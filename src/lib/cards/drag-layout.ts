// Where a card in the hand would land, how far it leans, and when the board scrolls under it.
// Everything works on boxes measured once, when the card was lifted: the gap that opens for the
// card then never changes the numbers that decided where to open it.

import type { MoveTarget } from "./card-moves";

/** The space between two cards in a lane. */
export const CARD_GAP = 10;
/** How far past the last lane a card may be let go and still land in it. Further, and it goes home. */
export const LANE_REACH = 120;
/** The most a card leans, in degrees. */
export const MOST_LEAN = 5;

export type CardBox = { id: string; top: number; height: number };
export type Lane = {
  columnId: string;
  left: number;
  right: number;
  /** Where the lane's first card stands, or would. */
  top: number;
  /** The cards showing in it, from the top. */
  cards: CardBox[];
};

/**
 * Where a card whose middle is at (x, y) lands: the lane nearest to it, above the first card whose
 * own middle is lower. The held cards count as gone. Null when no lane is near.
 */
export function landingAt(lanes: Lane[], held: readonly string[], x: number, y: number): MoveTarget | null {
  let lane: Lane | null = null;
  let nearest = LANE_REACH;
  for (const each of lanes) {
    const away = Math.max(each.left - x, x - each.right, 0);
    if (away < nearest || (away === nearest && !lane)) {
      nearest = away;
      lane = each;
    }
  }
  if (!lane) return null;
  let top = lane.top;
  for (const card of lane.cards) {
    if (held.includes(card.id)) continue;
    if (y < top + card.height / 2) return { columnId: lane.columnId, beforeCardId: card.id };
    top += card.height + CARD_GAP;
  }
  return { columnId: lane.columnId, beforeCardId: null };
}

/** The top left corner of the gap at `target`, with the held cards gone. Null when its lane is. */
export function gapAt(lanes: Lane[], held: readonly string[], target: MoveTarget): { x: number; y: number } | null {
  const lane = lanes.find((each) => each.columnId === target.columnId);
  if (!lane) return null;
  let y = lane.top;
  for (const card of lane.cards) {
    if (held.includes(card.id)) continue;
    if (card.id === target.beforeCardId) break;
    y += card.height + CARD_GAP;
  }
  return { x: lane.left, y };
}

/** Where a card stands now, as a landing place: in its lane, above the next card not held. */
export function homeOf(lanes: Lane[], held: readonly string[], cardId: string): MoveTarget | null {
  for (const lane of lanes) {
    const at = lane.cards.findIndex((card) => card.id === cardId);
    if (at < 0) continue;
    const next = lane.cards.slice(at + 1).find((card) => !held.includes(card.id));
    return { columnId: lane.columnId, beforeCardId: next?.id ?? null };
  }
  return null;
}

/** How far a card leans while it moves sideways at `speed` px a second: with the move, at most 5°. */
export function leanAt(speed: number): number {
  return Math.max(-MOST_LEAN, Math.min(MOST_LEAN, speed / 160));
}

/** How close to an edge the pointer starts the board scrolling. */
const EDGE = 72;
/** The most it scrolls, in px a frame. */
const FASTEST = 16;

/**
 * How far to scroll this frame with the pointer at `at`, in a view from `start` to `end`: nothing in
 * the middle, more the closer it is to an edge, and never more than there is room for.
 */
export function edgeScroll(at: number, start: number, end: number): number {
  const edge = Math.min(EDGE, (end - start) / 4);
  if (edge <= 0) return 0;
  if (at < start + edge) return -Math.ceil(FASTEST * Math.min(1, (start + edge - at) / edge));
  if (at > end - edge) return Math.ceil(FASTEST * Math.min(1, (at - (end - edge)) / edge));
  return 0;
}
