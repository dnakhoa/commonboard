"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { boardPath } from "@/lib/boards/board-link";
import { BOARD_TEMPLATES, boardTemplate } from "@/lib/boards/templates";
import { createRequestDb } from "@/lib/supabase/server";
import { type BoardSummary, createBoard } from "@/server/boards";
import { ensureMyWorkspace } from "@/server/workspaces";

export type NewBoardState = { name: string; templateId: string; icon: string; reason: string | null };

/** Creates the board in the person's workspace, with its template's columns, and opens it. */
export async function createBoardAction(
  _previous: NewBoardState,
  form: FormData,
): Promise<NewBoardState> {
  const name = String(form.get("name") ?? "");
  const template = boardTemplate(String(form.get("template") ?? "")) ?? BOARD_TEMPLATES[0];
  const icon = String(form.get("icon") ?? "");
  const db = await createRequestDb();
  const workspace = await ensureMyWorkspace(db);

  let board: BoardSummary;
  try {
    board = await createBoard(db, workspace.id, name, { icon: icon || null, columns: template.columns });
  } catch (error) {
    // The database's refusals of a name or icon (blank, too long) are written for people.
    if (isRefusal(error)) return { name, templateId: template.id, icon, reason: error.message };
    throw error;
  }

  refresh(); // the sidebar lists the new board
  redirect(boardPath(board));
}

function isRefusal(error: unknown): error is { message: string } {
  return typeof error === "object" && error !== null && "code" in error && error.code === "22023";
}
