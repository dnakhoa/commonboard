"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { boardPath } from "@/lib/boards/board-link";
import { BOARD_TEMPLATES, boardTemplate } from "@/lib/boards/templates";
import { createRequestDb } from "@/lib/supabase/server";
import type { BoardSummary } from "@/server/boards";
import { startBoard } from "@/server/start-board";
import { ensureMyWorkspace } from "@/server/workspaces";
import { isRefusal } from "@/lib/supabase/refusal";
import type { BoardRole } from "@/server/sharing";
import { shareAndEmail } from "../../b/[board]/invite";

export type NewBoardState = {
  name: string;
  templateId: string;
  icon: string;
  /** The emails to share it with, when the person picked "Me and others". */
  invites: string[];
  reason: string | null;
};

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Creates the board in the person's workspace from its starting point, shares it with the
 * emails given under "Me and others", and opens it.
 */
export async function createBoardAction(
  _previous: NewBoardState,
  form: FormData,
): Promise<NewBoardState> {
  const name = String(form.get("name") ?? "");
  const template = boardTemplate(String(form.get("template") ?? "")) ?? BOARD_TEMPLATES[0];
  const icon = String(form.get("icon") ?? "");
  const invites =
    form.get("who") === "others"
      ? [...new Set(form.getAll("invite").map((one) => String(one).trim().replace(/[,;]+$/, "")).filter(Boolean))]
      : [];
  const role: BoardRole = form.get("inviteRole") === "viewer" ? "viewer" : "editor";
  const kept = { name, templateId: template.id, icon, invites };
  const wrong = invites.find((one) => !EMAIL_SHAPE.test(one));
  if (wrong) return { ...kept, reason: `"${wrong}" isn't an email address.` };
  const db = await createRequestDb();
  const workspace = await ensureMyWorkspace(db);

  let board: BoardSummary;
  try {
    board = await startBoard(db, workspace.id, { ...template, name, icon: icon || null });
  } catch (error) {
    // The database's refusals of a name or icon (blank, too long) are written for people.
    if (isRefusal(error)) return { ...kept, reason: error.message };
    throw error;
  }

  // The board is made; an invite that fails still leaves it, and its Share box shows who's on it.
  for (const email of invites) {
    try {
      await shareAndEmail(db, board.id, email, role);
    } catch (error) {
      if (!isRefusal(error)) console.error("sharing a new board failed", error);
    }
  }

  refresh(); // the sidebar lists the new board
  redirect(boardPath(board));
}
