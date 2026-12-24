// A new board with things already on it: from a starting point, or from somebody's spreadsheet.

import type { ColumnType } from "@/lib/boards/column-types";
import type { FieldType, FieldValue } from "@/lib/boards/fields";
import type { ImportCard } from "@/lib/csv/board-csv";
import type { Db } from "@/lib/supabase/db";
import { addColumn, archiveBoard, type BoardSummary, createBoard } from "./boards";
import { getCsvBoard, importCards } from "./csv";
import { addField } from "./fields";

export type StartingField = { name: string; type: FieldType; options?: string[] };

/** The most columns the database makes with a board. The rest, up to 20, are added after. */
const COLUMNS_AT_ONCE = 12;

/** A card to start with. It names its column and fields by their place on the board, counting from 0. */
export type StartingCard = Omit<ImportCard, "columnId" | "fields"> & {
  /** Left out for the board's first to-do column. */
  column?: number;
  /** A choice field's value is its option's name. */
  fields?: Record<string, FieldValue>;
};

export type NewBoard = {
  name: string;
  icon?: string | null;
  /** Left to right; left out for the usual five. */
  columns?: { name: string; type: ColumnType }[];
  fields?: StartingField[];
  /** Up to 500. */
  cards?: StartingCard[];
};

/**
 * Makes a board with its columns, fields and cards. When the database refuses any of it, what was
 * made so far goes to the archived boards, so nobody finds half a board among their own, and the
 * refusal is thrown (22023, written for people).
 */
export async function startBoard(db: Db, workspaceId: string, start: NewBoard): Promise<BoardSummary> {
  const { name, icon, columns, fields = [], cards = [] } = start;
  const board = await createBoard(db, workspaceId, name, { icon, columns: columns?.slice(0, COLUMNS_AT_ONCE) });
  const moreColumns = columns?.slice(COLUMNS_AT_ONCE) ?? [];
  if (moreColumns.length === 0 && fields.length === 0 && cards.length === 0) return board;
  try {
    // One after the other: a column or field goes to the end of the ones before it.
    for (const column of moreColumns) await addColumn(db, board.id, column.name, column.type);
    for (const { options = [], ...field } of fields) {
      await addField(db, board.id, { ...field, options: options.map((option) => ({ name: option })) });
    }
    if (cards.length > 0) await addCards(db, board.id, cards);
    return board;
  } catch (error) {
    await archiveBoard(db, board.id).catch((also) => console.error("putting half a board away failed", also));
    throw error;
  }
}

async function addCards(db: Db, boardId: string, cards: StartingCard[]): Promise<void> {
  const made = await getCsvBoard(db, boardId);
  if (!made) throw new Error(`The new board ${boardId} could not be read.`);
  const valueOf = (place: string, value: FieldValue) => {
    const { type, options } = made.fields[Number(place)];
    return type === "choice" ? options.find((option) => option.name === value)!.id : value;
  };
  await importCards(
    db,
    boardId,
    cards.map(({ column, fields, ...card }) => ({
      ...card,
      ...(column !== undefined && { columnId: made.columns[column].id }),
      ...(fields && {
        fields: Object.fromEntries(
          Object.entries(fields).map(([place, value]) => [made.fields[Number(place)].id, valueOf(place, value)]),
        ),
      }),
    })),
  );
}
