"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { boardPath } from "@/lib/boards/board-link";
import { COLUMN_TYPE_ORDER } from "@/lib/boards/column-types";
import { MAX_IMPORT_CARDS } from "@/lib/csv/board-csv";
import { isRefusal } from "@/lib/supabase/refusal";
import { createRequestDb } from "@/lib/supabase/server";
import { startBoard } from "@/server/start-board";
import { ensureMyWorkspace } from "@/server/workspaces";

const PLACE = z.int().min(0).max(19);

// The shape only: whether a name is too long or a day is a day is the database's to say.
const SHEET_BOARD = z
  .object({
    name: z.string(),
    icon: z.string().nullable(),
    columns: z.array(z.object({ name: z.string(), type: z.enum(COLUMN_TYPE_ORDER) })).min(1).max(20),
    fields: z
      .array(
        z.object({
          name: z.string(),
          type: z.enum(["text", "number", "date", "choice", "link", "checkbox"]),
          options: z.array(z.string()).max(50),
        }),
      )
      .max(20),
    cards: z
      .array(
        z.object({
          title: z.string(),
          notes: z.string().optional(),
          column: PLACE.optional(),
          startOn: z.string().optional(),
          dueOn: z.string().optional(),
          labels: z.array(z.string()).max(50).optional(),
          checklist: z.array(z.object({ text: z.string(), done: z.boolean() })).max(50).optional(),
          fields: z.record(z.string().regex(/^1?\d$/), z.union([z.string(), z.number(), z.literal(true)])).optional(),
        }),
      )
      .max(MAX_IMPORT_CARDS),
  })
  .refine(
    ({ columns, fields, cards }) =>
      cards.every(
        (card) =>
          (card.column ?? 0) < columns.length &&
          Object.entries(card.fields ?? {}).every(([place, value]) => {
            const field = fields[Number(place)];
            return field && (field.type !== "choice" || field.options.includes(String(value)));
          }),
      ),
    "A card names a column, field or option the board doesn't have.",
  );

export type SheetBoardInput = z.input<typeof SHEET_BOARD>;

export type MadeFromSheet = { board: { id: string; name: string; href: string } | null; reason: string | null };

/** Makes a board out of a spreadsheet that has been checked on the screen, all of it or none. */
export async function makeSheetBoardAction(input: SheetBoardInput): Promise<MadeFromSheet> {
  const read = SHEET_BOARD.safeParse(input);
  if (!read.success) {
    console.error("a spreadsheet's board came in an unexpected shape", z.prettifyError(read.error));
    return { board: null, reason: "Something in this file couldn't be read. Choose it again and try once more." };
  }
  try {
    const db = await createRequestDb();
    const workspace = await ensureMyWorkspace(db);
    const board = await startBoard(db, workspace.id, read.data);
    refresh(); // the sidebar lists the new board
    return { board: { id: board.id, name: board.name, href: boardPath(board) }, reason: null };
  } catch (error) {
    if (isRefusal(error)) return { board: null, reason: error.message };
    console.error("making a board from a spreadsheet failed", error);
    return { board: null, reason: "Couldn't make the board. Try again." };
  }
}
