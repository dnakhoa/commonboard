"use server";

// What the card panel, the card ⋯ menu, My Day and the focus timer change on a card. Each
// returns the database's refusal as words for the person, or null when it went through, and has
// whatever page is showing read again.

import { refresh } from "next/cache";
import { createRequestDb } from "@/lib/supabase/server";
import type { NewFieldValue } from "@/lib/boards/fields";
import type { CardDays } from "@/lib/timeline/timeline";
import { setCardField } from "@/server/fields";
import { type ChangeResult, runChange as run } from "./run-change";
import {
  addCardLink,
  addChecklistItem,
  type CardDetails,
  type CardRepeat,
  finishCard,
  getCardDetails,
  logFocus,
  removeCardLink,
  removeChecklistItem,
  renameCard,
  restoreCard,
  setCardAssignee,
  setCardDue,
  setCardEstimate,
  saveCardNotes,
  setCardRepeat,
  setCardStart,
  setChecklistItemDone,
} from "@/server/cards";
import { addCardFile, discardCardFileUpload, removeCardFile, startCardFileUpload } from "@/server/card-files";
import { type MyDayPart, pickForMyDay, unpickFromMyDay } from "@/server/my-day";
import { addCardLabel, removeCardLabel } from "@/server/labels";
import {
  addComment,
  type CommentThread,
  deleteComment,
  editComment,
  listCardComments,
  setThreadResolved,
} from "@/server/comments";
import { markNotificationsRead, markNotificationRead, readLettersAbout } from "@/server/notifications";
import { isRefusal } from "@/lib/supabase/refusal";
import { snoozeCard, undoSnooze, type SnoozeChoice, type SnoozePrevious } from "@/server/snooze";

export type ActionResult = ChangeResult;

/** The card panel's notes, checklist, links and history; null when the card is out of reach. */
export async function cardDetailsAction(cardId: string): Promise<CardDetails | null> {
  return getCardDetails(await createRequestDb(), cardId);
}

export async function renameCardAction(cardId: string, title: string) {
  return run("rename the card", (db) => renameCard(db, cardId, title));
}

/**
 * Saves notes written from `startedFrom`, together with what others changed in them meanwhile.
 * `overlap` when that was the same lines, so the notes now hold both.
 */
export async function setCardNotesAction(
  cardId: string,
  notes: string,
  startedFrom: string,
): Promise<ActionResult & { overlap: boolean }> {
  let overlap = false;
  const result = await run("save the notes", async (db) => {
    ({ overlap } = await saveCardNotes(db, cardId, notes, startedFrom));
  });
  return { ...result, overlap };
}

export async function setCardDueAction(cardId: string, due: string | null) {
  return run("change the due date", (db) => setCardDue(db, cardId, due));
}

export async function setCardEstimateAction(cardId: string, minutes: number | null) {
  return run("change the estimate", (db) => setCardEstimate(db, cardId, minutes));
}

export async function snoozeCardAction(
  cardId: string,
  choice: SnoozeChoice,
): Promise<ActionResult & { previous: SnoozePrevious | null }> {
  let previous: SnoozePrevious | null = null;
  const result = await run("snooze the card", async (db) => {
    previous = await snoozeCard(db, cardId, choice);
  });
  return { ...result, previous };
}

export async function undoSnoozeAction(cardId: string, previous: SnoozePrevious) {
  return run("undo the snooze", (db) => undoSnooze(db, cardId, previous));
}

export async function setCardStartAction(cardId: string, start: string | null) {
  return run("change the start date", (db) => setCardStart(db, cardId, start));
}

/** Sets the day a card starts and the day it is due together, as the timeline moves them. */
export async function setCardDaysAction(cardId: string, { startOn, dueOn }: CardDays) {
  return run("change the dates", async (db) => {
    await setCardStart(db, cardId, startOn);
    await setCardDue(db, cardId, dueOn);
  });
}

export async function setCardRepeatAction(cardId: string, rule: CardRepeat | null, days?: number) {
  return run("change how the card repeats", (db) => setCardRepeat(db, cardId, rule, days));
}

/** Adds items to the foot of a card's checklist, in order; ticked already, when putting one back. */
export async function addChecklistItemsAction(cardId: string, texts: string[], done = false) {
  return run("add to the checklist", async (db) => {
    for (const text of texts) {
      const id = await addChecklistItem(db, cardId, text);
      if (done) await setChecklistItemDone(db, id, true);
    }
  });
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

/** Sets one of the board's custom fields on the card; null clears it. */
export async function setCardFieldAction(cardId: string, fieldId: string, value: NewFieldValue) {
  return run("save the field", (db) => setCardField(db, cardId, fieldId, value));
}

/** Gives the card to someone on its board, or to nobody. */
export async function setCardAssigneeAction(cardId: string, personId: string | null) {
  return run("change who has the card", (db) => setCardAssignee(db, cardId, personId));
}

/** The card's comments by thread, oldest first. */
export async function cardCommentsAction(cardId: string): Promise<CommentThread[]> {
  return listCardComments(await createRequestDb(), cardId);
}

/** Adds a comment to the card, or to the thread of `replyTo`, telling the people it mentions. */
export async function addCommentAction(cardId: string, body: string, about: { replyTo?: string; mentions: string[] }) {
  return run("add the comment", (db) => addComment(db, cardId, body, about));
}

export async function editCommentAction(commentId: string, body: string, mentions: string[]) {
  return run("change the comment", (db) => editComment(db, commentId, body, mentions));
}

export async function deleteCommentAction(commentId: string) {
  return run("remove the comment", (db) => deleteComment(db, commentId));
}

/** Resolves a thread of comments, or opens it again. */
export async function resolveThreadAction(threadId: string, resolved: boolean) {
  return run(resolved ? "resolve the thread" : "open the thread again", (db) => setThreadResolved(db, threadId, resolved));
}

/**
 * Opening a card reads the letters about it: they leave the letterbox and the card's front. Returns
 * the comments they were about, to mark as new this once; none if they couldn't be read.
 */
export async function readLettersAboutAction(cardId: string): Promise<{ commentIds: string[] }> {
  try {
    return await readLettersAbout(await createRequestDb(), cardId);
  } catch (error) {
    console.error("read the letters about a card failed", error);
    return { commentIds: [] };
  } finally {
    refresh();
  }
}

/** Empties the letterbox of the letters it showed. One it had no room for, or that came since, stays. */
export async function putLettersAwayAction(ids: number[]) {
  return run("put the letters away", (db) => markNotificationsRead(db, ids));
}

/** Puts one letter away without opening its card, which has been archived. */
export async function putLetterAwayAction(id: number) {
  return run("put the letter away", (db) => markNotificationRead(db, id));
}
