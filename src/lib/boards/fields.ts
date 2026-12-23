// Custom fields: what a board tracks on its cards beyond what every card has. The types here are
// the ones the database keeps; a card has at most one value per field.

import { Constants, type Database } from "@/lib/supabase/database.types";
import type { BoardColour } from "./colours";

export type FieldType = Database["public"]["Enums"]["field_type"];

/** In the order a picker offers them. */
export const FIELD_TYPES: readonly FieldType[] = Constants.public.Enums.field_type;

export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  choice: "Choice",
  person: "Person",
  link: "Link",
  checkbox: "Checkbox",
};

/** One thing a choice field can be set to. */
export type FieldOption = { id: string; name: string; colour: BoardColour };

export type BoardField = {
  id: string;
  name: string;
  /** Set when the field is made, and kept. */
  type: FieldType;
  /** A choice field's options, in order. Empty for every other type. */
  options: FieldOption[];
};

/**
 * A field's value: a string for text, a link, a day ("2026-12-24"), an option's id or a person's
 * id; a number; or true for a ticked checkbox.
 */
export type FieldValue = string | number | true;

/** A card's values by field id. A field with no value isn't there, an unticked checkbox included. */
export type FieldValues = Record<string, FieldValue>;

/** A value to set. Null, a blank or false clears the field. */
export type NewFieldValue = FieldValue | false | null;

/**
 * A value as a person reads it, or null when there is none to show: an option's or person's name,
 * "Yes" for a ticked checkbox, and the value itself for the rest. `personName` finds a person's name
 * by id.
 */
export function fieldValueText(
  field: BoardField,
  value: FieldValue | undefined,
  personName: (id: string) => string | undefined,
): string | null {
  if (value === undefined) return null;
  switch (field.type) {
    case "choice":
      return field.options.find((option) => option.id === value)?.name ?? null;
    case "person":
      return personName(String(value)) ?? null;
    case "checkbox":
      return "Yes";
    default:
      return String(value);
  }
}
