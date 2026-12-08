"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { boardPath } from "@/lib/boards/board-link";
import type { ColumnType } from "@/lib/boards/column-types";
import { cleanName } from "@/lib/people/person";
import { createRequestDb } from "@/lib/supabase/server";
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

  const db = await createRequestDb();
  const { error } = await db.auth.updateUser({ data: { display_name: clean.name } });
  if (error) {
    console.error("Saving a name failed", error);
    return { name: typed, reason: "Couldn't save your name. Try again.", saved: false };
  }
  // The session's token carries the name, so take a fresh one for pages read from now on.
  await db.auth.refreshSession();
  refresh();
  return { name: clean.name, reason: null, saved: true };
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
