"use server";

import { refresh } from "next/cache";
import { createRequestDb } from "@/lib/supabase/server";
import type { MoveTarget } from "@/lib/cards/card-moves";
import { createCard, moveCard, undoLastMove } from "@/server/cards";

export type QuickAddResult = { reason: string | null };

/** Adds a card at the foot of a column. A refusal comes back as words for the person. */
export async function quickAddCardAction(columnId: string, title: string): Promise<QuickAddResult> {
  try {
    await createCard(await createRequestDb(), columnId, title);
  } catch (error) {
    // The database writes its refusals (blank or long title, a column out of reach) for people.
    if (isRefusal(error)) return { reason: error.message };
    console.error("Quick add failed", error);
    return { reason: "Couldn't add the card. Try again." };
  }

  refresh(); // the board shows the new card
  return { reason: null };
}

export type MoveResult = { moveId: number | null; reason: string | null };

/**
 * Moves a card to `target`: a column, above a card or at the foot. Either way the board is read
 * again, so a refused move shows the truth. A refusal comes back as words for the person.
 */
export async function moveCardAction(cardId: string, target: MoveTarget): Promise<MoveResult> {
  try {
    const { moveId } = await moveCard(await createRequestDb(), cardId, target);
    return { moveId, reason: null };
  } catch (error) {
    if (isRefusal(error)) return { moveId: null, reason: error.message };
    console.error("Move failed", error);
    return { moveId: null, reason: "Couldn't move the card." };
  } finally {
    refresh();
  }
}

/** Undoes the move `moveId` of a card. A refusal (it moved since, ...) comes back as words. */
export async function undoMoveAction(cardId: string, moveId: number): Promise<{ reason: string | null }> {
  try {
    await undoLastMove(await createRequestDb(), cardId, moveId);
    return { reason: null };
  } catch (error) {
    if (isRefusal(error)) return { reason: error.message };
    console.error("Undo failed", error);
    return { reason: "Couldn't undo the move. Try again." };
  } finally {
    refresh();
  }
}

function isRefusal(error: unknown): error is { message: string } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "22023" || error.code === "P0002" || error.code === "55000")
  );
}
