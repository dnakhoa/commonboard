// A board as a CSV file, and cards made from one. Reading and writing the file itself is in
// lib/csv, which the screen can use to show what a file holds before anything is saved.

import { todayIn } from "@/lib/calendar/calendar";
import { boardToCsv, type CsvBoard, type CsvCard, type ImportCard } from "@/lib/csv/board-csv";
import type { Db } from "@/lib/supabase/db";
import { CARD_FIELDS, toCard } from "./cards";
import { everyRow } from "./every-row";
import { BOARD_FIELD_COLUMNS, toBoardFields } from "./fields";
import { listBoardPeople } from "./sharing";

/** What a board gives a spreadsheet its meaning by, or null when it is out of reach. */
export async function getCsvBoard(
  db: Db,
  boardId: string,
): Promise<(CsvBoard & { timeZone: string; canEdit: boolean }) | null> {
  const { data, error } = await db
    .from("boards")
    .select(
      `id, workspaces(time_zone), board_columns(id, name, type), board_labels(id, name, colour), board_fields(${BOARD_FIELD_COLUMNS})`,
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
    // A workspace admin who isn't on the board's list owns it all the same.
    canEdit: people.find((person) => person.isMe)?.role !== "viewer",
  };
}

/** A board for a spreadsheet's cards to go on, by the code in its link, or null when it is out of reach. */
export async function getSheetTarget(db: Db, code: string) {
  const { data: board, error } = await db
    .from("boards")
    .select("id, code, name, icon, archived_at")
    .eq("code", code)
    .maybeSingle();
  if (error) throw error;
  if (!board) return null;
  const [target, cards] = await Promise.all([
    getCsvBoard(db, board.id),
    everyRow((from, to) =>
      db.from("cards").select("title").eq("board_id", board.id).is("archived_at", null).order("id").range(from, to),
    ),
  ]);
  if (!target) return null;
  const { id, name, icon, archived_at } = board;
  return { ...target, id, code: board.code, name, icon, isArchived: archived_at !== null, titles: cards.map((card) => card.title) };
}

/**
 * A board as a CSV file that spreadsheets open: every card that isn't archived, column by column and
 * top to bottom, with its custom fields. Cells that a spreadsheet would run as a formula are written
 * as text. Null when the board is out of reach; anyone who can open it can export it.
 */
export async function exportBoardCsv(db: Db, boardId: string): Promise<string | null> {
  const board = await getCsvBoard(db, boardId);
  if (!board) return null;

  const rows = await everyRow((from, to) =>
    db
      .from("cards")
      .select(`${CARD_FIELDS}, description, items:card_checklist_items(id, text, done, position)`)
      .eq("board_id", boardId)
      .is("archived_at", null)
      .order("column_id")
      .order("position")
      .order("id")
      .range(from, to),
  );
  const cards = rows.map((row): CsvCard => {
    const card = toCard(row);
    return {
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
    };
  });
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
