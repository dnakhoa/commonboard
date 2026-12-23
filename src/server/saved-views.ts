// Saved views: a name for a way of looking at a board. What a view shows is the query string the
// board's address already holds. A view is its maker's own, or shared with everyone on the board.

import type { Db } from "@/lib/supabase/db";

export const MAX_SAVED_VIEWS = 50;

export type SavedView = {
  id: string;
  name: string;
  /** Without its "?". Empty for the board as it opens. */
  query: string;
  isShared: boolean;
  /** Whether the person asking saved it, and so may change it. */
  isMine: boolean;
};

/** The shared views on a board and the person's own, oldest first. Empty when it is out of reach. */
export async function listSavedViews(db: Db, boardId: string): Promise<SavedView[]> {
  const { data, error } = await db.rpc("views_on_board", { target_board: boardId });
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    query: row.query,
    isShared: row.is_shared,
    isMine: row.is_mine,
  }));
}

/**
 * Saves a view and returns its id. Anyone who can open the board saves views of their own; the owner
 * and editors can share one. Throws the database's refusal for a blank, long or taken name (22023),
 * or a viewer who shares (55000).
 */
export async function saveView(
  db: Db,
  boardId: string,
  view: { name: string; query: string; isShared?: boolean },
): Promise<string> {
  const { data, error } = await db.rpc("save_view", {
    target_board: boardId,
    view_name: view.name,
    view_query: view.query,
    shared: view.isShared ?? false,
  });
  if (error) throw error;
  return data;
}

/** Changes one of the person's own views, whole. Throws (55000) when someone else saved it. */
export async function updateView(
  db: Db,
  viewId: string,
  view: { name: string; query: string; isShared: boolean },
): Promise<void> {
  const { error } = await db.rpc("update_view", {
    target_view: viewId,
    view_name: view.name,
    view_query: view.query,
    shared: view.isShared,
  });
  if (error) throw error;
}

/** Removes the person's own view, or any shared one on a board they own. */
export async function removeView(db: Db, viewId: string): Promise<void> {
  const { error } = await db.rpc("remove_view", { target_view: viewId });
  if (error) throw error;
}
