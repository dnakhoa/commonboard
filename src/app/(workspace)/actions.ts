"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { boardPath } from "@/lib/boards/board-link";
import { BOARD_TEMPLATES, boardTemplate } from "@/lib/boards/templates";
import { todayIn } from "@/lib/calendar/calendar";
import { cleanName } from "@/lib/people/person";
import type { SearchIndex } from "@/lib/search/answers";
import type { Db } from "@/lib/supabase/db";
import { createRequestDb } from "@/lib/supabase/server";
import { readSearchIndex } from "@/server/search";
import { signOut, signOutEverywhere } from "@/server/sign-in";
import { startBoard } from "@/server/start-board";
import { ensureMyWorkspace } from "@/server/workspaces";
import { readSignedIn } from "./signed-in";

export async function signOutAction() {
  await signOut(await createRequestDb());
  redirect("/sign-in");
}

export async function signOutEverywhereAction() {
  await signOutEverywhere(await createRequestDb());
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

  let path: string;
  try {
    const workspace = await ensureMyWorkspace(db);
    path = boardPath(await startBoard(db, workspace.id, template));
  } catch (error) {
    console.error("starting the first board failed", error);
    return { name: typed, reason: "Couldn't make the board. Try again." };
  }
  refresh(); // the sidebar lists the new board
  redirect(path);
}

/** Every board and card the person can open, shared ones too, for Search to answer from. */
export async function searchIndexAction(): Promise<SearchIndex> {
  const { db, workspace } = await readSignedIn();
  return readSearchIndex(db, todayIn(new Date(), workspace.timeZone));
}
