// Work across boards: every card on the boards the signed-in person can
// open, each with its board and column. Home reads it to say what the person is doing, and
// search reads it to find a card. Row-level security decides which boards come back.

import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import type { Db } from "@/lib/supabase/db";
import { bringBackRepeatingCards, type CardRepeat } from "./cards";
import { everyRow } from "./every-row";
import { listBoardPeople } from "./sharing";

export type WorkCard = {
  id: string;
  title: string;
  /** When the card entered a done column; null while it isn't in one. */
  finishedAt: string | null;
  /** The day the card is due ("2026-12-10"), or null when it has no due date. */
  dueOn: string | null;
  /** Optional planning estimate in minutes. */
  estimateMinutes: number | null;
  /** The day work on the card starts, or null. */
  startOn: string | null;
  /** Who is doing the card, or null when nobody is. */
  assigneeId: string | null;
  repeats: CardRepeat | null;
  /** For a card that repeats "after" it's done: how many days after. */
  repeatDays: number | null;
  /** The day a done repeating card comes back, or null. */
  comesBackOn: string | null;
  /** The card's checklist, counted; null when it has none. */
  checklist: { done: number; total: number } | null;
  board: { id: string; code: string; name: string; icon: string | null; colour: BoardColour };
  column: { id: string; name: string; type: ColumnType };
};

/**
 * The cards that aren't archived on the boards the signed-in person can open (their own and the
 * ones shared with them), archived boards left out: boards oldest first, then each board's columns
 * left to right, then each column's cards top to bottom. Repeating cards on `workspaceId`'s boards
 * come back first.
 */
export async function listMyWork(db: Db, workspaceId: string): Promise<WorkCard[]> {
  // Repeating cards whose day has come go back before the work is read.
  await bringBackRepeatingCards(db, workspaceId);
  const rows = await everyRow((from, to) =>
    db
      .from("cards")
      .select(
        "id, title, finished_at, due_on, estimate_minutes, start_on, assignee_id, repeats, repeat_days, comes_back_on, position, card_checklist_items(done), board_columns!cards_column_id_board_id_fkey!inner(id, name, type, position), boards!inner(id, code, name, icon, colour, created_at)",
      )
      .is("boards.archived_at", null)
      .is("archived_at", null)
      .order("id")
      .range(from, to),
  );

  return rows
    .toSorted(
      (a, b) =>
        compare(a.boards.created_at, b.boards.created_at) ||
        compare(a.boards.id, b.boards.id) ||
        compare(a.board_columns.position, b.board_columns.position) ||
        compare(a.position, b.position) ||
        compare(a.id, b.id),
    )
    .map((row) => ({
      id: row.id,
      title: row.title,
      finishedAt: row.finished_at,
      dueOn: row.due_on,
      estimateMinutes: row.estimate_minutes,
      startOn: row.start_on,
      assigneeId: row.assignee_id,
      repeats: row.repeats,
      repeatDays: row.repeat_days,
      comesBackOn: row.comes_back_on,
      checklist:
        row.card_checklist_items.length === 0
          ? null
          : {
              done: row.card_checklist_items.filter((item) => item.done).length,
              total: row.card_checklist_items.length,
            },
      board: {
        id: row.boards.id,
        code: row.boards.code,
        name: row.boards.name,
        icon: row.boards.icon,
        colour: row.boards.colour,
      },
      column: { id: row.board_columns.id, name: row.board_columns.name, type: row.board_columns.type },
    }));
}

/** Byte-wise, the order the database's order keys are written to sort in. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export type AddTarget = {
  columnId: string;
  columnName: string;
  board: { id: string; code: string; name: string; icon: string | null; colour: BoardColour };
};

/**
 * Where a card added from Home can go: for each board the person can open, oldest first, its
 * leftmost to-do column, or its leftmost column when it has no to-do column. Archived boards and
 * boards the person only reads take no cards, so they are left out.
 */
export async function listAddTargets(db: Db): Promise<AddTarget[]> {
  const [{ data, error }, { people }] = await Promise.all([
    db
      .from("board_columns")
      .select("id, name, type, position, boards!inner(id, code, name, icon, colour, created_at, archived_at)")
      .is("boards.archived_at", null),
    listBoardPeople(db),
  ]);
  if (error) throw error;

  const onlyRead = new Set(people.filter((one) => one.isMe && one.role === "viewer").map((one) => one.boardId));
  const ordered = data.filter((column) => !onlyRead.has(column.boards.id)).toSorted(
    (a, b) =>
      compare(a.boards.created_at, b.boards.created_at) ||
      compare(a.boards.id, b.boards.id) ||
      compare(a.position, b.position),
  );
  const byBoard = Map.groupBy(ordered, (column) => column.boards.id);
  return [...byBoard.values()].map((columns) => {
    const column = columns.find((each) => each.type === "todo") ?? columns[0];
    const { id, code, name, icon, colour } = column.boards;
    return { columnId: column.id, columnName: column.name, board: { id, code, name, icon, colour } };
  });
}
