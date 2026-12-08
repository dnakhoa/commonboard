// Card service: add cards and read them. A thin layer over the database, which numbers and
// orders cards, stamps their finished time and refuses what the person may not do.

import { type CardState, cardState, type ColumnType } from "@/lib/boards/column-types";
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
};

/** What to read for a card; its column's type gives its state. */
export const CARD_FIELDS = "id, number, column_id, title, finished_at, board_columns(type)";

type CardRow = {
  id: string;
  number: number;
  column_id: string;
  title: string;
  finished_at: string | null;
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
