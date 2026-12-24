// What others did on a board while someone wasn't looking, from the cards' history and comments.
// The database shows each only to people who can open the board.

import { isNobodysDoing } from "@/lib/cards/history-text";
import { type AwayCard, netChanges } from "@/lib/cards/while-away";
import type { Db } from "@/lib/supabase/db";

/** How far back it looks: what is older than this is no longer news. */
const NEWS_DAYS = 14;
/** The most history lines and comments it reads, newest first. */
const NEWS_ROWS = 400;

/**
 * The cards on `boardId` that anyone but `me` changed or commented on since `since`, the latest
 * first; one changed and put back again is left out. An app working for `me` counts as someone else.
 * Time spent on a card is nobody's news, and neither is a repeating card back from a done column:
 * it comes back by itself, and history written as a move names whoever opened the board first that
 * day.
 */
export async function listWhileAway(db: Db, boardId: string, since: Date, me: string): Promise<AwayCard[]> {
  const from = new Date(Math.max(since.getTime(), Date.now() - NEWS_DAYS * 86_400_000)).toISOString();
  const [history, comments] = await Promise.all([
    db
      .from("card_history")
      .select(
        "card_id, event, from_column_name, to_column_name, field, field_name, old_value, new_value, actor_id, app_name, happened_at, cards(title, archived_at, repeats), from:board_columns!card_history_from_column_id_fkey(type), to:board_columns!card_history_to_column_id_fkey(type)",
      )
      .eq("board_id", boardId)
      .neq("event", "focused")
      .gt("happened_at", from)
      .or(`actor_id.is.null,actor_id.neq.${me},app_name.not.is.null`)
      .order("id", { ascending: false })
      .limit(NEWS_ROWS),
    db
      .from("card_comments")
      .select("card_id, author_id, created_at, cards(title, archived_at)")
      .eq("board_id", boardId)
      .is("deleted_at", null)
      .gt("created_at", from)
      .or(`author_id.is.null,author_id.neq.${me}`)
      .order("created_at", { ascending: false })
      .limit(NEWS_ROWS),
  ]);
  if (history.error) throw history.error;
  if (comments.error) throw comments.error;

  const cards = new Map<string, AwayCard & { latest: string }>();
  const cardOf = (row: { card_id: string; cards: { title: string; archived_at: string | null } }, at: string) => {
    let card = cards.get(row.card_id);
    if (!card) {
      const { title, archived_at } = row.cards;
      card = { id: row.card_id, title, isArchived: archived_at !== null, entries: [], commenters: [], latest: at };
      cards.set(row.card_id, card);
    }
    if (at > card.latest) card.latest = at;
    return card;
  };
  for (const row of history.data.toReversed()) {
    const cameBack = row.event === "moved" && !row.app_name && row.cards.repeats && row.from?.type === "done" && row.to?.type !== "done";
    if (cameBack || isNobodysDoing(row.event)) continue;
    cardOf(row, row.happened_at).entries.push({
      event: row.event,
      fromColumn: row.from_column_name,
      toColumn: row.to_column_name,
      field: row.field,
      fieldName: row.field_name,
      oldValue: row.old_value,
      newValue: row.new_value,
      actorId: row.actor_id,
      appName: row.app_name,
      at: row.happened_at,
    });
  }
  for (const row of comments.data.toReversed()) cardOf(row, row.created_at).commenters.push(row.author_id);
  return [...cards.values()]
    .sort((a, b) => b.latest.localeCompare(a.latest))
    .map(({ id, title, isArchived, entries, commenters }) => ({ id, title, isArchived, entries: netChanges(entries), commenters }))
    .filter((card) => card.entries.length > 0 || card.commenters.length > 0);
}
