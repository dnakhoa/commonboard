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
};

export type Column = {
  id: string;
  name: string;
  type: ColumnType;
  /** How many cards the column should hold; null when it has no limit. */
  limit: number | null;
};

export type Board = BoardSummary & {
  workspaceId: string;
  /** Left to right. */
  columns: Column[];
  /** The board's cards that aren't archived, top to bottom within each column. */
  cards: Card[];
};

/**
 * Creates a board in `workspaceId` with the signed-in person on it, seeded with five columns.
 * Throws when the person isn't in that workspace (the same as when it doesn't exist).
 */
export async function createBoard(
  db: Db,
  workspaceId: string,
  name: string,
): Promise<BoardSummary> {
  const { data: id, error } = await db.rpc("create_board", {
    target_workspace: workspaceId,
    board_name: name,
  });
  if (error) throw error;

  const { data, error: readError } = await db
    .from("boards")
    .select("id, code, name")
    .eq("id", id)
    .single();
  if (readError) throw readError;
  return data;
}

/** The boards in `workspaceId` the signed-in person can open, oldest first. */
export async function listMyBoards(db: Db, workspaceId: string): Promise<BoardSummary[]> {
  const { data, error } = await db
    .from("boards")
    .select("id, code, name")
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
    .select("id, code, name, workspace_id, board_columns(id, name, type, card_limit)")
    .eq("code", code)
    .order("position", { referencedTable: "board_columns" })
    .order("id", { referencedTable: "board_columns" })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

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
    workspaceId: data.workspace_id,
    columns: data.board_columns.map((column) => ({
      id: column.id,
      name: column.name,
      type: column.type,
      limit: column.card_limit,
    })),
    cards: cards.map(toCard),
  };
}
