"use server";

// What the card panel, the card ⋯ menu, My Day and the focus timer change on a card. Each
// returns the database's refusal as words for the person, or null when it went through, and has
// whatever page is showing read again.

import { refresh } from "next/cache";
import { createRequestDb } from "@/lib/supabase/server";
import {
  addCardLink,
  addChecklistItem,
  type CardDetails,
  type CardRepeat,
  getCardDetails,
  logFocus,
  removeCardLink,
  removeChecklistItem,
  renameCard,
  setCardDue,
  setCardNotes,
  setCardRepeat,
  setCardStart,
  setChecklistItemDone,
} from "@/server/cards";
import { addCardFile, discardCardFileUpload, removeCardFile, startCardFileUpload } from "@/server/card-files";
import { type MyDayPart, pickForMyDay, unpickFromMyDay } from "@/server/my-day";
import { archiveCard, finishCard, restoreCard } from "@/server/cards";
import { addCardLabel, removeCardLabel } from "@/server/labels";
import type { Db } from "@/lib/supabase/db";
import { isRefusal } from "@/lib/supabase/refusal";

export type ActionResult = { reason: string | null };

async function run(what: string, change: (db: Db) => Promise<unknown>): Promise<ActionResult> {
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

/** The card panel's notes, checklist, links and history; null when the card is out of reach. */
export async function cardDetailsAction(cardId: string): Promise<CardDetails | null> {
  return getCardDetails(await createRequestDb(), cardId);
}

export async function renameCardAction(cardId: string, title: string) {
  return run("rename the card", (db) => renameCard(db, cardId, title));
}

export async function setCardNotesAction(cardId: string, notes: string) {
  return run("save the notes", (db) => setCardNotes(db, cardId, notes));
}

export async function setCardDueAction(cardId: string, due: string | null) {
  return run("change the due date", (db) => setCardDue(db, cardId, due));
}

export async function setCardStartAction(cardId: string, start: string | null) {
  return run("change the start date", (db) => setCardStart(db, cardId, start));
}

export async function setCardRepeatAction(cardId: string, rule: CardRepeat | null, days?: number) {
  return run("change how the card repeats", (db) => setCardRepeat(db, cardId, rule, days));
}

export async function addChecklistItemAction(cardId: string, text: string) {
  return run("add the item", (db) => addChecklistItem(db, cardId, text));
}

export async function setChecklistItemDoneAction(itemId: string, done: boolean) {
  return run("tick the item", (db) => setChecklistItemDone(db, itemId, done));
}

export async function removeChecklistItemAction(itemId: string) {
  return run("remove the item", (db) => removeChecklistItem(db, itemId));
}

export async function addCardLinkAction(cardId: string, url: string, title: string) {
  return run("add the link", (db) => addCardLink(db, cardId, url, title));
}

export async function removeCardLinkAction(linkId: string) {
  return run("remove the link", (db) => removeCardLink(db, linkId));
}

/** Where the browser sends a file for the card, or why it can't go on the card. */
export async function startCardFileUploadAction(
  cardId: string,
  file: { name: string; size: number },
): Promise<{ reason: string } | { reason: null; path: string; url: string }> {
  try {
    const { path, url } = await startCardFileUpload(await createRequestDb(), cardId, file);
    return { reason: null, path, url };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message };
    console.error("start an upload failed", error);
    return { reason: `Couldn't upload ${file.name}. Try again.` };
  }
}

/** Puts an uploaded file on the card; its id, or why it couldn't go on. */
export async function addCardFileAction(
  cardId: string,
  path: string,
  name: string,
): Promise<{ reason: string; id: null } | { reason: null; id: string }> {
  const added: { id: string | null } = { id: null };
  const { reason } = await run(`add ${name}`, async (db) => {
    added.id = await addCardFile(db, cardId, path, name);
  });
  if (reason !== null || added.id === null) return { reason: reason ?? `Couldn't add ${name}. Try again.`, id: null };
  return { reason: null, id: added.id };
}

/** Deletes the bytes of an upload that was cancelled after they arrived. */
export async function discardCardFileUploadAction(cardId: string, path: string) {
  return run("cancel the upload", (db) => discardCardFileUpload(db, cardId, path));
}

export async function removeCardFileAction(fileId: string) {
  return run("remove the file", (db) => removeCardFile(db, fileId));
}

export async function logFocusAction(cardId: string, minutes: number) {
  return run("log the focus time", (db) => logFocus(db, cardId, minutes));
}

/** Moves a card to its board's first done column, or back to its first to-do column. */
export async function finishCardAction(cardId: string, done: boolean) {
  return run(done ? "mark the card done" : "reopen the card", (db) => finishCard(db, cardId, done));
}

/** Puts the card in today's My Day, or This evening; a card already in the other one moves. */
export async function pickForMyDayAction(cardId: string, part: MyDayPart = "day") {
  return run(part === "day" ? "add the card to My Day" : "add the card to This evening", (db) =>
    pickForMyDay(db, cardId, { part }),
  );
}

export async function unpickFromMyDayAction(cardId: string) {
  return run("take the card off My Day", (db) => unpickFromMyDay(db, cardId));
}

export async function archiveCardAction(cardId: string) {
  return run("archive the card", (db) => archiveCard(db, cardId));
}

export async function restoreCardAction(cardId: string) {
  return run("restore the card", (db) => restoreCard(db, cardId));
}

/** Puts a label on a card: one of the board's by id, or by name, made when the board has none so called. */
export async function addCardLabelAction(cardId: string, label: { id: string } | { name: string }) {
  return run("add the label", (db) => addCardLabel(db, cardId, label));
}

export async function removeCardLabelAction(cardId: string, labelId: string) {
  return run("take the label off", (db) => removeCardLabel(db, cardId, labelId));
}
