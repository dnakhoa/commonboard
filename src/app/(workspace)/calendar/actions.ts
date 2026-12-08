"use server";

import { refresh } from "next/cache";
import { isDay } from "@/lib/calendar/calendar";
import { createRequestDb } from "@/lib/supabase/server";
import { createCard, setCardDue } from "@/server/cards";

export type DueResult = { reason: string | null };

/**
 * Gives a card the due day `due`, or takes its day off when `due` is null. Either way the
 * calendar is read again, so a refused change shows the truth. A refusal comes back as words.
 */
export async function setDueAction(cardId: string, due: string | null): Promise<DueResult> {
  if (due !== null && !isDay(due)) return { reason: "That isn't a day." };
  try {
    await setCardDue(await createRequestDb(), cardId, due);
    return { reason: null };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message };
    console.error("Changing the due day failed", error);
    return { reason: "Couldn't change the card's day. Try again." };
  } finally {
    refresh();
  }
}

/** Adds a card at the foot of `columnId`, due on `due`. A refusal comes back as words. */
export async function addDueCardAction(columnId: string, title: string, due: string): Promise<DueResult> {
  if (!isDay(due)) return { reason: "That isn't a day." };
  const db = await createRequestDb();
  try {
    const card = await createCard(db, columnId, title);
    await setCardDue(db, card.id, due);
    return { reason: null };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message };
    console.error("Adding a card on the calendar failed", error);
    return { reason: "Couldn't add the card. Try again." };
  } finally {
    refresh();
  }
}

function isRefusal(error: unknown): error is { message: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "22023" || error.code === "P0002")
  );
}
