// The tools that shape boards. Kept short on purpose: an agent can make a board, add and rename
// columns and set a card limit. Sharing a board, changing who is on it, archiving a board and
// removing a column stay with the person, in the app.

import { z } from "zod";
import { BOARD_TEMPLATES } from "@/lib/boards/templates";
import { addColumn, setColumnLimit, updateBoard, updateColumn } from "@/server/boards";
import { startBoard } from "@/server/start-board";
import { matchColumn, refuse } from "./context";
import { BOARD, COLUMN_TYPE } from "./read-tools";
import { tool } from "./tool";

const COLUMN_NAME = z.string().min(1).max(40);

export const createBoardTool = tool({
  name: "create_board",
  title: "Make a board",
  description: `Makes a board with the columns given, left to right, or from a starting point: ${BOARD_TEMPLATES.map((template) => template.id).join(", ")}. A starting point can bring fields and first cards too; give your own columns and it brings neither. With neither, it starts with To do, Doing, Waiting, Done and Not doing.`,
  input: z.object({
    name: z.string().min(1).max(80),
    icon: z.string().max(16).optional().describe("One emoji."),
    columns: z.array(z.object({ name: COLUMN_NAME, type: COLUMN_TYPE })).min(1).max(20).optional(),
    start_from: z.string().max(40).optional().describe("The id of a starting point."),
  }),
  async run(context, { name, icon, columns, start_from }) {
    const template = start_from ? BOARD_TEMPLATES.find((each) => each.id === start_from) : undefined;
    if (start_from && !template) {
      throw refuse(`There's no starting point "${start_from}". They are: ${BOARD_TEMPLATES.map((each) => each.id).join(", ")}.`);
    }
    const workspace = await context.workspace();
    const board = await startBoard(context.db, workspace.id, {
      ...(columns ? { columns } : template),
      name,
      icon: icon ?? template?.icon,
    });
    const made = await context.openBoard(board.code);
    return {
      made: made.name,
      code: made.code,
      link: context.boardUrl(made),
      columns: made.columns.map((column) => ({ column: column.name, type: column.type })),
    };
  },
});

export const renameBoard = tool({
  name: "rename_board",
  title: "Rename a board",
  description: "Renames a board, or changes its icon. Its link keeps working.",
  input: z.object({
    board: BOARD,
    name: z.string().min(1).max(80).optional(),
    icon: z.string().max(16).nullable().optional().describe("One emoji, or null for none."),
  }),
  repeatable: true,
  async run(context, { board: ref, name, icon }) {
    const board = await context.findBoard(ref);
    await updateBoard(context.db, board.id, name ?? board.name, icon === undefined ? board.icon : icon);
    const now = await context.findBoard(board.code);
    return { board: now.name, code: now.code, icon: now.icon, link: context.boardUrl(now) };
  },
});

export const addColumnTool = tool({
  name: "add_column",
  title: "Add a column",
  description: "Adds a column to a board, before another column or at the right end.",
  input: z.object({
    board: BOARD,
    name: COLUMN_NAME,
    type: COLUMN_TYPE,
    before: z.string().max(80).optional().describe("The name of the column it goes to the left of."),
  }),
  async run(context, { board: ref, name, type, before }) {
    const board = await context.openBoard(ref);
    await addColumn(context.db, board.id, name, type, before ? matchColumn(board.columns, before).id : undefined);
    return columnsOf(await context.openBoard(board.code));
  },
});

export const changeColumn = tool({
  name: "change_column",
  title: "Change a column",
  description:
    "Renames a column, changes what it means, or sets how many cards it should hold. The limit is a warning and never stops a card. Changing a column to or from done finishes or reopens every card in it, so say so to the person first.",
  input: z.object({
    board: BOARD,
    column: z.string().min(1).max(80).describe("The column's name now."),
    name: COLUMN_NAME.optional(),
    type: COLUMN_TYPE.optional(),
    card_limit: z.number().int().min(1).max(999).nullable().optional().describe("Null takes the limit off."),
  }),
  repeatable: true,
  async run(context, { board: ref, column: columnRef, name, type, card_limit }) {
    const board = await context.openBoard(ref);
    const column = matchColumn(board.columns, columnRef);
    if (name !== undefined || type !== undefined) {
      await updateColumn(context.db, column.id, name ?? column.name, type ?? column.type);
    }
    if (card_limit !== undefined) await setColumnLimit(context.db, column.id, card_limit);
    return columnsOf(await context.openBoard(board.code));
  },
});

function columnsOf(board: { name: string; columns: { name: string; type: string; limit: number | null }[] }) {
  return {
    board: board.name,
    columns: board.columns.map((column) => ({ column: column.name, type: column.type, card_limit: column.limit })),
  };
}

export const BOARD_TOOLS = [createBoardTool, renameBoard, addColumnTool, changeColumn];
