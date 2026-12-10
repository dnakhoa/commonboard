// Still open from an earlier day: a My Day pick lasts the day it was made for, and only Close the
// day carries it on. Home offers back the picks of a recent day that was not closed and whose
// cards are still open. Days are "YYYY-MM-DD" on the workspace's clock.

import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import { addDays, shortDay, weekdayName } from "@/lib/calendar/calendar";

/** How many days back Home looks for a day left open. settle_left_open reads the same seven. */
export const LEFT_OPEN_DAYS = 7;

/** A pick on a day that was not closed, as read: newest day first, then in the order picked. */
export type LeftOpenPick = { cardId: string; day: string };

type OpenCard = {
  id: string;
  title: string;
  dueOn: string | null;
  board: { name: string; colour: BoardColour };
  column: { type: ColumnType };
};

/**
 * The cards to offer back, each once, under the latest day it was left on: still in `work` (not
 * archived, on a board the person can open), neither done nor set aside, and not already in
 * today's plan (`pickedToday`, both parts). Newest day first, then in the order picked, with the
 * line under each title: its board, and when it is due.
 */
export function leftOpen<T extends OpenCard>(
  work: T[],
  picks: LeftOpenPick[],
  pickedToday: string[],
): { card: T; day: string; meta: string }[] {
  const byId = new Map(work.map((card) => [card.id, card]));
  const seen = new Set(pickedToday);
  return picks.flatMap(({ cardId, day }) => {
    const card = byId.get(cardId);
    if (seen.has(cardId) || !card || card.column.type === "done" || card.column.type === "set_aside") return [];
    seen.add(cardId);
    const meta = card.dueOn ? `${card.board.name} · due ${shortDay(card.dueOn)}` : card.board.name;
    return [{ card, day, meta }];
  });
}

/**
 * The strip's title and the line beside it, from the days its cards were left on (at least one):
 * "Still open from yesterday" or from a weekday, picked on that day or since the earliest.
 */
export function leftOpenHeading(days: string[], today: string): { title: string; hint: string } {
  const sorted = [...new Set(days)].sort();
  const earliest = sorted[0];
  const latest = sorted[sorted.length - 1];
  // A week back is the same weekday as today, so it is "last Thursday".
  const name = (day: string) => (day <= addDays(today, -LEFT_OPEN_DAYS) ? `last ${weekdayName(day)}` : weekdayName(day));
  return {
    title: latest === addDays(today, -1) ? "Still open from yesterday" : `Still open from ${name(latest)}`,
    hint: sorted.length === 1 ? `Picked on ${name(latest)} and not done yet.` : `Picked since ${name(earliest)} and not done yet.`,
  };
}
