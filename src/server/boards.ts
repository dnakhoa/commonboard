// Board service: create boards and read them with their columns. A thin layer over the
// database, whose row-level security decides who may open which board.

import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import type { BoardField } from "@/lib/boards/fields";
import type { Db } from "@/lib/supabase/db";
import { addDays, todayIn } from "@/lib/calendar/calendar";
import { LAST_DONE_DAYS } from "@/lib/cards/repeats";
import { bringBackRepeatingCards, type Card, CARD_FIELDS, listDoneDays, toCard } from "./cards";
import { everyRow } from "./every-row";
import { BOARD_FIELD_COLUMNS, toBoardFields } from "./fields";

export type BoardSummary = {
  id: string;
  /** Identifies the board in its link. */
  code: string;
  name: string;
  /** One emoji shown beside the name, or null for none. */
  icon: string | null;
  /** The pastel its cards wear on Home. */
  colour: BoardColour;
};

/** A column a new board starts with. */
export type StartingColumn = { name: string; type: ColumnType };

export type Column = {
  id: string;
  name: string;
  type: ColumnType;
  /** How many cards the column should hold; null when it has no limit. */
  limit: number | null;
};

/** A board's label: a name and one of the six board colours. */
export type Label = { id: string; name: string; colour: BoardColour };

export type Board = BoardSummary & {
  workspaceId: string;
  /** When the board was archived, or null while it's in use. */
  archivedAt: string | null;
  /** The board's labels, oldest first. */
  labels: Label[];
  /** The board's custom fields, in the board's order. */
  fields: BoardField[];
  /** The IANA time zone of the board's workspace, which every day on its cards is read in. */
  timeZone: string;
  /** Left to right. */
  columns: Column[];
  /** The board's cards that aren't archived, top to bottom within each column. */
  cards: Card[];
};

/**
 * Creates a board in `workspaceId` with the signed-in person on it. It starts with `columns`,
 * left to right, or when none are given with To do, Doing, Waiting, Done and Not doing.
 * Throws when the person isn't in that workspace (the same as when it doesn't exist), and the
 * database's refusals of a name, icon or column (code 22023), written for people.
 */
export async function createBoard(
  db: Db,
  workspaceId: string,
  name: string,
  { icon, columns }: { icon?: string | null; columns?: StartingColumn[] } = {},
): Promise<BoardSummary> {
  const { data: id, error } = await db.rpc("create_board", {
    target_workspace: workspaceId,
    board_name: name,
    board_icon: icon ?? undefined,
    starting_columns: columns,
  });
  if (error) throw error;

  const { data, error: readError } = await db
    .from("boards")
    .select("id, code, name, icon, colour")
    .eq("id", id)
    .single();
  if (readError) throw readError;
  return data;
}

/**
 * The boards the signed-in person can open and that aren't archived, oldest first: their own and
 * the ones shared with them. Row-level security decides which those are.
 */
export async function listMyBoards(db: Db): Promise<BoardSummary[]> {
  const { data, error } = await db
    .from("boards")
    .select("id, code, name, icon, colour")
    .is("archived_at", null)
    .order("created_at")
    .order("id");
  if (error) throw error;
  return data;
}

export type ArchivedBoard = BoardSummary & { archivedAt: string };

/** The archived boards the signed-in person can open, the most recently archived first. */
export async function listArchivedBoards(db: Db): Promise<ArchivedBoard[]> {
  const { data, error } = await db
    .from("boards")
    .select("id, code, name, icon, colour, archived_at")
    .not("archived_at", "is", null)
    .order("archived_at", { ascending: false })
    .order("id");
  if (error) throw error;
  return data.map(({ archived_at, ...board }) => ({ ...board, archivedAt: archived_at as string }));
}

/** Takes a board out of the sidebar and the workspace's lists. Its cards stay as they are. */
export async function archiveBoard(db: Db, boardId: string): Promise<void> {
  const { error } = await db.rpc("archive_board", { target_board: boardId });
  if (error) throw error;
}

/** Brings an archived board back. */
export async function restoreBoard(db: Db, boardId: string): Promise<void> {
  const { error } = await db.rpc("restore_board", { target_board: boardId });
  if (error) throw error;
}

