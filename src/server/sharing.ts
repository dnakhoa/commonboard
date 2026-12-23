// Sharing service: who is on a board, what each may do, and invites by email. A thin layer over
// the database, which decides who may share, change roles or take people off a board.
//
// A board's owner is the person who made it. Everyone else on it is an editor (changes its
// cards) or a viewer (reads and comments). An invite to an email that already has an account puts the
// person on the board at once; one with no account waits until that email first signs in.

import type { Db } from "@/lib/supabase/db";

export type BoardRole = "editor" | "viewer";

export type BoardPerson = {
  boardId: string;
  id: string;
  /** The name they gave, or null until they give one. */
  name: string | null;
  email: string;
  role: "owner" | BoardRole;
  joinedAt: string;
  isMe: boolean;
};

export type BoardInvite = { email: string; role: BoardRole; invitedAt: string };

/** On the signed-in person's own row: who added them, while they haven't dismissed the note. */
export type BoardWelcome = { boardId: string; addedBy: string };

export type ShareOutcome = "added" | "invited" | "already";

/**
 * Shares `boardId` with `email` as `role`. "added" when the email has an account (they're on the
 * board now), "invited" when it has none yet, "already" when they're on it or invited. Throws the
 * database's refusals, written for people: a viewer sharing, a bad address, a full board.
 */
export async function shareBoard(db: Db, boardId: string, email: string, role: BoardRole): Promise<ShareOutcome> {
  const { data, error } = await db.rpc("share_board", {
    target_board: boardId,
    invitee_email: email,
    invitee_role: role,
  });
  if (error) throw error;
  return data as ShareOutcome;
}

/** Takes back an unused invite. */
export async function cancelInvite(db: Db, boardId: string, email: string): Promise<void> {
  const { error } = await db.rpc("cancel_board_invite", { target_board: boardId, invitee_email: email });
  if (error) throw error;
}

/** Lets `personId` edit the board's cards, or only view them. The owner's to change. */
export async function setBoardRole(db: Db, boardId: string, personId: string, role: BoardRole): Promise<void> {
  const { error } = await db.rpc("set_board_role", { target_board: boardId, person: personId, new_role: role });
  if (error) throw error;
}

/** Takes `personId` off the board: the owner may take anyone else off, and anyone may leave. */
export async function removeFromBoard(db: Db, boardId: string, personId: string): Promise<void> {
  const { error } = await db.rpc("remove_from_board", { target_board: boardId, person: personId });
  if (error) throw error;
}

/** Hides, for the signed-in person, the note saying who added them to `boardId`. */
export async function dismissBoardWelcome(db: Db, boardId: string): Promise<void> {
  const { error } = await db.rpc("dismiss_board_welcome", { target_board: boardId });
  if (error) throw error;
}

/**
 * The people on `boardId` (owner first, then in the order they joined), or on every board the
 * signed-in person can open when it's omitted, with the signed-in person's own pending welcomes.
 */
export async function listBoardPeople(
  db: Db,
  boardId?: string,
): Promise<{ people: BoardPerson[]; welcomes: BoardWelcome[] }> {
  const { data, error } = await db.rpc("board_people", boardId ? { target_board: boardId } : {});
  if (error) throw error;
  const people: BoardPerson[] = [];
  const welcomes: BoardWelcome[] = [];
  for (const row of data) {
    people.push({
      boardId: row.board_id,
      id: row.person_id,
      name: row.name,
      email: row.email,
      role: row.role as BoardPerson["role"],
      joinedAt: row.joined_at,
      isMe: row.is_me,
    });
    if (row.welcome_pending && row.added_by_name) welcomes.push({ boardId: row.board_id, addedBy: row.added_by_name });
  }
  return { people, welcomes };
}

/** The invites to `boardId` nobody has used yet, oldest first. */
export async function listBoardInvites(db: Db, boardId: string): Promise<BoardInvite[]> {
  const { data, error } = await db
    .from("board_invites")
    .select("email, role, created_at")
    .eq("board_id", boardId)
    .order("created_at")
    .order("email");
  if (error) throw error;
  return data.map((row) => ({ email: row.email, role: row.role, invitedAt: row.created_at }));
}

/** What a person is called on a shared board: their name, or their email until they give one. */
export function personLabel(person: { name: string | null; email: string }): string {
  return person.name ?? person.email;
}
