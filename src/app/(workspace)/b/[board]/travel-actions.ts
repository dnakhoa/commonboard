"use server";

// Cards that travel: made from a template, copied, and moved to another board. The board's owner
// keeps its templates; the owner and editors use them.

import type { MoveTargetBoard } from "@/lib/cards/move-preview";
import { createRequestDb } from "@/lib/supabase/server";
import { duplicateCard, getCardDetails, type MovedToBoard, moveCardToBoard, readCard } from "@/server/cards";
import { listMoveTargets } from "@/server/move-targets";
import {
  addCardTemplate,
  createCardFromTemplate,
  type NewCardTemplate,
  removeCardTemplate,
  updateCardTemplate,
} from "@/server/templates";
import { type ChangeResult, runChange } from "../../run-change";

/** The boards a card of this board can move to. */
export async function moveTargetsAction(boardId: string): Promise<MoveTargetBoard[]> {
  return listMoveTargets(await createRequestDb(), boardId);
}

export async function moveToBoardAction(
  cardId: string,
  boardId: string,
): Promise<ChangeResult & { moved: MovedToBoard | null }> {
  let moved: MovedToBoard | null = null;
  const { reason } = await runChange("move the card", async (db) => {
    moved = await moveCardToBoard(db, cardId, boardId);
  });
  return { reason, moved };
}

/** Copies a card, and says which card the copy is. */
export async function duplicateCardAction(cardId: string): Promise<ChangeResult & { copyId: string | null }> {
  let copyId: string | null = null;
  const { reason } = await runChange("copy the card", async (db) => {
    copyId = (await duplicateCard(db, cardId)).id;
  });
  return { reason, copyId };
}

/** Adds a card at the foot of a column, starting with what the template holds. */
export async function addFromTemplateAction(templateId: string, columnId: string, title: string) {
  return runChange("add the card", (db) => createCardFromTemplate(db, templateId, { columnId, title }));
}

/** Saves a template as a whole: a new one when `templateId` is null. */
export async function saveTemplateAction(boardId: string, templateId: string | null, template: NewCardTemplate) {
  return runChange("save the template", (db) =>
    templateId ? updateCardTemplate(db, templateId, template) : addCardTemplate(db, boardId, template),
  );
}

export async function removeTemplateAction(templateId: string) {
  return runChange("remove the template", (db) => removeCardTemplate(db, templateId));
}

/** Keeps a card's notes, checklist (unticked), labels and fields as a template of its board. */
export async function templateFromCardAction(boardId: string, cardId: string, name: string, title: string) {
  return runChange("save the template", async (db) => {
    const [card, details] = await Promise.all([readCard(db, cardId), getCardDetails(db, cardId)]);
    await addCardTemplate(db, boardId, {
      name,
      title,
      notes: details?.notes ?? "",
      checklist: details?.checklist.map((item) => item.text) ?? [],
      labelIds: card.labelIds,
      fields: card.fields,
    });
  });
}
