// Label service: a board's labels, and which cards wear them. The database checks names, picks
// a new label's colour and refuses what the person may not do.

import type { BoardColour } from "@/lib/boards/colours";
import type { Db } from "@/lib/supabase/db";

/**
 * Makes a label called `name` on `boardId`, in the next of the six colours. Returns its id.
 * Throws a blank, overlong or repeated name (22023).
 */
export async function addLabel(db: Db, boardId: string, name: string): Promise<string> {
  const { data, error } = await db.rpc("add_label", { target_board: boardId, label_name: name });
  if (error) throw error;
  return data;
}

/** Renames a label and sets its colour. Throws a blank, overlong or repeated name (22023). */
export async function updateLabel(db: Db, labelId: string, name: string, colour: BoardColour): Promise<void> {
  const { error } = await db.rpc("update_label", { target_label: labelId, label_name: name, label_colour: colour });
  if (error) throw error;
}

/** Removes a label from its board and from every card that wore it. */
export async function removeLabel(db: Db, labelId: string): Promise<void> {
  const { error } = await db.rpc("remove_label", { target_label: labelId });
  if (error) throw error;
}

/**
 * Puts a label on a card: the label `label.id`, or the board's label called `label.name`, made
 * when the board has none by that name. Returns the label's id.
 */
export async function addCardLabel(
  db: Db,
  cardId: string,
  label: { id: string } | { name: string },
): Promise<string> {
  const { data, error } = await db.rpc(
    "add_card_label",
    "id" in label ? { target_card: cardId, target_label: label.id } : { target_card: cardId, label_name: label.name },
  );
  if (error) throw error;
  return data;
}

/** Takes a label off a card. The label stays on the board. */
export async function removeCardLabel(db: Db, cardId: string, labelId: string): Promise<void> {
  const { error } = await db.rpc("remove_card_label", { target_card: cardId, target_label: labelId });
  if (error) throw error;
}
