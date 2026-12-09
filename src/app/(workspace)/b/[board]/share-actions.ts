"use server";

// What the Share box changes: who is on the board and what each may do. Each returns the
// database's refusal as words for the person, or null when it went through, and has the board
// read again.

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { Db } from "@/lib/supabase/db";
import { isRefusal } from "@/lib/supabase/refusal";
import { createRequestDb } from "@/lib/supabase/server";
import {
  type BoardRole,
  cancelInvite,
  dismissBoardWelcome,
  removeFromBoard,
  setBoardRole,
} from "@/server/sharing";
import { emailInvite, shareAndEmail } from "./invite";

export type ShareResult = {
  reason: string | null;
  /** What happened, when it needs saying: "on the board now", or why no email went. */
  note: string | null;
};

async function run(what: string, change: (db: Db) => Promise<string | null | void>): Promise<ShareResult> {
  try {
    const note = await change(await createRequestDb());
    return { reason: null, note: note ?? null };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message, note: null };
    console.error(`${what} failed`, error);
    return { reason: `Couldn't ${what}. Try again.`, note: null };
  } finally {
    refresh();
  }
}

/** Shares the board with `email`, emailing them when they have no account yet. */
export async function shareBoardAction(boardId: string, email: string, role: BoardRole): Promise<ShareResult> {
  return run("share the board", (db) => shareAndEmail(db, boardId, email, role));
}

/** Sends an unused invite's email again. */
export async function resendInviteAction(boardId: string, email: string): Promise<ShareResult> {
  return run("send the invite again", (db) => emailInvite(db, boardId, email));
}

export async function cancelInviteAction(boardId: string, email: string): Promise<ShareResult> {
  return run("cancel the invite", (db) => cancelInvite(db, boardId, email));
}

export async function setBoardRoleAction(boardId: string, personId: string, role: BoardRole): Promise<ShareResult> {
  return run("change what they can do", (db) => setBoardRole(db, boardId, personId, role));
}

export async function removeFromBoardAction(boardId: string, personId: string): Promise<ShareResult> {
  return run("take them off the board", (db) => removeFromBoard(db, boardId, personId));
}

/** Takes the signed-in person off the board and goes Home. */
export async function leaveBoardAction(boardId: string): Promise<ShareResult> {
  const result = await run("leave the board", async (db) => {
    const { data } = await db.auth.getClaims();
    if (!data?.claims.sub) throw new Error("Not signed in.");
    await removeFromBoard(db, boardId, data.claims.sub);
  });
  if (!result.reason) redirect("/");
  return result;
}

export async function dismissWelcomeAction(boardId: string): Promise<void> {
  await run("hide the note", (db) => dismissBoardWelcome(db, boardId));
}
