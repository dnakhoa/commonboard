// A board's custom fields, and their values on its cards. The board's owner decides which fields
// there are; the owner and editors fill them in. The database checks every value against its field's
// type, and writes each change to the card's history.

import type { BoardColour } from "@/lib/boards/colours";
import type { BoardField, FieldOption, FieldType, NewFieldValue } from "@/lib/boards/fields";
import type { Db } from "@/lib/supabase/db";

export const MAX_FIELDS = 20;
export const MAX_FIELD_OPTIONS = 50;

/** What a field needs, for a select on board_fields or one that embeds it. */
export const BOARD_FIELD_COLUMNS =
  "id, name, type, position, board_field_options(id, name, colour, position)";

type BoardFieldRow = {
  id: string;
  name: string;
  type: FieldType;
  position: number;
  board_field_options: (FieldOption & { position: number })[];
};

const inOrder = <T extends { position: number }>(rows: T[]): T[] => rows.toSorted((a, b) => a.position - b.position);

export function toBoardFields(rows: BoardFieldRow[]): BoardField[] {
  return inOrder(rows).map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    options: inOrder(row.board_field_options).map(({ id, name, colour }) => ({ id, name, colour })),
  }));
}

/** A board's fields in the board's order. Empty when the board is out of reach. */
export async function listFields(db: Db, boardId: string): Promise<BoardField[]> {
  const { data, error } = await db.from("board_fields").select(BOARD_FIELD_COLUMNS).eq("board_id", boardId);
  if (error) throw error;
  return toBoardFields(data);
}

/**
 * Adds a field to the end of a board's, and returns its id. A choice field can start with its
 * options; one without a colour takes the next of the six. Owner only. Throws the database's refusal
 * for a blank, long or taken name, or a board that has 20 already (22023).
 */
export async function addField(
  db: Db,
  boardId: string,
  field: { name: string; type: FieldType; options?: { name: string; colour?: BoardColour }[] },
): Promise<string> {
  const { data, error } = await db.rpc("add_field", {
    target_board: boardId,
    field_name: field.name,
    field_type: field.type,
    options: field.options ?? [],
  });
  if (error) throw error;
  return data;
}

/** Owner only. A field keeps its type for good: values of one type don't turn into another. */
export async function renameField(db: Db, fieldId: string, name: string): Promise<void> {
  const { error } = await db.rpc("rename_field", { target_field: fieldId, field_name: name });
  if (error) throw error;
}

/** Moves a field to just before another, or to the end with null. Owner only. */
export async function moveField(db: Db, fieldId: string, beforeFieldId: string | null): Promise<void> {
  const { error } = await db.rpc("move_field", {
    target_field: fieldId,
    ...(beforeFieldId && { before_field: beforeFieldId }),
  });
  if (error) throw error;
}

/** Removes a field with its value on every card and template. Owner only. There is no undo. */
export async function removeField(db: Db, fieldId: string): Promise<void> {
  const { error } = await db.rpc("remove_field", { target_field: fieldId });
  if (error) throw error;
}

/** Adds an option to the end of a choice field, and returns its id. Owner only. */
export async function addFieldOption(
  db: Db,
  fieldId: string,
  option: { name: string; colour?: BoardColour },
): Promise<string> {
  const { data, error } = await db.rpc("add_field_option", {
    target_field: fieldId,
    option_name: option.name,
    ...(option.colour && { option_colour: option.colour }),
  });
  if (error) throw error;
  return data;
}

/** Renames and recolours an option; cards that have it show the change. Owner only. */
export async function updateFieldOption(
  db: Db,
  optionId: string,
  option: { name: string; colour: BoardColour },
): Promise<void> {
  const { error } = await db.rpc("update_field_option", {
    target_option: optionId,
    option_name: option.name,
    option_colour: option.colour,
  });
  if (error) throw error;
}

/** Moves an option to just before another of its field's, or to the end with null. Owner only. */
export async function moveFieldOption(db: Db, optionId: string, beforeOptionId: string | null): Promise<void> {
  const { error } = await db.rpc("move_field_option", {
    target_option: optionId,
    ...(beforeOptionId && { before_option: beforeOptionId }),
  });
  if (error) throw error;
}

/** Removes an option. Cards that had it have no value for the field any more. Owner only. */
export async function removeFieldOption(db: Db, optionId: string): Promise<void> {
  const { error } = await db.rpc("remove_field_option", { target_option: optionId });
  if (error) throw error;
}

/**
 * Sets a custom field on a card, or clears it with null, a blank or false. Owner and editors. Throws
 * the database's refusal for a value that doesn't fit the field's type (22023), or a card, field or
 * person out of reach (P0002).
 */
export async function setCardField(db: Db, cardId: string, fieldId: string, value: NewFieldValue): Promise<void> {
  const { error } = await db.rpc("set_card_field", {
    target_card: cardId,
    target_field: fieldId,
    new_value: value,
  });
  if (error) throw error;
}
