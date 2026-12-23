// Home's right rail: this week's days with what falls due on each, and the boards grouped by how
// they stand. It counts cards, never people. Days are the workspace's own ("2026-12-14"), as on
// the calendar; weeks start on Monday.

import type { BoardColour } from "@/lib/boards/colours";
import { cardState, type ColumnType } from "@/lib/boards/column-types";
import { addDays, dayNumber, longDay, mondayOf, shortDay, weekDays, weekdayOf } from "@/lib/calendar/calendar";

/** The most dots a day shows; its label still says how many are due. */
export const MAX_DOTS = 4;

type RailCard = {
  dueOn: string | null;
  column: { type: ColumnType };
  board: { id: string; colour: BoardColour };
};

export type WeekDay = {
  /** "2026-12-14". */
  day: string;
  /** "Mon". */
  weekday: string;
  /** 14. */
  number: number;
  today: boolean;
  /** Saturday or Sunday. */
  weekend: boolean;
  /** One board colour per card still open that falls due this day, in board order, at most MAX_DOTS. */
  dots: BoardColour[];
  /** For a screen reader: "Monday, 14 December, today, 2 due". */
  label: string;
};

/** Monday to Sunday of the week `today` is in, each with the open cards due that day. */
export function weekStrip(cards: RailCard[], today: string): WeekDay[] {
  return weekDays(mondayOf(today)).map((day, index) => {
    const due = cards.filter((card) => card.dueOn === day && isOpen(card));
    const said = [longDay(day), ...(day === today ? ["today"] : []), ...(due.length > 0 ? [`${due.length} due`] : [])];
    return {
      day,
      weekday: weekdayOf(day),
      number: dayNumber(day),
      today: day === today,
      weekend: index >= 5,
      dots: due.slice(0, MAX_DOTS).map((card) => card.board.colour),
      label: said.join(", "),
    };
  });
}

/** The soonest day a board's open cards fall due, this week or already passed. */
export type NextDue = { day: string; late: boolean; today: boolean };

export type RailGroups<B> = {
  /** Boards with a card in a doing column, or an open card due this week or late: soonest due first. */
  inMotion: { board: B; nextDue: NextDue | null }[];
  /** Every other board, in the order given. */
  quiet: B[];
};

/**
 * The boards in two groups. In motion: something is being done, or something falls due by Sunday
 * (or is late). Soonest due first; boards with nothing due this week after them, in the order
 * given. Quiet: the rest, in the order given.
 */
export function railGroups<B extends { id: string }>(boards: B[], cards: RailCard[], today: string): RailGroups<B> {
  const sunday = addDays(mondayOf(today), 6);
  const inMotion: RailGroups<B>["inMotion"] = [];
  const quiet: B[] = [];
  for (const board of boards) {
    const open = cards.filter((card) => card.board.id === board.id && isOpen(card));
    const soonest = open
      .map((card) => card.dueOn)
      .filter((day): day is string => day !== null && day <= sunday)
      .toSorted()[0];
    const doing = open.some((card) => card.column.type === "doing");
    if (doing || soonest) {
      inMotion.push({
        board,
        nextDue: soonest ? { day: soonest, late: soonest < today, today: soonest === today } : null,
      });
    } else {
      quiet.push(board);
    }
  }
  return {
    inMotion: inMotion.toSorted((a, b) => compareDue(a.nextDue, b.nextDue)),
    quiet,
  };
}

/** Labels show only when the boards fall into more than one group. */
export function showsGroupLabels(groups: RailGroups<unknown>): boolean {
  return groups.inMotion.length > 0 && groups.quiet.length > 0;
}

/**
 * The pill beside a board in motion: "Today", the weekday ("Wed"), or "Late" for a day already
 * passed. It is short because it stands beside the board's name; `full` says it whole, in the words
 * the app uses for any late date ("Was due Mon 7 Dec").
 */
export function nextDueLabel(due: NextDue): { short: string; full: string } {
  if (due.late) return { short: "Late", full: `Was due ${shortDay(due.day)}` };
  return { short: due.today ? "Today" : weekdayOf(due.day), full: `Next card due ${shortDay(due.day)}` };
}

/** A quiet board's one-line note: the first part of its progress summary ("6 to do"). */
export function quietNote(summary: string): string {
  return summary.split(" · ")[0];
}

function isOpen(card: { column: { type: ColumnType } }): boolean {
  return cardState(card.column.type) === "open";
}

function compareDue(a: NextDue | null, b: NextDue | null): number {
  if (a && b) return a.day < b.day ? -1 : a.day > b.day ? 1 : 0;
  return a ? -1 : b ? 1 : 0;
}
