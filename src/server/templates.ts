// Card templates: what a kind of card starts with on a board. The board's owner keeps them; the
// owner and editors make cards from them.

import type { FieldValues, NewFieldValue } from "@/lib/boards/fields";
import type { Db } from "@/lib/supabase/db";
import { type Card, readCard } from "./cards";

export const MAX_TEMPLATES = 30;

export type CardTemplate = {
  id: string;
  /** What the template is called in a list. */
  name: string;
  /** The title its cards start with, or "" when each needs its own. */
  title: string;
  notes: string;
  /** The checklist's items, in order. */
  checklist: string[];
  labelIds: string[];
  /** Custom field values by field id, as on a card. */
  fields: FieldValues;
};

export type NewCardTemplate = {
  name: string;
  title?: string;
  notes?: string;
  checklist?: string[];
  labelIds?: string[];
  fields?: Record<string, NewFieldValue>;
};

/** A board's templates by name. Empty when the board is out of reach. */
export async function listCardTemplates(db: Db, boardId: string): Promise<CardTemplate[]> {
  const { data, error } = await db
    .from("card_templates")
    .select("id, name, title, notes, checklist, card_template_labels(label_id), card_template_fields(field_id, value)")
    .eq("board_id", boardId);
  if (error) throw error;
  return data
    .map((row) => ({
      id: row.id,
      name: row.name,
      title: row.title,
      notes: row.notes,
      checklist: row.checklist,
      labelIds: row.card_template_labels.map((label) => label.label_id),
      fields: Object.fromEntries(
        row.card_template_fields.map((field) => [field.field_id, field.value as FieldValues[string]]),
      ),
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

const templateArgs = (template: NewCardTemplate) => ({
  template_name: template.name,
  card_title: template.title ?? "",
  card_notes: template.notes ?? "",
  checklist: template.checklist ?? [],
  labels: template.labelIds ?? [],
  field_values: template.fields ?? {},
});

/**
 * Adds a template to a board and returns its id. Owner only. Throws the database's refusal for a
 * blank, long or taken name, a value that doesn't fit its field, or a board that has 30 (22023).
 */
export async function addCardTemplate(db: Db, boardId: string, template: NewCardTemplate): Promise<string> {
  const { data, error } = await db.rpc("add_card_template", { target_board: boardId, ...templateArgs(template) });
  if (error) throw error;
  return data;
}

/**
 * Replaces everything a template holds: what is left out becomes empty. Owner only. Cards made from
 * it before stay as they are.
 */
export async function updateCardTemplate(db: Db, templateId: string, template: NewCardTemplate): Promise<void> {
  const { error } = await db.rpc("update_card_template", { target_template: templateId, ...templateArgs(template) });
  if (error) throw error;
}

/** Owner only. */
export async function removeCardTemplate(db: Db, templateId: string): Promise<void> {
  const { error } = await db.rpc("remove_card_template", { target_template: templateId });
  if (error) throw error;
}

/**
 * Makes a card from a template, at the foot of a column of its board: the board's first to-do column
 * when none is given. `title` stands in for the template's, and is needed when that is blank. Owner
 * and editors.
 */
export async function createCardFromTemplate(
  db: Db,
  templateId: string,
  { columnId, title }: { columnId?: string; title?: string } = {},
): Promise<Card> {
  const { data: id, error } = await db.rpc("create_card_from_template", {
    target_template: templateId,
    ...(columnId && { target_column: columnId }),
    ...(title && { card_title: title }),
  });
  if (error) throw error;
  return readCard(db, id);
}
