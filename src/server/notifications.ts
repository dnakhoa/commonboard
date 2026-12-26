// Notification service: what the signed-in person would want to hear about. The database writes
// notifications as things happen and keeps each person's to themselves; this reads and settles them.

import type { BoardColour } from "@/lib/boards/colours";
import type { Database } from "@/lib/supabase/database.types";
import type { Db } from "@/lib/supabase/db";

/**
 * assigned: a card was given to them. mentioned: a comment mentions them. replied: someone replied
 * in a thread they started. commented: someone commented on a card that is theirs.
 */
export type NotificationKind = Database["public"]["Enums"]["notification_kind"];

export type Notification = {
  id: number;
  kind: NotificationKind;
  /** Who did it: their name, or their email until they give one. Null when their account is gone. */
  actorName: string | null;
  at: string;
  /** When the person read it, or null while it's unread. */
  readAt: string | null;
  card: {
    id: string;
    number: number;
    title: string;
    /** The card, or its whole board, has been archived since. */
    isArchived: boolean;
  };
  board: { id: string; code: string; name: string; icon: string | null; colour: BoardColour };
  /** The comment it's about, by its first 300 characters, or null for a card given to them. */
  comment: { id: string; body: string } | null;
};

/**
 * The person's notifications, newest first, `limit` at most (30 unless given, up to 100). `before`
 * is the id of the last one already shown, to read further back. Boards they have come off are
 * left out.
 */
export async function listNotifications(
  db: Db,
  { limit, before }: { limit?: number; before?: number } = {},
): Promise<Notification[]> {
  // App tokens stay read-only through the database gate. A person's own session may generate
  // reminders lazily; a reminder problem mustn't hide the notifications already there.
  const { data: claimsData } = await db.auth.getClaims();
  const claims = claimsData?.claims as Record<string, unknown> | undefined;
  const isApp = typeof claims?.client_id === "string" && claims.client_id.length > 0;
  const isSignedIn = typeof claims?.sub === "string" && claims.sub.length > 0;
  if (isSignedIn && !isApp) {
    const generated = await db.rpc("generate_reminders");
    if (generated.error) console.error("Couldn't generate reminders", generated.error);
  }
  const { data, error } = await db.rpc("my_notifications", { how_many: limit, before_id: before });
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    kind: row.kind,
    actorName: row.actor_name,
    at: row.created_at,
    readAt: row.read_at,
    card: { id: row.card_id, number: row.card_number, title: row.card_title, isArchived: row.card_archived },
    board: {
      id: row.board_id,
      code: row.board_code,
      name: row.board_name,
      icon: row.board_icon,
      colour: row.board_colour,
    },
    comment: row.comment_id ? { id: row.comment_id, body: row.comment_body } : null,
  }));
}

/** How many of the person's notifications are unread. */
export async function countUnreadNotifications(db: Db): Promise<number> {
  const { count, error } = await db
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  if (error) throw error;
  return count ?? 0;
}

/** Marks one of the person's notifications read. Throws one that isn't theirs (P0002). */
export async function markNotificationRead(db: Db, notificationId: number): Promise<void> {
  const { error } = await db.rpc("mark_notification_read", { target_notification: notificationId });
  if (error) throw error;
}

/** Marks several read, `ids` as they were shown: 100 at most, as many as are ever listed at once. */
export async function markNotificationsRead(db: Db, ids: number[]): Promise<void> {
  await Promise.all(ids.slice(0, 100).map((id) => markNotificationRead(db, id)));
}

/**
 * Marks all the person's notifications read. Given `upTo`, the id of the newest one they were shown,
 * one that arrived since stays unread.
 */
export async function markAllNotificationsRead(db: Db, upTo?: number): Promise<void> {
  const { error } = await db.rpc("mark_all_notifications_read", { up_to: upTo });
  if (error) throw error;
}

/** The cards on a board with a letter waiting for the person: something about them, still unread. */
export async function listCardsWithLetters(db: Db, boardId: string): Promise<string[]> {
  const { data, error } = await db
    .from("notifications")
    .select("card_id")
    .eq("board_id", boardId)
    .is("read_at", null);
  if (error) throw error;
  return [...new Set(data.map((row) => row.card_id))];
}

/** Marks what's unread about a card read, and returns the comments it was about. */
export async function readLettersAbout(db: Db, cardId: string): Promise<{ commentIds: string[] }> {
  const { data, error } = await db
    .from("notifications")
    .select("id, comment_id")
    .eq("card_id", cardId)
    .is("read_at", null);
  if (error) throw error;
  await Promise.all(data.map((row) => markNotificationRead(db, row.id)));
  return { commentIds: data.flatMap((row) => row.comment_id ?? []) };
}
