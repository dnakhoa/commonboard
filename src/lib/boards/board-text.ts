// Where a board stands, in words to paste into a message or an email.

import type { ColumnType } from "@/lib/boards/column-types";
import { addDays, shortDay, todayIn } from "@/lib/calendar/calendar";

type TextBoard = {
  name: string;
  timeZone: string;
  /** Left to right. */
  columns: { id: string; name: string; type: ColumnType }[];
  /** In the order each column has them. */
  cards: { title: string; columnId: string; finishedAt: string | null; dueOn: string | null; assigneeId: string | null }[];
};

/** How far back a finished card still counts as news. */
const DONE_DAYS = 7;
/** How many cards still to do are named. */
const MOST_NEXT = 5;

/**
 * What was finished in the last week, what is in hand and waiting under the board's own column
 * names, and the next few to do, the ones with a day first. Who has a card is said; who finished
 * one isn't.
 */
export function boardText(board: TextBoard, today: string, link: string, nameOf: (personId: string) => string | null): string {
  const inColumns = (type: ColumnType) =>
    board.columns.filter((column) => column.type === type).map((column) => ({ column, cards: board.cards.filter((card) => card.columnId === column.id) }));
  const line = (card: TextBoard["cards"][number]) => {
    const about = [
      card.assigneeId && nameOf(card.assigneeId),
      card.dueOn && `${card.dueOn < today ? "was due" : "due"} ${shortDay(card.dueOn, today)}`,
    ].filter(Boolean);
    return `- ${card.title}${about.length > 0 ? ` (${about.join(", ")})` : ""}`;
  };
  const part = (heading: string, lines: string[]) => (lines.length > 0 ? [[heading, ...lines].join("\n")] : []);

  const since = addDays(today, 1 - DONE_DAYS);
  const done = inColumns("done")
    .flatMap(({ cards }) => cards)
    .filter((card) => card.finishedAt && todayIn(new Date(card.finishedAt), board.timeZone) >= since)
    .toSorted((a, b) => a.finishedAt!.localeCompare(b.finishedAt!));
  const toDo = inColumns("todo").flatMap(({ cards }) => cards);
  const next = [
    ...toDo.filter((card) => card.dueOn).toSorted((a, b) => a.dueOn!.localeCompare(b.dueOn!)),
    ...toDo.filter((card) => !card.dueOn),
  ];
  const more = next.length - MOST_NEXT;

  return [
    `${board.name}, ${shortDay(today)}`,
    ...part("Done in the last week", done.map((card) => `- ${card.title}`)),
    ...[...inColumns("doing"), ...inColumns("waiting")].flatMap(({ column, cards }) => part(column.name, cards.map(line))),
    ...part("Next", [...next.slice(0, MOST_NEXT).map(line), ...(more > 0 ? [`and ${more} more to do`] : [])]),
    link,
  ].join("\n\n");
}
