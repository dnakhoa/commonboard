// A board as a CSV file, and cards made from one. Reading and writing the file itself is in
// lib/csv, which the screen can use to show what a file holds before anything is saved.

import { todayIn } from "@/lib/calendar/calendar";
import { boardToCsv, type CsvBoard, type CsvCard, type ImportCard } from "@/lib/csv/board-csv";
import type { Db } from "@/lib/supabase/db";
import { CARD_FIELDS, toCard } from "./cards";
import { BOARD_FIELD_COLUMNS, toBoardFields } from "./fields";
import { listBoardPeople } from "./sharing";

/** What `readCardsCsv` and `boardToCsv` need of a board, or null when it is out of reach. */
export async function getCsvBoard(db: Db, boardId: string): Promise<(CsvBoard & { timeZone: string }) | null> {
  const { data, error } = await db
    .from("boards")
    .select(
      `id, workspaces(time_zone), board_columns(id, name), board_labels(id, name), board_fields(${BOARD_FIELD_COLUMNS})`,
    )
    .eq("id", boardId)
    .order("position", { referencedTable: "board_columns" })
    .order("id", { referencedTable: "board_columns" })
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (!data.workspaces) throw new Error(`The workspace of board ${data.id} could not be read.`);
  const { people } = await listBoardPeople(db, boardId);
  return {
    columns: data.board_columns,
    labels: data.board_labels,
    fields: toBoardFields(data.board_fields),
    people: people.map(({ id, name, email }) => ({ id, name, email })),
    timeZone: data.workspaces.time_zone,
  };
}

// The Data API gives at most this many rows at a time.
const PAGE = 1000;

/**
 * A board as a CSV file that spreadsheets open: every card that isn't archived, column by column and
 * top to bottom, with its custom fields. Cells that a spreadsheet would run as a formula are written
 * as text. Null when the board is out of reach; anyone who can open it can export it.
 */
export async function exportBoardCsv(db: Db, boardId: string): Promise<string | null> {
  const board = await getCsvBoard(db, boardId);
  if (!board) return null;

  const cards: CsvCard[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("cards")
      .select(`${CARD_FIELDS}, description, items:card_checklist_items(id, text, done, position)`)
      .eq("board_id", boardId)
      .is("archived_at", null)
      .order("column_id")
      .order("position")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const row of data) {
      const card = toCard(row);
      cards.push({
        number: card.number,
        title: card.title,
        columnId: card.columnId,
        notes: row.description,
        assigneeId: card.assigneeId,
        startOn: card.startOn,
        dueOn: card.dueOn,
        finishedOn: card.finishedAt && todayIn(new Date(card.finishedAt), board.timeZone),
        labelIds: card.labelIds,
        checklist: row.items
          .toSorted((a, b) => a.position - b.position || a.id.localeCompare(b.id))
          .map(({ text, done }) => ({ text, done })),
        fields: card.fields,
      });
    }
    if (data.length < PAGE) break;
  }
  return boardToCsv(
    board,
    board.columns.flatMap((column) => cards.filter((card) => card.columnId === column.id)),
  );
}

/**
 * Makes up to 500 cards on a board in one go, in order, each at the foot of its column, and returns
 * their ids: all of them or, when one is refused, none. The refusal says which ("Card 3: ..."). A
 * label the board doesn't have yet is made. Nobody is told about cards given to them this way. Owner
 * and editors.
 */
export async function importCards(db: Db, boardId: string, cards: readonly ImportCard[]): Promise<string[]> {
  const { data, error } = await db.rpc("import_cards", {
    target_board: boardId,
    new_cards: cards.map((card) => ({
      title: card.title,
      notes: card.notes,
      column_id: card.columnId,
      start_on: card.startOn,
      due_on: card.dueOn,
      assignee_id: card.assigneeId,
      labels: card.labels,
      checklist: card.checklist,
      fields: card.fields,
    })),
  });
  if (error) throw error;
  return data;
}
