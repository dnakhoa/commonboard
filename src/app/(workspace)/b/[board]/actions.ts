"use server";

import { refresh } from "next/cache";
import { createRequestDb } from "@/lib/supabase/server";
import type { MoveTarget } from "@/lib/cards/card-moves";
import type { LatestChange } from "@/lib/cards/board-changes";
import type { Db } from "@/lib/supabase/db";
import { isRefusal } from "@/lib/supabase/refusal";
import {
  archiveCard,
  createCard,
  listLatestChanges,
  moveCard,
  restoreCard,
  setCardAssignee,
  setCardDue,
  undoLastMove,
} from "@/server/cards";
import { setCardField } from "@/server/fields";
import { addCardLabel, removeCardLabel } from "@/server/labels";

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

/** The most cards one change may take. A board shows no more than this many in a selection. */
const MOST_CARDS = 200;

export type MovedCard = { cardId: string; moveId: number };
export type MoveResult = {
  /** The cards that changed column, with the id that undoes each. */
  moved: MovedCard[];
  /** The cards that didn't move, and why. */
  refused: { cardId: string; reason: string }[];
  reason: string | null;
};

/**
 * Moves cards to `target`, one after the other so they keep their order: a column, above a card or
 * at the foot. Either way the board is read again, so a refused move shows the truth. A refusal
 * comes back as words for the person, by card; the others still move.
 */
export async function moveCardsAction(cardIds: string[], target: MoveTarget): Promise<MoveResult> {
  const result: MoveResult = { moved: [], refused: [], reason: null };
  const { reason } = await forEachCard(
    "move",
    cardIds,
    async (db, cardId) => {
      const { moveId } = await moveCard(db, cardId, target);
      if (moveId !== null) result.moved.push({ cardId, moveId });
    },
    result.refused,
  );
  return { ...result, reason };
}

/** Undoes moves, last first. A refusal (a card moved since, ...) comes back as words. */
export async function undoMovesAction(moves: MovedCard[]): Promise<{ reason: string | null }> {
  const ids = new Map(moves.map((move) => [move.cardId, move.moveId]));
  return forEachCard("move back", [...ids.keys()].reverse(), (db, cardId) => undoLastMove(db, cardId, ids.get(cardId)));
}

/** Puts a label on cards, or takes it off them. */
export async function labelCardsAction(cardIds: string[], labelId: string, on: boolean) {
  return forEachCard("label", cardIds, (db, cardId) =>
    on ? addCardLabel(db, cardId, { id: labelId }) : removeCardLabel(db, cardId, labelId),
  );
}

/** Gives each card the day it is due; null takes the day off. */
export async function dueCardsAction(days: { cardId: string; day: string | null }[]) {
  const dayOf = new Map(days.map(({ cardId, day }) => [cardId, day]));
  return forEachCard("change", [...dayOf.keys()], (db, cardId) => setCardDue(db, cardId, dayOf.get(cardId) ?? null));
}

/** Puts cards under a group: gives each a value for the field, or with no field, someone who has it. */
export async function groupCardsAction(fieldId: string | null, groups: { cardId: string; group: string }[]) {
  const groupOf = new Map(groups.map(({ cardId, group }) => [cardId, group || null]));
  return forEachCard("change", [...groupOf.keys()], (db, cardId) => {
    const group = groupOf.get(cardId) ?? null;
    return fieldId ? setCardField(db, cardId, fieldId, group) : setCardAssignee(db, cardId, group);
  });
}

export async function archiveCardsAction(cardIds: string[]) {
  return forEachCard("archive", cardIds, archiveCard);
}

export async function restoreCardsAction(cardIds: string[]) {
  return forEachCard("bring back", cardIds, restoreCard);
}

/** The last thing that happened to each card, for telling what an app just changed. */
export async function latestChangesAction(cardIds: string[]): Promise<LatestChange[]> {
  return listLatestChanges(await createRequestDb(), cardIds.slice(0, MOST_CARDS));
}

/**
 * Makes one change to each card, in order, and has the page read again. A card that can't have it
 * doesn't keep the others from it; the first reason comes back, saying how many it held for.
 */
async function forEachCard(
  verb: string,
  cardIds: string[],
  change: (db: Db, cardId: string) => Promise<unknown>,
  refused: { cardId: string; reason: string }[] = [],
): Promise<{ reason: string | null }> {
  if (cardIds.length > MOST_CARDS) return { reason: `That is more than ${MOST_CARDS} cards. Pick fewer.` };
  try {
    const db = await createRequestDb();
    for (const cardId of cardIds) {
      try {
        await change(db, cardId);
      } catch (error) {
        if (!isRefusal(error)) console.error(`Couldn't ${verb} a card`, error);
        refused.push({ cardId, reason: isRefusal(error) ? error.message : `Couldn't ${verb} the card. Try again.` });
      }
    }
  } finally {
    refresh();
  }
  if (refused.length === 0) return { reason: null };
  if (cardIds.length === 1) return { reason: refused[0].reason };
  return { reason: `${refused.length} of ${cardIds.length} cards stayed as they were. ${refused[0].reason}` };
}
