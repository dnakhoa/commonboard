// Sharing a board with an email, and the email that goes with it: used by the Share box and by
// New board's "Who's on it?".

import { boardPath } from "@/lib/boards/board-link";
import { askForAccessUrl } from "@/lib/auth/invite-only";
import { requestOrigin } from "@/lib/auth/request-origin";
import { personFromClaims } from "@/lib/people/person";
import type { Db } from "@/lib/supabase/db";
import { createSignedOutDb } from "@/lib/supabase/server";
import { sendSignInLink } from "@/server/sign-in";
import { type BoardRole, shareBoard } from "@/server/sharing";

/**
 * Shares the board with `email` and says what happened, when it needs saying. Someone with an
 * account is on the board at once and sees it on their next visit. An email with no account is
 * sent a link that makes the account and opens the board; on an invite-only site no account can
 * be made that way, so the invite waits until the site's owner lets that email in. Throws the
 * database's refusals.
 */
export async function shareAndEmail(db: Db, boardId: string, email: string, role: BoardRole): Promise<string | null> {
  const outcome = await shareBoard(db, boardId, email, role);
  if (outcome === "already") return "They're on this board already.";
  if (outcome === "added") return "They're on the board now, and will see it next time they open CommonBoard.";
  return emailInvite(db, boardId, email);
}

/** Emails an invite to `email`, which has no account yet. Says why when no email went. */
export async function emailInvite(db: Db, boardId: string, email: string): Promise<string | null> {
  const [{ data: board, error }, { data: me }] = await Promise.all([
    db.from("boards").select("code, name, workspaces(time_zone)").eq("id", boardId).single(),
    db.auth.getClaims(),
  ]);
  if (error) throw error;
  const sharer = personFromClaims(me?.claims ?? {});
  const inviteOnly = askForAccessUrl() !== null;

  const sent = await sendSignInLink(createSignedOutDb(), email, {
    appOrigin: await requestOrigin(),
    next: boardPath(board),
    // The board's own clock is the best guess at theirs until they sign in from their browser.
    timeZone: board.workspaces?.time_zone,
    inviteOnly,
    invite: { by: sharer.name ?? sharer.email, board: board.name },
  });
  if (sent.ok) return null;
  if (inviteOnly) {
    return "Invite saved. This site is invite-only, so they need an account first: once they're let in, they'll find the board when they sign in.";
  }
  return `Invite saved, but the email didn't go: ${sent.reason} They'll find the board when they first sign in with this email.`;
}
