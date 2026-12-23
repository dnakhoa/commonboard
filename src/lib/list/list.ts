// The list: every card on the person's boards as rows, in groups. What it shows lives in its
// link (`/list?group=due&board=1a2b3c4d&finished=1`), so a list can be bookmarked and shared.
// Days are plain "2026-12-09" strings, as on the calendar; only "today" depends on where the
// workspace is, and it is passed in.

import { COLUMN_TYPES, cardState, type ColumnType } from "@/lib/boards/column-types";
import { addDays, isOverdue, mondayOf, shortDay } from "@/lib/calendar/calendar";
import { repeatText } from "@/lib/cards/repeats";
import type { Database } from "@/lib/supabase/database.types";

type CardRepeat = Database["public"]["Enums"]["card_repeat"];

/** What the rows are grouped by: their board, their column's type, or when they are due. */
export type ListGrouping = "board" | "type" | "due";

/** What the list shows, read from its link. */
export type ListQuery = {
  group: ListGrouping;
  /** The code of the one board shown, or null for every board. */
  board: string | null;
  /** Whether cards in done and set-aside columns are shown too. */
  finished: boolean;
};

/** The parts of a card the list reads. */
export type ListCard = {
  dueOn: string | null;
  board: { id: string; code: string; name: string; icon: string | null };
  column: { type: ColumnType };
};

/** When a card is due, as the list groups it. */
export type DueBucket = "overdue" | "today" | "this_week" | "next_week" | "later" | "finished" | "none";

export const DUE_BUCKETS: Record<DueBucket, string> = {
  overdue: "Overdue",
  today: "Today",
  this_week: "Later this week",
  next_week: "Next week",
  later: "Later",
  finished: "Finished",
  none: "No date",
};

const BUCKET_ORDER: DueBucket[] = ["overdue", "today", "this_week", "next_week", "later", "finished", "none"];

/** Column types in the order their groups sit: what's in hand first, history last. */
const TYPE_ORDER: ColumnType[] = ["doing", "waiting", "todo", "done", "set_aside"];

const GROUPINGS: ListGrouping[] = ["board", "type", "due"];

/** What the list link asks for, with anything missing or malformed read as the default. */
export function readListQuery(query: Record<string, string | string[] | undefined>): ListQuery {
  const one = (key: string) => {
    const value = query[key];
    return typeof value === "string" ? value : undefined;
  };
  const asked = one("group");
  const group = GROUPINGS.find((each) => each === asked) ?? "board";
  const board = one("board")?.trim() || null;
  const finished = one("finished") === "1" || one("finished") === "true";
  return { group, board, finished };
}

/** The list's link for `query`, leaving out what is the default. */
export function listHref(query: ListQuery): string {
  const search = new URLSearchParams();
  if (query.group !== "board") search.set("group", query.group);
  if (query.board) search.set("board", query.board);
  if (query.finished) search.set("finished", "1");
  const rest = search.toString();
  return rest ? `/list?${rest}` : "/list";
}

/**
 * The cards the list shows: those on the chosen board (or every board), and only open ones
 * unless finished cards are asked for. `hidden` counts the finished cards left out, so an empty
 * list can say there is more to see.
 */
export function cardsToList<T extends ListCard>(
  cards: T[],
  query: Pick<ListQuery, "board" | "finished">,
): { shown: T[]; hidden: number } {
  const onBoard = query.board ? cards.filter((card) => card.board.code === query.board) : cards;
  if (query.finished) return { shown: onBoard, hidden: 0 };
  const shown = onBoard.filter((card) => cardState(card.column.type) === "open");
  return { shown, hidden: onBoard.length - shown.length };
}

/**
 * When `card` is due, as of `today`. A card in a done or set-aside column is finished whatever
 * its day, so it is never overdue. Weeks start on Monday.
 */
