import type { Capture } from "@/lib/home/capture";
import type { Db } from "@/lib/supabase/db";
import type { Database } from "@/lib/supabase/database.types";

export type InboxCard = {
  id: string;
  title: string;
  note: string;
  link: string | null;
  linkTitle: string;
  dueOn: string | null;
  repeats: Database["public"]["Enums"]["card_repeat"] | null;
  pickFor: Database["public"]["Enums"]["my_day_part"] | null;
  someday: boolean;
  createdAt: string;
};

/** The signed-in person's workspace inbox, oldest first. RLS limits it to their workspaces. */
export async function listInboxCards(db: Db): Promise<InboxCard[]> {
  const { data, error } = await db.from("inbox_cards").select("*").order("created_at").order("id");
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    note: row.note,
    link: row.link,
    linkTitle: row.link_title,
    dueOn: row.due_on,
    repeats: row.repeats,
    pickFor: row.pick_for,
    someday: row.someday,
    createdAt: row.created_at,
  }));
}

export async function countInboxCards(db: Db): Promise<number> {
  const { count, error } = await db.from("inbox_cards").select("id", { count: "exact", head: true });
  if (error) throw error;
  return count ?? 0;
}

/** Captures a card without putting it on a board yet. */
export async function captureInboxCard(
  db: Db,
  capture: Capture,
  details: { note?: string; link?: string; linkTitle?: string } = {},
): Promise<string> {
  const { data, error } = await db.rpc("capture_inbox_card", {
    card_title: capture.title,
    card_note: details.note,
    card_link: details.link,
    card_link_title: details.linkTitle,
    due: capture.due as string,
    rule: capture.repeats ?? undefined,
    pick: capture.pickFor ?? undefined,
    park: capture.someday,
  });
  if (error) throw error;
  return data;
}

/** Triages an inbox row into a normal card on `columnId`. */
export async function triageInboxCard(db: Db, inboxId: string, columnId: string): Promise<string> {
  const { data, error } = await db.rpc("triage_inbox_card", {
    target_inbox: inboxId,
    target_column: columnId,
  });
  if (error) throw error;
  return data;
}

/** Deletes an inbox row, used by Undo after capture. */
export async function deleteInboxCard(db: Db, inboxId: string): Promise<void> {
  const { error } = await db.rpc("delete_inbox_card", { target_inbox: inboxId });
  if (error) throw error;
}
