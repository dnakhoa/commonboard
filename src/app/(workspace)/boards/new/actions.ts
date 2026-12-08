"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { boardPath } from "@/lib/boards/board-link";
import { createRequestDb } from "@/lib/supabase/server";
import { type BoardSummary, createBoard } from "@/server/boards";
import { ensureMyWorkspace } from "@/server/workspaces";

export type NewBoardState = { name: string; reason: string | null };

/** Creates the board in the person's workspace and opens it. */
export async function createBoardAction(
  _previous: NewBoardState,
  form: FormData,
): Promise<NewBoardState> {
  const name = String(form.get("name") ?? "");
  const db = await createRequestDb();
  const workspace = await ensureMyWorkspace(db);

  let board: BoardSummary;
  try {
    board = await createBoard(db, workspace.id, name);
  } catch (error) {
    // The database's refusals of a name (blank, too long) are written for people.
    if (isInvalidName(error)) return { name, reason: error.message };
    throw error;
  }

  refresh(); // the sidebar lists the new board
  redirect(boardPath(board));
}

function isInvalidName(error: unknown): error is { message: string } {
  return typeof error === "object" && error !== null && "code" in error && error.code === "22023";
}
