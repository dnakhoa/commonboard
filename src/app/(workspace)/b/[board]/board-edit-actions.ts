"use server";

// What the Edit board drawer changes, and the archived cards it lists. Each change returns the
// database's refusal as words for the person, or null when it went through, and has the board
// read again.

import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import type { FieldType } from "@/lib/boards/fields";
import { createRequestDb } from "@/lib/supabase/server";
import {
  addColumn,
  archiveBoard,
  moveColumn,
  removeColumn,
  restoreBoard,
  setColumnLimit,
  updateBoard,
  updateColumn,
} from "@/server/boards";
import { type ArchivedCard, listArchivedCards } from "@/server/cards";
import {
  addField,
  addFieldOption,
  moveField,
  moveFieldOption,
  removeField,
  removeFieldOption,
  renameField,
  updateFieldOption,
} from "@/server/fields";
import { addLabel, removeLabel, updateLabel } from "@/server/labels";
import { type ChangeResult, runChange as run } from "../../run-change";

export type EditResult = ChangeResult;

export async function updateBoardAction(boardId: string, name: string, icon: string | null, colour?: BoardColour) {
  return run("save the board", (db) => updateBoard(db, boardId, name, icon, colour));
}

export async function addColumnAction(
  boardId: string,
  name: string,
  type: ColumnType,
  beforeColumnId: string | null = null,
  limit: number | null = null,
) {
  return run("add the column", async (db) => {
    const id = await addColumn(db, boardId, name, type, beforeColumnId ?? undefined);
    if (limit !== null) await setColumnLimit(db, id, limit);
  });
}

export async function updateColumnAction(columnId: string, name: string, type: ColumnType) {
  return run("save the column", (db) => updateColumn(db, columnId, name, type));
}

export async function moveColumnAction(columnId: string, beforeColumnId: string | null) {
  return run("move the column", (db) => moveColumn(db, columnId, beforeColumnId ?? undefined));
}

export async function removeColumnAction(columnId: string, moveCardsTo: string | null) {
  return run("remove the column", (db) => removeColumn(db, columnId, moveCardsTo ?? undefined));
}

export async function setColumnLimitAction(columnId: string, limit: number | null) {
  return run("save the limit", (db) => setColumnLimit(db, columnId, limit));
}

export async function addLabelAction(boardId: string, name: string) {
  return run("add the label", (db) => addLabel(db, boardId, name));
}

export async function updateLabelAction(labelId: string, name: string, colour: BoardColour) {
  return run("save the label", (db) => updateLabel(db, labelId, name, colour));
}

export async function removeLabelAction(labelId: string) {
  return run("remove the label", (db) => removeLabel(db, labelId));
}

export async function addFieldAction(
  boardId: string,
  field: { name: string; type: FieldType; options?: { name: string; colour?: BoardColour }[] },
) {
  return run("add the field", (db) => addField(db, boardId, field));
}

export async function renameFieldAction(fieldId: string, name: string) {
  return run("save the field", (db) => renameField(db, fieldId, name));
}

export async function moveFieldAction(fieldId: string, beforeFieldId: string | null) {
  return run("move the field", (db) => moveField(db, fieldId, beforeFieldId));
}

export async function removeFieldAction(fieldId: string) {
  return run("remove the field", (db) => removeField(db, fieldId));
}

export async function addFieldOptionAction(fieldId: string, name: string) {
  return run("add the choice", (db) => addFieldOption(db, fieldId, { name }));
}

export async function updateFieldOptionAction(optionId: string, name: string, colour: BoardColour) {
  return run("save the choice", (db) => updateFieldOption(db, optionId, { name, colour }));
}

export async function moveFieldOptionAction(optionId: string, beforeOptionId: string | null) {
  return run("move the choice", (db) => moveFieldOption(db, optionId, beforeOptionId));
}

export async function removeFieldOptionAction(optionId: string) {
  return run("remove the choice", (db) => removeFieldOption(db, optionId));
}

export async function archiveBoardAction(boardId: string) {
  return run("archive the board", (db) => archiveBoard(db, boardId));
}

export async function restoreBoardAction(boardId: string) {
  return run("restore the board", (db) => restoreBoard(db, boardId));
}

/** The board's archived cards, for Edit board. */
export async function archivedCardsAction(boardId: string): Promise<ArchivedCard[]> {
  return listArchivedCards(await createRequestDb(), boardId);
}
