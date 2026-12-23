// Finding cards: across every board the signed-in person can open, narrowed by what the caller
// asks for. The database does the narrowing, so a small question reads few rows. Row-level
// security decides which boards come back.

import type { ColumnType } from "@/lib/boards/column-types";
import type { Db } from "@/lib/supabase/db";
import type { CardRepeat } from "./cards";

export type FoundCard = {
  id: string;
  /** The card's short number on its board: 1, 2, 3, ... */
  number: number;
  title: string;
  finishedAt: string | null;
  dueOn: string | null;
  startOn: string | null;
  /** Who is doing the card, or null when nobody is. */
  assigneeId: string | null;
  repeats: CardRepeat | null;
  repeatDays: number | null;
  checklist: { done: number; total: number } | null;
  /** The names of the labels the card wears, A to Z. */
  labels: string[];
  board: { id: string; code: string; name: string };
  column: { id: string; name: string; type: ColumnType };
};

export type CardSearch = {
  /** Words the card's title or notes hold, as one phrase. */
  text?: string;
  boardId?: string;
  /** Only cards in columns of these types. */
  columnTypes?: ColumnType[];
  /** Only cards wearing the label of this name, whatever its case. */
  label?: string;
  /** Only cards this person is doing. */
  assigneeId?: string;
  /** Only cards due on or after this day ("2026-12-10"). */
  dueFrom?: string;
  /** Only cards due on or before this day. */
  dueTo?: string;
  /** Only these cards. */
  ids?: string[];
  /** Soonest due first ("due", undated last), or as the boards lay them out ("board"). */
  order?: "due" | "board";
  /** How many to return; 50 unless said, 500 at most. */
  limit?: number;
};

const MOST = 500;

/**
 * The cards that match every part of `search`, archived cards and archived boards left out, and
 * whether there were more than the limit let through.
 */
export async function findCards(
  db: Db,
  { text, boardId, columnTypes, label, assigneeId, dueFrom, dueTo, ids, order = "due", limit = 50 }: CardSearch,
): Promise<{ cards: FoundCard[]; more: boolean }> {
  if (ids?.length === 0) return { cards: [], more: false };
  const most = Math.min(Math.max(1, Math.trunc(limit)), MOST);

  let query = db
    .from("cards")
    .select(
      "id, number, title, finished_at, due_on, start_on, assignee_id, repeats, repeat_days, position, card_checklist_items(done), card_labels(board_labels!card_labels_label_id_board_id_fkey(name)), board_columns!cards_column_id_board_id_fkey!inner(id, name, type, position), boards!inner(id, code, name, created_at)",
    )
    .is("archived_at", null)
    .is("boards.archived_at", null);

  if (boardId) query = query.eq("board_id", boardId);
  if (ids) query = query.in("id", ids);
  if (columnTypes) query = query.in("board_columns.type", columnTypes);
  if (assigneeId) query = query.eq("assignee_id", assigneeId);
  if (dueFrom) query = query.gte("due_on", dueFrom);
  if (dueTo) query = query.lte("due_on", dueTo);
  if (text?.trim()) {
    const phrase = containsPattern(text.trim());
    query = query.or(`title.ilike.${phrase},description.ilike.${phrase}`);
  }
  if (label?.trim()) {
    const wearing = await cardsWearing(db, label.trim(), boardId);
    if (wearing.length === 0) return { cards: [], more: false };
    query = query.in("id", wearing);
  }

  const { data, error } = await query
    .order("due_on", { nullsFirst: false })
    .order("created_at", { ascending: false })
    .order("id")
    .limit(most + 1);
  if (error) throw error;

  const rows = data.slice(0, most);
  if (order === "board") {
    rows.sort(
      (a, b) =>
        compare(a.boards.created_at, b.boards.created_at) ||
        compare(a.boards.id, b.boards.id) ||
        compare(a.board_columns.position, b.board_columns.position) ||
        compare(a.position, b.position) ||
        compare(a.id, b.id),
    );
  }

  return {
    more: data.length > most,
    cards: rows.map((row) => ({
      id: row.id,
      number: row.number,
      title: row.title,
      finishedAt: row.finished_at,
      dueOn: row.due_on,
      startOn: row.start_on,
      assigneeId: row.assignee_id,
      repeats: row.repeats,
      repeatDays: row.repeat_days,
      checklist:
        row.card_checklist_items.length === 0
          ? null
          : {
              done: row.card_checklist_items.filter((item) => item.done).length,
              total: row.card_checklist_items.length,
            },
      labels: row.card_labels.map((worn) => worn.board_labels.name).toSorted((a, b) => a.localeCompare(b)),
      board: { id: row.boards.id, code: row.boards.code, name: row.boards.name },
      column: { id: row.board_columns.id, name: row.board_columns.name, type: row.board_columns.type },
    })),
  };
}

/** The ids of the cards wearing a label called `name`, on one board or on every open one. */
async function cardsWearing(db: Db, name: string, boardId?: string): Promise<string[]> {
  let query = db
    .from("card_labels")
    .select("card_id, board_labels!card_labels_label_id_board_id_fkey!inner(name)")
    .ilike("board_labels.name", escapeLike(name))
    .limit(MOST);
  if (boardId) query = query.eq("board_id", boardId);
  const { data, error } = await query;
  if (error) throw error;
  return data.map((row) => row.card_id);
}

/** `text` with the characters a LIKE pattern reads as wildcards taken literally. */
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}

/** A quoted "contains `text`" pattern for a PostgREST `or` filter, where commas and quotes split. */
export function containsPattern(text: string): string {
  return `"%${escapeLike(text).replace(/[\\"]/g, "\\$&")}%"`;
}

/** Byte-wise, the order the database's order keys are written to sort in. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
