// Board service: create boards and read them with their columns. A thin layer over the
// database, whose row-level security decides who may open which board.

import type { ColumnType } from "@/lib/boards/column-types";
import type { Db } from "@/lib/supabase/db";
import { type Card, CARD_FIELDS, toCard } from "./cards";

export type BoardSummary = {
  id: string;
  /** Identifies the board in its link. */
  code: string;
  name: string;
  /** One emoji shown beside the name, or null for none. */
  icon: string | null;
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

export type Board = BoardSummary & {
  workspaceId: string;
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
    .select("id, code, name, icon")
    .eq("id", id)
    .single();
  if (readError) throw readError;
  return data;
}

/** The boards in `workspaceId` the signed-in person can open, oldest first. */
export async function listMyBoards(db: Db, workspaceId: string): Promise<BoardSummary[]> {
  const { data, error } = await db
    .from("boards")
    .select("id, code, name, icon")
    .eq("workspace_id", workspaceId)
    .order("created_at")
    .order("id");
  if (error) throw error;
  return data;
}

/** A board with its columns and cards, or null when it doesn't exist or the person can't open it. */
export async function getBoard(db: Db, code: string): Promise<Board | null> {
  const { data, error } = await db
    .from("boards")
    .select("id, code, name, icon, workspace_id, workspaces(time_zone), board_columns(id, name, type, card_limit)")
    .eq("code", code)
    .order("position", { referencedTable: "board_columns" })
    .order("id", { referencedTable: "board_columns" })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  // Everyone who can open a board belongs to its workspace (guests, who won't, aren't built yet).
  if (!data.workspaces) throw new Error(`The workspace of board ${data.code} could not be read.`);

  const { data: cards, error: cardsError } = await db
    .from("cards")
    .select(CARD_FIELDS)
    .eq("board_id", data.id)
    .is("archived_at", null)
    .order("position")
    .order("id");
  if (cardsError) throw cardsError;

  return {
    id: data.id,
    code: data.code,
    name: data.name,
    icon: data.icon,
    workspaceId: data.workspace_id,
    timeZone: data.workspaces.time_zone,
    columns: data.board_columns.map((column) => ({
      id: column.id,
      name: column.name,
      type: column.type,
      limit: column.card_limit,
    })),
    cards: cards.map(toCard),
  };
}
