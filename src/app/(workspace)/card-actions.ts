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
import { type MyDayPart, pickForMyDay, unpickFromMyDay } from "@/server/my-day";
import { finishCard } from "@/server/cards";
import type { Db } from "@/lib/supabase/db";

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

function isRefusal(error: unknown): error is { message: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "22023" || error.code === "P0002" || error.code === "55000")
  );
}
