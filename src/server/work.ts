// Work across boards: every card on the boards of a workspace that the signed-in person can
// open, each with its board and column. Home reads it to say what the person is doing, and
// search reads it to find a card. Row-level security decides which boards come back.

import type { ColumnType } from "@/lib/boards/column-types";
import type { Db } from "@/lib/supabase/db";

export type WorkCard = {
  id: string;
  title: string;
  /** When the card entered a done column; null while it isn't in one. */
  finishedAt: string | null;
  /** The day the card is due ("2026-12-10"), or null when it has no due date. */
  dueOn: string | null;
  board: { id: string; code: string; name: string; icon: string | null };
  column: { id: string; name: string; type: ColumnType };
};

/**
 * The cards on `workspaceId`'s boards that aren't archived: boards oldest first, then each
 * board's columns left to right, then each column's cards top to bottom. Empty when the person
 * isn't in the workspace.
 */
export async function listMyWork(db: Db, workspaceId: string): Promise<WorkCard[]> {
  const { data, error } = await db
    .from("cards")
    .select(
      "id, title, finished_at, due_on, position, board_columns!inner(id, name, type, position), boards!inner(id, code, name, icon, created_at, workspace_id)",
    )
    .eq("boards.workspace_id", workspaceId)
    .is("archived_at", null);
  if (error) throw error;

  return data
    .toSorted(
      (a, b) =>
        compare(a.boards.created_at, b.boards.created_at) ||
        compare(a.boards.id, b.boards.id) ||
        compare(a.board_columns.position, b.board_columns.position) ||
        compare(a.position, b.position) ||
        compare(a.id, b.id),
    )
    .map((row) => ({
      id: row.id,
      title: row.title,
      finishedAt: row.finished_at,
      dueOn: row.due_on,
      board: { id: row.boards.id, code: row.boards.code, name: row.boards.name, icon: row.boards.icon },
      column: { id: row.board_columns.id, name: row.board_columns.name, type: row.board_columns.type },
    }));
}

/** Byte-wise, the order the database's order keys are written to sort in. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
