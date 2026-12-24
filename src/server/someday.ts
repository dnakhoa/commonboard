// Someday: cards parked in set-aside columns. A board's Someday column is its first set-aside
// column; a board without one is asked before it gets a column named Someday.

import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import type { Db } from "@/lib/supabase/db";
import { undoLastMove } from "./cards";
import { unpickFromMyDay } from "./my-day";

/** Where a card sent to Someday went, or that its board needs a Someday column first. */
export type SomedaySend =
  | { columnNeeded: false; columnId: string; moveId: number | null }
  | { columnNeeded: true };

/**
 * Moves a card to the foot of its board's first set-aside column. A card already in a set-aside
 * column stays (no move id). When the board has none, nothing moves and `columnNeeded` is true.
 * Throws a card out of reach (P0002), written for people.
 */
export async function sendToSomeday(db: Db, cardId: string): Promise<SomedaySend> {
  const { data, error } = await db.rpc("send_to_someday", { target_card: cardId });
  if (error) throw error;
  const row = data[0];
  if (!row?.someday_column) return { columnNeeded: true };
  return { columnNeeded: false, columnId: row.someday_column, moveId: row.move_id ?? null };
}

/** What adding a Someday column did, for `undoSomedayColumn`. */
export type SomedayColumnAdded = { columnId: string; moveId: number | null };

/**
 * Adds a set-aside column named Someday at the right end of the card's board and moves the card
 * there. Throws the database's refusals: a card out of reach (P0002), a board at 20 columns or
 * with a column already called Someday (22023), written for people.
 */
export async function addSomedayColumn(db: Db, cardId: string): Promise<SomedayColumnAdded> {
  const { data, error } = await db.rpc("add_someday_column", { target_card: cardId });
  if (error) throw error;
  const [row] = data;
  return { columnId: row.someday_column, moveId: row.move_id ?? null };
}

/**
 * Undoes `addSomedayColumn`: moves the card back and removes the Someday column if it is empty.
 * Throws a refusal written for people (55000) when the card has moved since.
 */
export async function undoSomedayColumn(db: Db, cardId: string, added: SomedayColumnAdded): Promise<void> {
  const { error } = await db.rpc("undo_someday_column", {
    target_card: cardId,
    target_column: added.columnId,
    // With no move to undo, the database refuses it as one that can't be undone.
    expected_move: added.moveId ?? -1,
  });
  if (error) throw error;
}

/** The board's Someday column after `addEmptySomedayColumn`, and whether it was added just now. */
export type SomedayColumnMade = { columnId: string; added: boolean };

/**
 * Gives the card's board an empty set-aside column named Someday at its right end, moving
 * nothing: Close the day moves the card only when the day closes. A board that has a set-aside
 * column by now keeps it (`added` false). Throws the same refusals as `addSomedayColumn`.
 */
export async function addEmptySomedayColumn(db: Db, cardId: string): Promise<SomedayColumnMade> {
  const { data, error } = await db.rpc("add_empty_someday_column", { target_card: cardId });
  if (error) throw error;
  const [row] = data;
  return { columnId: row.someday_column, added: row.added };
}

/**
 * Undoes `addEmptySomedayColumn`: removes the Someday column from the card's board while it is
 * still empty. Throws a card out of reach (P0002), or a refusal written for people (55000) once
 * a card is in it.
 */
export async function removeEmptySomedayColumn(db: Db, cardId: string, columnId: string): Promise<void> {
  const { error } = await db.rpc("remove_empty_someday_column", { target_card: cardId, target_column: columnId });
  if (error) throw error;
}

/** How many Someday cards Home shows. */
export const SOMEDAY_SHELF_SIZE = 6;

export type SomedayCard = {
  id: string;
  title: string;
  board: { code: string; name: string; icon: string | null; colour: BoardColour };
};

/**
 * The cards parked in set-aside columns on the boards in `workspaceId` the signed-in person can
 * open, newest arrival first, six at most, with how many more there are.
 */
export async function listSomeday(db: Db, workspaceId: string): Promise<{ cards: SomedayCard[]; more: number }> {
  const { data, error } = await db.rpc("someday_cards", {
    target_workspace: workspaceId,
    how_many: SOMEDAY_SHELF_SIZE,
  });
  if (error) throw error;
  const cards = data.map((row) => ({
    id: row.id,
    title: row.title,
    board: { code: row.board_code, name: row.board_name, icon: row.board_icon, colour: row.board_colour },
  }));
  return { cards, more: Math.max(0, (data[0]?.total ?? 0) - cards.length) };
}

/**
 * The sun on a Someday sticker: puts the card in today's My Day and moves it to its board's first
 * to-do column (its leftmost column when it has none), both or neither. A full My Day refuses
 * (22023, written for people) and nothing changes; a card out of reach is refused too (P0002).
 * Answers with the move, for `undoBringToToday`; null when it was in that column already.
 */
export async function bringToToday(db: Db, cardId: string): Promise<{ moveId: number | null }> {
  const before = await lastMoveOf(db, cardId);
  const { error } = await db.rpc("bring_to_today", { target_card: cardId });
  if (error) throw error;
  const after = await lastMoveOf(db, cardId);
  return { moveId: after === before ? null : after };
}

/**
 * Undoes `bringToToday`: the card goes back to its place in the set-aside column, and off My Day.
 * Throws a refusal written for people (55000) when it has moved since, and changes nothing.
 */
export async function undoBringToToday(db: Db, cardId: string, moveId: number): Promise<void> {
  await undoLastMove(db, cardId, moveId);
  await unpickFromMyDay(db, cardId);
}

async function lastMoveOf(db: Db, cardId: string): Promise<number | null> {
  const { data, error } = await db
    .from("card_history")
    .select("id")
    .eq("card_id", cardId)
    .eq("event", "moved")
    .order("id", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data[0]?.id ?? null;
}

/**
 * What the Someday question draws: the card's title, the column it would stay in, and its board
 * in miniature. Capture asks before its card exists, so the card here has no id.
 */
export type SomedayPicture = Omit<SomedayAsk, "card"> & { card: { title: string } };

/** What the Someday question shows: the card, where it is now, and its board in miniature. */
export type SomedayAsk = {
  card: { id: string; title: string };
  /** The name of the card's column now, for "Keep it in To do". */
  columnName: string;
  board: { name: string; icon: string | null; colour: BoardColour };
  /** The board's columns, left to right. */
  columns: { name: string; type: ColumnType }[];
};

/** The Someday question for a card whose board has no set-aside column; null when out of reach. */
export async function readSomedayAsk(db: Db, cardId: string): Promise<SomedayAsk | null> {
  const { data: card, error } = await db
    .from("cards")
    .select("id, title, column_id, board_id, boards!inner(name, icon, colour)")
    .eq("id", cardId)
    .maybeSingle();
  if (error) throw error;
  if (!card) return null;
  const { data: columns, error: columnsError } = await db
    .from("board_columns")
    .select("id, name, type")
    .eq("board_id", card.board_id)
    .order("position")
    .order("id");
  if (columnsError) throw columnsError;
  return {
    card: { id: card.id, title: card.title },
    columnName: columns.find((column) => column.id === card.column_id)?.name ?? "",
    board: { name: card.boards.name, icon: card.boards.icon, colour: card.boards.colour },
    columns: columns.map(({ name, type }) => ({ name, type })),
  };
}
