// What a card's face says, worked out from the card alone so it reads the same everywhere.

import { cardState, type ColumnType } from "@/lib/boards/column-types";
import { dateIn, isOverdue, shortDay } from "@/lib/calendar/calendar";

export type CardFace = {
  /** Finished and set-aside cards read as history: a muted title. */
  muted: boolean;
  /**
   * The meta line, or null for none: "Done 3 Dec" for a finished card (shown with a tick),
   * the name of the set-aside column the card sits in, or an open card's due day: "Thu 10 Dec",
   * or "Was due Mon 7 Dec" once it is past (overdue). The calendar, where the day is already the
   * column, says only the second.
   */
  meta: { kind: "finished" | "set_aside" | "due" | "overdue"; label: string } | null;
};

/**
 * The face of `card` as it sits in `column`, whose type gives the card's state. With `today`, a late
 * card says so, and a day most of a year away says which year. A due date is a day on the calendar, not an instant, so it
 * reads the same in every time zone.
 */
export function cardFace(
  card: { finishedAt: string | null; dueOn: string | null },
  column: { name: string; type: ColumnType },
  timeZone: string,
  today?: string,
): CardFace {
  switch (cardState(column.type)) {
    case "done":
      return {
        muted: true,
        meta: {
          kind: "finished",
          label: card.finishedAt ? `Done ${dateIn(card.finishedAt, timeZone, today)}` : "Done",
        },
      };
    case "set_aside":
      return { muted: true, meta: { kind: "set_aside", label: column.name } };
    case "open":
      if (!card.dueOn) return { muted: false, meta: null };
      if (today && isOverdue({ dueOn: card.dueOn, column }, today)) {
        return { muted: false, meta: { kind: "overdue", label: `Was due ${shortDay(card.dueOn, today)}` } };
      }
      return { muted: false, meta: { kind: "due", label: shortDay(card.dueOn, today) } };
  }
}
