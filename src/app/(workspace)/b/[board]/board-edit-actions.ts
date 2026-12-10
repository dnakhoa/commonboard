"use server";

// What the Edit board drawer changes, and the archived cards it lists. Each change returns the
// database's refusal as words for the person, or null when it went through, and has the board
// read again.

import { refresh } from "next/cache";
import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import type { Db } from "@/lib/supabase/db";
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
import { addLabel, removeLabel, updateLabel } from "@/server/labels";
import { isRefusal } from "@/lib/supabase/refusal";

export type EditResult = { reason: string | null };

async function run(what: string, change: (db: Db) => Promise<unknown>): Promise<EditResult> {
  try {
    await change(await createRequestDb());
    return { reason: null };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message };
    console.error(`${what} failed`, error);
    return { reason: `Couldn't ${what}. Try again.` };
  } finally {
    refresh();
  }
}

export async function updateBoardAction(boardId: string, name: string, icon: string | null, colour?: BoardColour) {
  return run("save the board", (db) => updateBoard(db, boardId, name, icon, colour));
}

export async function addColumnAction(
  boardId: string,
  name: string,
  type: ColumnType,
  beforeColumnId: string | null = null,
) {
  return run("add the column", (db) => addColumn(db, boardId, name, type, beforeColumnId ?? undefined));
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

export async function archiveBoardAction(boardId: string) {
  return run("archive the board", (db) => archiveBoard(db, boardId));
}

export async function restoreBoardAction(boardId: string) {
  return run("restore the board", (db) => restoreBoard(db, boardId));
}

/** The board's archived cards, for Edit board; empty when they can't be read. */
export async function archivedCardsAction(boardId: string): Promise<ArchivedCard[]> {
  try {
    return await listArchivedCards(await createRequestDb(), boardId);
  } catch (error) {
    console.error("reading archived cards failed", error);
    return [];
  }
}
