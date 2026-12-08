"use server";

// What the Edit board drawer changes. Each returns the database's refusal as words for the
// person, or null when it went through, and has the board read again.

import { refresh } from "next/cache";
import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import type { Db } from "@/lib/supabase/db";
import { createRequestDb } from "@/lib/supabase/server";
import { addColumn, moveColumn, removeColumn, updateBoard, updateColumn } from "@/server/boards";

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

function isRefusal(error: unknown): error is { message: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "22023" || error.code === "P0002" || error.code === "55000")
  );
}
