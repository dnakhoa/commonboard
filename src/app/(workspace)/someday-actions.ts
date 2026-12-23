"use server";

// What the Someday shelf and the Someday question change. Each returns the database's refusal as
// words for the person (null when it went through) and has whatever page is showing read again.

import { refresh } from "next/cache";
import type { Db } from "@/lib/supabase/db";
import { createRequestDb } from "@/lib/supabase/server";
import {
  addEmptySomedayColumn,
  addSomedayColumn,
  bringToToday,
  readSomedayAsk,
  removeEmptySomedayColumn,
  type SomedayAsk,
  type SomedayColumnAdded,
  type SomedayColumnMade,
  sendToSomeday,
  undoBringToToday,
  undoSomedayColumn,
} from "@/server/someday";
import { isRefusal } from "@/lib/supabase/refusal";

async function run<T>(what: string, change: (db: Db) => Promise<T>): Promise<{ reason: string | null; value: T | null }> {
  try {
    return { reason: null, value: await change(await createRequestDb()) };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message, value: null };
    console.error(`${what} failed`, error);
    return { reason: `Couldn't ${what}. Try again.`, value: null };
  } finally {
    refresh();
  }
}

/**
 * Sends a card to its board's Someday column. When the board has none, nothing moves and `ask`
 * holds what the Someday question shows.
 */
export async function sendToSomedayAction(cardId: string): Promise<{ reason: string | null; ask: SomedayAsk | null }> {
  const { reason, value } = await run("send the card to Someday", async (db) => {
    const sent = await sendToSomeday(db, cardId);
    return sent.columnNeeded ? await readSomedayAsk(db, cardId) : null;
  });
  return { reason, ask: value };
}

/**
 * The Someday question for a card, or null when none is needed (its board has a set-aside column,
 * or the card is out of reach). Moves nothing: for a flow that sends the card later.
 */
export async function somedayAskAction(cardId: string): Promise<{ reason: null; ask: SomedayAsk | null }> {
  const ask = await readSomedayAsk(await createRequestDb(), cardId);
  return { reason: null, ask: ask && !ask.columns.some((column) => column.type === "set_aside") ? ask : null };
}

/** "Add a Someday column": adds it at the board's right end and moves the card; `added` is for Undo. */
export async function addSomedayColumnAction(
  cardId: string,
): Promise<{ reason: string | null; added: SomedayColumnAdded | null }> {
  const { reason, value } = await run("add a Someday column", (db) => addSomedayColumn(db, cardId));
  return { reason, added: value };
}

/** Undo for "Add a Someday column": the card goes back and the empty column goes. */
export async function undoSomedayColumnAction(cardId: string, added: SomedayColumnAdded): Promise<{ reason: string | null }> {
  const { reason } = await run("undo that", (db) => undoSomedayColumn(db, cardId, added));
  return { reason };
}

/**
 * Close the day's "Add a Someday column": adds the empty column at the board's right end and
 * moves nothing, since the card moves only when the day closes. `made` is for Undo.
 */
export async function addEmptySomedayColumnAction(
  cardId: string,
): Promise<{ reason: string | null; made: SomedayColumnMade | null }> {
  const { reason, value } = await run("add a Someday column", (db) => addEmptySomedayColumn(db, cardId));
  return { reason, made: value };
}

/** Undo for Close the day's "Add a Someday column": the column goes while it is still empty. */
export async function removeEmptySomedayColumnAction(cardId: string, columnId: string): Promise<{ reason: string | null }> {
  const { reason } = await run("undo that", (db) => removeEmptySomedayColumn(db, cardId, columnId));
  return { reason };
}

/** The sun on a Someday sticker: into today's My Day and the board's first to-do column. `moveId` is for Undo. */
export async function bringToTodayAction(cardId: string): Promise<{ reason: string | null; moveId: number | null }> {
  const { reason, value } = await run("bring the card to today", (db) => bringToToday(db, cardId));
  return { reason, moveId: value?.moveId ?? null };
}

/** Undo for the sun: back among the Someday cards, and off My Day. */
export async function undoBringToTodayAction(cardId: string, moveId: number): Promise<{ reason: string | null }> {
  const { reason } = await run("undo that", (db) => undoBringToToday(db, cardId, moveId));
  return { reason };
}
