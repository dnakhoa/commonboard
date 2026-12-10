"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { boardPath } from "@/lib/boards/board-link";
import type { ColumnType } from "@/lib/boards/column-types";
import { BOARD_TEMPLATES, boardTemplate } from "@/lib/boards/templates";
import { cleanName } from "@/lib/people/person";
import type { Db } from "@/lib/supabase/db";
import { createRequestDb } from "@/lib/supabase/server";
import { createBoard } from "@/server/boards";
import { signOut } from "@/server/sign-in";
import { listMyWork } from "@/server/work";
import { ensureMyWorkspace } from "@/server/workspaces";

export async function signOutAction() {
  await signOut(await createRequestDb());
  redirect("/sign-in");
}

export type NameState = { name: string; reason: string | null; saved: boolean };

/** Keeps the name the person wants to be called with their account. */
export async function saveMyNameAction(_previous: NameState, form: FormData): Promise<NameState> {
  const typed = String(form.get("name") ?? "");
  const clean = cleanName(typed);
  if ("reason" in clean) return { name: typed, reason: clean.reason, saved: false };

  const reason = await keepName(await createRequestDb(), clean.name);
  if (reason) return { name: typed, reason, saved: false };
  refresh();
  return { name: clean.name, reason: null, saved: true };
}

/** Saves `name` on the person's account; the words to show when it couldn't be saved. */
async function keepName(db: Db, name: string): Promise<string | null> {
  const { error } = await db.auth.updateUser({ data: { display_name: name } });
  if (error) {
    console.error("Saving a name failed", error);
    return "Couldn't save your name. Try again.";
  }
  // The session's token carries the name, so take a fresh one for pages read from now on.
  await db.auth.refreshSession();
  return null;
}

export type FirstRunState = { name: string; reason: string | null };

/**
 * A first visit: keeps the name the person typed (if any) and makes their first board from the
 * template they picked, then opens it.
 */
export async function startFirstBoardAction(_previous: FirstRunState, form: FormData): Promise<FirstRunState> {
  const typed = String(form.get("name") ?? "");
  const template = boardTemplate(String(form.get("template") ?? "")) ?? BOARD_TEMPLATES[0];
  const db = await createRequestDb();

  if (typed.trim()) {
    const clean = cleanName(typed);
    if ("reason" in clean) return { name: typed, reason: clean.reason };
    const reason = await keepName(db, clean.name);
    if (reason) return { name: typed, reason };
  }

  const workspace = await ensureMyWorkspace(db);
  const board = await createBoard(db, workspace.id, template.name, {
    icon: template.icon,
    columns: template.columns,
  });
  refresh(); // the sidebar lists the new board
  redirect(boardPath(board));
}

export type SearchEntry = {
  kind: "board" | "card";
  label: string;
  href: string;
  /** The board's icon for a board; for a card, its column's type colours its dot. */
  icon: string | null;
  columnType: ColumnType | null;
  /** Where it is: "Board" or "PhD Year 1 · Doing". */
  where: string;
};

/** Every board and card the person can open in their workspace, for the search box to filter. */
export async function searchIndexAction(): Promise<SearchEntry[]> {
  const db = await createRequestDb();
  const workspace = await ensureMyWorkspace(db);
  const work = await listMyWork(db, workspace.id);
  const { data: boards, error } = await db
    .from("boards")
    .select("code, name, icon")
    .eq("workspace_id", workspace.id)
    .is("archived_at", null)
    .order("created_at");
  if (error) throw error;

  return [
    ...boards.map((board) => ({
      kind: "board" as const,
      label: board.name,
      href: boardPath(board),
      icon: board.icon,
      columnType: null,
      where: "Board",
    })),
    ...work.map((card) => ({
      kind: "card" as const,
      label: card.title,
      href: boardPath(card.board),
      icon: card.board.icon,
      columnType: card.column.type,
      where: `${card.board.name} · ${card.column.name}`,
    })),
  ];
}