export function dueBucket(card: Pick<ListCard, "dueOn" | "column">, today: string): DueBucket {
  if (cardState(card.column.type) !== "open") return "finished";
  if (card.dueOn === null) return "none";
  if (card.dueOn < today) return "overdue";
  if (card.dueOn === today) return "today";
  const nextMonday = addDays(mondayOf(today), 7);
  if (card.dueOn < nextMonday) return "this_week";
  if (card.dueOn < addDays(nextMonday, 7)) return "next_week";
  return "later";
}

export type ListGroup<T> = {
  key: string;
  label: string;
  /** The column type a type group holds, for its dot; null for other groupings. */
  type: ColumnType | null;
  /** The board a board group holds, for its icon; null for other groupings. */
  board: ListCard["board"] | null;
  cards: T[];
};

/**
 * `cards` in groups, empty groups left out. Boards sit in the order their cards are given;
 * column types go doing, waiting, to do, done, set aside; due groups go from overdue to later,
 * then finished, then no date. Within a group, cards go soonest due first and undated last,
 * otherwise in the order given.
 */
export function groupList<T extends ListCard>(cards: T[], grouping: ListGrouping, today: string): ListGroup<T>[] {
  const bySoonest = cards.toSorted((a, b) => compare(dueKey(a.dueOn), dueKey(b.dueOn)));

  if (grouping === "board") {
    const byBoard = Map.groupBy(bySoonest, (card) => card.board.id);
    const boardIds = new Set(cards.map((card) => card.board.id));
    return [...boardIds].map((id) => {
      const group = byBoard.get(id) as T[];
      const { board } = group[0];
      return { key: id, label: board.name, type: null, board, cards: group };
    });
  }

  if (grouping === "type") {
    const byType = Map.groupBy(bySoonest, (card) => card.column.type);
    return TYPE_ORDER.flatMap((type) => {
      const group = byType.get(type);
      return group ? [{ key: type, label: COLUMN_TYPES[type].label, type, board: null, cards: group }] : [];
    });
  }

  const byBucket = Map.groupBy(bySoonest, (card) => dueBucket(card, today));
  return BUCKET_ORDER.flatMap((bucket) => {
    const group = byBucket.get(bucket);
    return group ? [{ key: bucket, label: DUE_BUCKETS[bucket], type: null, board: null, cards: group }] : [];
  });
}

/** Undated cards sort after every day. */
function dueKey(day: string | null): string {
  return day ?? "9999-99-99";
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * What a row says about when a card is due: "Thu 10 Dec", "Was due Mon 7 Dec" (late, shown in
 * the danger tone), the repeat ("Every week") for an undated repeating card, or null for none.
 */
export function dueLabel(
  card: { dueOn: string | null; repeats: CardRepeat | null; repeatDays?: number | null; column: { type: ColumnType } },
  today: string,
): { text: string; late: boolean } | null {
  if (card.dueOn !== null) {
    const late = isOverdue(card, today);
    const day = shortDay(card.dueOn, today);
    return { text: late ? `Was due ${day}` : day, late };
  }
  return card.repeats ? { text: repeatText(card.repeats, card.repeatDays ?? null), late: false } : null;
}

/** "Repeats every weekday" or "Repeats 5 days after done", for the repeat mark beside a title. */
export function repeatLabel(repeats: CardRepeat, days: number | null = null): string {
  return `Repeats ${repeatText(repeats, days).toLowerCase()}`;
}

/** "2 of 4": a card's checklist, or null when it has none. */
export function checklistLabel(checklist: { done: number; total: number } | null): string | null {
  return checklist ? `${checklist.done} of ${checklist.total}` : null;
}

/**
 * What an empty list says. `boardName` is the one board shown, or null for every board;
 * `hidden` is how many finished cards the list leaves out. When some are left out, the list
 * offers to show them.
 */
export function emptyListText(boardName: string | null, hidden: number): { text: string; offerFinished: boolean } {
  const where = boardName ?? "your boards";
  return hidden > 0
    ? { text: `Nothing open on ${where}. Everything there is done or set aside.`, offerFinished: true }
    : { text: `No cards on ${where} yet. Cards you add to a board show up here.`, offerFinished: false };
}
