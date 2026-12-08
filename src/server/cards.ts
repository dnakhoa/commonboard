// Card service: add cards and read them. A thin layer over the database, which numbers and
// orders cards, stamps their finished time and refuses what the person may not do.

import { type CardState, cardState, type ColumnType } from "@/lib/boards/column-types";
import type { MoveTarget } from "@/lib/cards/card-moves";
import type { Database } from "@/lib/supabase/database.types";
import type { Db } from "@/lib/supabase/db";

export type Card = {
  id: string;
  /** Short per-board number: 1, 2, 3, ... in the order cards were made. */
  number: number;
  columnId: string;
  title: string;
  /** Follows the type of the card's column. */
  state: CardState;
  /** When the card entered a done column; null while it isn't in one. */
  finishedAt: string | null;
  /** The day the card is due ("2026-12-10"), or null when it has no due date. */
  dueOn: string | null;
  /** Who is doing the card, or null when nobody is. */
  assigneeId: string | null;
};

/** What to read for a card; its column's type gives its state. */
export const CARD_FIELDS =
  "id, number, column_id, title, finished_at, due_on, assignee_id, board_columns(type)";

type CardRow = {
  id: string;
  number: number;
  column_id: string;
  title: string;
  finished_at: string | null;
  due_on: string | null;
  assignee_id: string | null;
  board_columns: { type: ColumnType };
};

export function toCard(row: CardRow): Card {
  return {
    id: row.id,
    number: row.number,
    columnId: row.column_id,
    title: row.title,
    state: cardState(row.board_columns.type),
    finishedAt: row.finished_at,
    dueOn: row.due_on,
    assigneeId: row.assignee_id,
  };
}

/**
 * Adds a card titled `title` at the foot of `columnId`. Throws the database's refusal: a blank
 * or overlong title (code 22023, written for people), or a column the person can't change
 * (the same as one that doesn't exist).
 */
export async function createCard(db: Db, columnId: string, title: string): Promise<Card> {
  const { data: id, error } = await db.rpc("create_card", {
    target_column: columnId,
    card_title: title,
  });
  if (error) throw error;

  const { data, error: readError } = await db.from("cards").select(CARD_FIELDS).eq("id", id).single();
  if (readError) throw readError;
  return toCard(data);
}

/**
 * Moves a card to another column, or to another place in its own, in one step. Returns the
 * id of the move, for `undoLastMove`: null for a reorder within the card's column (only a change
 * of column is a move, recorded and undoable) or a drop where the card already was.
 * Throws the database's refusal: a card or column out of reach (P0002), or a column on
 * another board (22023), both written for people.
 */
export async function moveCard(
  db: Db,
  cardId: string,
  target: MoveTarget,
): Promise<{ moveId: number | null }> {
  const { data, error } = await db.rpc("move_card", {
    target_card: cardId,
    target_column: target.columnId,
    before_card: target.beforeCardId ?? undefined,
  });
  if (error) throw error;
  return { moveId: data };
}

/**
 * Sets the day a card is due ("2026-12-10"), or takes its due day off when `due` is null. The
 * card keeps the first day it was ever given. Throws the database's refusal: a card out of reach
 * or archived (P0002), written for people.
 */
export async function setCardDue(db: Db, cardId: string, due: string | null): Promise<void> {
  // The generated type has no null for an argument; the function takes one and clears the day.
  const { error } = await db.rpc("set_card_due", { target_card: cardId, due: due as string });
  if (error) throw error;
}

/**
 * Puts a card back where its last move took it from. Given `moveId`, undoes only that move.
 * Throws a refusal written for people (55000) when the card has moved since, its old column
 * has been removed, or it hasn't been moved.
 */
export async function undoLastMove(db: Db, cardId: string, moveId?: number): Promise<void> {
  const { error } = await db.rpc("undo_last_move", {
    target_card: cardId,
    expected_move: moveId,
  });
  if (error) throw error;
}

export type CardHistoryEntry = {
  event: Database["public"]["Enums"]["card_event"];
  /** The column the card left, as it was named then; null when it didn't come from one. */
  fromColumn: string | null;
  /** The column the card was made in or went to, as it was named then. */
  toColumn: string | null;
  at: string;
};

/** What happened to a card, oldest first. Empty when the person can't open its board. */
export async function listCardHistory(db: Db, cardId: string): Promise<CardHistoryEntry[]> {
  const { data, error } = await db
    .from("card_history")
    .select("event, from_column_name, to_column_name, happened_at")
    .eq("card_id", cardId)
    .order("id");
  if (error) throw error;
  return data.map((row) => ({
    event: row.event,
    fromColumn: row.from_column_name,
    toColumn: row.to_column_name,
    at: row.happened_at,
  }));
}
