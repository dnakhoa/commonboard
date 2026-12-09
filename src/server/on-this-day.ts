// On this day: the cards a person finished on this date a year ago, for Home's postcard. A finish
// is their own move into a done column in card history; row-level security keeps it to boards
// they can open. Archived cards are left out.

import { addDays } from "@/lib/calendar/calendar";
import type { Db } from "@/lib/supabase/db";

export type OnThisDayCard = {
  id: string;
  title: string;
  boardName: string;
  /** The day it was finished where the workspace is ("2025-12-09"). */
  finishedOn: string;
};

/**
 * The cards in the workspace the signed-in person moved into a done column on one of `days`, in
 * `timeZone`, each once and the latest finish first, with how many there are. Archived cards are
 * left out. `days` comes from `yearAgoDays`.
 */
export async function listOnThisDay(
  db: Db,
  workspaceId: string,
  days: string[],
  timeZone: string,
): Promise<{ cards: OnThisDayCard[]; total: number }> {
  const doneColumns = await db
    .from("board_columns")
    .select("id, boards!inner(name, workspace_id)")
    .eq("type", "done")
    .eq("boards.workspace_id", workspaceId);
  if (doneColumns.error) throw doneColumns.error;
  const { data: signedIn, error: claimsError } = await db.auth.getClaims();
  if (claimsError) throw claimsError;
  const me = signedIn?.claims.sub;
  if (!me || days.length === 0 || doneColumns.data.length === 0) return { cards: [], total: 0 };
  const boardNames = new Map(doneColumns.data.map((column) => [column.id, column.boards.name]));

  // Every time zone is within a day of UTC, so this UTC window holds each of the local days.
  const sorted = days.toSorted();
  const { data, error } = await db
    .from("card_history")
    .select("card_id, to_column_id, happened_at, cards!inner(title)")
    .eq("actor_id", me)
    .is("cards.archived_at", null)
    .in("to_column_id", [...boardNames.keys()])
    .in("event", ["created", "moved"])
    .gte("happened_at", `${addDays(sorted[0], -1)}T00:00:00Z`)
    .lt("happened_at", `${addDays(sorted.at(-1)!, 2)}T00:00:00Z`)
    .order("happened_at", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw error;

  const localDay = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const cards = new Map<string, OnThisDayCard>();
  for (const row of data) {
    const finishedOn = localDay.format(new Date(row.happened_at));
    if (!days.includes(finishedOn) || cards.has(row.card_id)) continue;
    cards.set(row.card_id, {
      id: row.card_id,
      title: row.cards.title,
      boardName: boardNames.get(row.to_column_id!) ?? "",
      finishedOn,
    });
  }
  return { cards: [...cards.values()], total: cards.size };
}
