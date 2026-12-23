// Comment service: the comments on a card, in threads one level deep, and the people they mention.
// A thin layer over the database, which decides who may write, delete and resolve.
//
// Everyone who can open a board may comment, viewers included. A comment is plain text; the people
// it mentions are sent beside it, by id, and come back with their names.

import type { Db } from "@/lib/supabase/db";

/** The longest a comment can be, in characters. */
export const MAX_COMMENT_LENGTH = 5000;

export type CommentPerson = {
  id: string;
  /** The name they gave, or their email until they give one. */
  name: string;
};

export type Comment = {
  id: string;
  /** Who wrote it. Null when the comment is deleted or their account is gone. */
  author: CommentPerson | null;
  isMine: boolean;
  /** Plain text. Empty when the comment is deleted. */
  body: string;
  /** The people it mentions, by name. */
  mentions: CommentPerson[];
  createdAt: string;
  /** When its text last changed, or null while it reads as first written. */
  editedAt: string | null;
};

export type CommentThread = Comment & {
  /** A deleted comment that keeps its place because it has replies. */
  isDeleted: boolean;
  /** When the thread was resolved, and by whom (null once their account is gone); null while open. */
  resolved: { at: string; by: string | null } | null;
  /** Oldest first. */
  replies: Comment[];
};

/** A card's comments by thread, oldest first. Empty when the person can't open the card's board. */
export async function listCardComments(db: Db, cardId: string): Promise<CommentThread[]> {
  const { data, error } = await db.rpc("comments_on_card", { target_card: cardId });
  if (error) throw error;

  const threads = new Map<string, CommentThread>();
  for (const row of data) {
    if (row.parent_id) continue;
    threads.set(row.id, {
      ...toComment(row),
      isDeleted: row.is_deleted,
      resolved: row.resolved_at ? { at: row.resolved_at, by: row.resolved_by_name } : null,
      replies: [],
    });
  }
  for (const row of data) {
    if (row.parent_id) threads.get(row.parent_id)?.replies.push(toComment(row));
  }
  return [...threads.values()];
}

type CommentRow = {
  id: string;
  author_id: string | null;
  author_name: string | null;
  is_mine: boolean;
  body: string;
  mentions: unknown;
  created_at: string;
  edited_at: string | null;
};

function toComment(row: CommentRow): Comment {
  return {
    id: row.id,
    author: row.author_id && row.author_name ? { id: row.author_id, name: row.author_name } : null,
    isMine: row.is_mine,
    body: row.body,
    mentions: row.mentions as CommentPerson[],
    createdAt: row.created_at,
    editedAt: row.edited_at,
  };
}

/**
 * Adds a comment to a card, mentioning the people in `mentions` (ids of people on the board).
 * `replyTo` puts it in that comment's thread; a reply to a reply joins the same thread. Returns its
 * id. Throws blank or overlong text (22023), someone who isn't on the board, or a card out of reach
 * or archived (P0002), all written for people.
 */
export async function addComment(
  db: Db,
  cardId: string,
  body: string,
  { replyTo, mentions }: { replyTo?: string; mentions?: string[] } = {},
): Promise<string> {
  const { data, error } = await db.rpc("add_comment", {
    target_card: cardId,
    comment_text: body,
    reply_to: replyTo,
    mentioned: mentions,
  });
  if (error) throw error;
  return data;
}

/**
 * Rewrites the person's own comment. `mentions` replaces the people it mentions; left out, they stay.
 * Only people it newly mentions are told. Throws someone else's comment (55000).
 */
export async function editComment(db: Db, commentId: string, body: string, mentions?: string[]): Promise<void> {
  const { error } = await db.rpc("edit_comment", {
    target_comment: commentId,
    comment_text: body,
    mentioned: mentions,
  });
  if (error) throw error;
}

/**
 * Deletes the person's own comment, or any on a board they own. The first comment of a thread with
 * replies leaves an empty place, so the replies stay. Throws someone else's comment (55000).
 */
export async function deleteComment(db: Db, commentId: string): Promise<void> {
  const { error } = await db.rpc("delete_comment", { target_comment: commentId });
  if (error) throw error;
}

/**
 * Resolves the thread a comment is in, or reopens it when `resolved` is false. The board's owner, an
 * editor or whoever started the thread may; anyone else is refused (55000).
 */
export async function setThreadResolved(db: Db, commentId: string, resolved: boolean): Promise<void> {
  const { error } = await db.rpc("set_thread_resolved", { target_comment: commentId, is_resolved: resolved });
  if (error) throw error;
}