/** A board with its columns and cards, or null when it doesn't exist or the person can't open it. */
export async function getBoard(db: Db, code: string): Promise<Board | null> {
  const { data, error } = await db
    .from("boards")
    .select(
      `id, code, name, icon, colour, archived_at, workspace_id, workspaces(time_zone), board_columns(id, name, type, card_limit), board_labels(id, name, colour, created_at), board_fields(${BOARD_FIELD_COLUMNS})`,
    )
    .eq("code", code)
    .order("position", { referencedTable: "board_columns" })
    .order("id", { referencedTable: "board_columns" })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  // Everyone who can open a board reads its workspace: its members, and the people it's shared with.
  if (!data.workspaces) throw new Error(`The workspace of board ${data.code} could not be read.`);
  const timeZone = data.workspaces.time_zone;

  // Repeating cards whose day has come go back before the board is read.
  await bringBackRepeatingCards(db, data.workspace_id, data.id);

  const cards = await everyRow((from, to) =>
    db
      .from("cards")
      .select(CARD_FIELDS)
      .eq("board_id", data.id)
      .is("archived_at", null)
      .order("position")
      .order("id")
      .range(from, to),
  );

  const doneColumnIds = data.board_columns.filter((c) => c.type === "done").map((c) => c.id);
  // Two weeks of done days for the dots; an "after" card shows its last few, however long ago.
  const byRule = (after: boolean) =>
    cards.filter((card) => card.repeats && (card.repeats === "after") === after).map((card) => card.id);
  const since = addDays(todayIn(new Date(), timeZone), -15);
  const [doneDays, afterDoneDays] = await Promise.all([
    listDoneDays(db, byRule(false), doneColumnIds, since, timeZone),
    listDoneDays(db, byRule(true), doneColumnIds, "1970-01-01", timeZone),
  ]);
  for (const [id, days] of afterDoneDays) doneDays.set(id, days.sort().reverse().slice(0, LAST_DONE_DAYS));

  return {
    id: data.id,
    code: data.code,
    name: data.name,
    icon: data.icon,
    colour: data.colour,
    workspaceId: data.workspace_id,
    archivedAt: data.archived_at,
    labels: data.board_labels
      .toSorted((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
      .map(({ id, name, colour }) => ({ id, name, colour })),
    fields: toBoardFields(data.board_fields),
    timeZone,
    columns: data.board_columns.map((column) => ({
      id: column.id,
      name: column.name,
      type: column.type,
      limit: column.card_limit,
    })),
    cards: cards.map((row) => ({ ...toCard(row), doneDays: doneDays.get(row.id) ?? [] })),
  };
}

/**
 * Renames a board, sets its icon (null for none) and, when given, its colour. Throws a blank or
 * overlong name, an icon that isn't one emoji or an unknown colour (22023), or a board out of
 * reach (P0002).
 */
export async function updateBoard(
  db: Db,
  boardId: string,
  name: string,
  icon: string | null,
  colour?: BoardColour,
): Promise<void> {
  const { error } = await db.rpc("update_board", {
    target_board: boardId,
    board_name: name,
    board_icon: icon as string,
    board_colour: colour,
  });
  if (error) throw error;
}

/**
 * Adds a column called `name` of `type`, before `beforeColumnId` or at the right end. Returns
 * its id. Throws a blank, overlong or repeated name, or a twenty-first column (22023).
 */
export async function addColumn(
  db: Db,
  boardId: string,
  name: string,
  type: ColumnType,
  beforeColumnId?: string,
): Promise<string> {
  const { data, error } = await db.rpc("add_column", {
    target_board: boardId,
    column_name: name,
    column_type: type,
    before_column: beforeColumnId,
  });
  if (error) throw error;
  return data;
}

/** Renames a column and sets its type. A change to or from done stamps or clears finished times. */
export async function updateColumn(db: Db, columnId: string, name: string, type: ColumnType): Promise<void> {
  const { error } = await db.rpc("update_column", { target_column: columnId, column_name: name, column_type: type });
  if (error) throw error;
}

/** Moves a column to sit before `beforeColumnId`, or to the right end. */
export async function moveColumn(db: Db, columnId: string, beforeColumnId?: string): Promise<void> {
  const { error } = await db.rpc("move_column", { target_column: columnId, before_column: beforeColumnId });
  if (error) throw error;
}

/**
 * Removes a column. Its cards go to the foot of `moveCardsTo`; a column with cards and nowhere to
 * send them is refused (55000), and so is a board's last column (22023).
 */
export async function removeColumn(db: Db, columnId: string, moveCardsTo?: string): Promise<void> {
  const { error } = await db.rpc("remove_column", { target_column: columnId, move_cards_to: moveCardsTo });
  if (error) throw error;
}

/**
 * Sets how many cards a column should hold, or takes the limit off with null. A warning on the
 * board, never enforced. Throws a limit outside 1 to 999 (22023).
 */
export async function setColumnLimit(db: Db, columnId: string, limit: number | null): Promise<void> {
  const { error } = await db.rpc("set_column_limit", { target_column: columnId, new_limit: limit ?? undefined });
  if (error) throw error;
}
