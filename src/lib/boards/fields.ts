// Custom fields: what a board tracks on its cards beyond what every card has. The types here are
// the ones the database keeps; a card has at most one value per field.

import { Constants, type Database } from "@/lib/supabase/database.types";
import { shortDay } from "@/lib/calendar/calendar";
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

/** The most fields a board keeps, and the most choices a field has (the database refuses more). */
export const MAX_FIELDS = 20;
export const MAX_FIELD_OPTIONS = 50;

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

/** The values with one of them changed. Clearing a field takes it out. */
export function withFieldValue(values: FieldValues, fieldId: string, value: NewFieldValue): FieldValues {
  const next = { ...values };
  if (value === null || value === false || value === "") delete next[fieldId];
  else next[fieldId] = value;
  return next;
}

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

const NUMBER = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 10 });

/** "2,400". */
export function numberText(value: number): string {
  return NUMBER.format(value);
}

/**
 * The number someone typed; null when it isn't one. Commas stand between thousands, except in
 * "12,5" or "12,50", which can only be a decimal comma.
 */
export function typedNumber(typed: string): number | null {
  const bare = typed.replace(/\s/g, "");
  const clean = /^[+-]?\d+,\d{1,2}$/.test(bare) ? bare.replace(",", ".") : bare.replaceAll(",", "");
  const value = Number(clean);
  return clean && Number.isFinite(value) ? value : null;
}

/** A field as the front of a card shows it. `hidden` is the field's name where the words leave it out. */
export type FieldFact = { id: string; text: string; hidden: string | null; colour?: BoardColour };

/** The most fields the front of a card shows. Opening the card shows them all. */
const MOST_FACTS = 3;

/**
 * What the front of a card says about its fields: the first few that are filled in, each in as few
 * words as it can be understood in. `leaveOut` is a field that already shows elsewhere.
 */
export function fieldFacts(
  fields: readonly BoardField[],
  values: FieldValues,
  personName: (id: string) => string | undefined,
  leaveOut?: string,
): FieldFact[] {
  const facts: FieldFact[] = [];
  for (const field of fields) {
    const text = field.id === leaveOut ? null : fieldValueText(field, values[field.id], personName);
    if (text === null) continue;
    const { id, name } = field;
    switch (field.type) {
      case "choice":
        facts.push({ id, text, hidden: name, colour: field.options.find((option) => option.id === values[id])?.colour });
        break;
      case "text":
        facts.push({ id, text, hidden: name });
        break;
      case "checkbox":
      case "link":
        facts.push({ id, text: name, hidden: null });
        break;
      case "number":
        facts.push({ id, text: `${name} ${numberText(Number(values[id]))}`, hidden: null });
        break;
      case "date":
        facts.push({ id, text: `${name} ${shortDay(text)}`, hidden: null });
        break;
      case "person":
        facts.push({ id, text: `${name}: ${text}`, hidden: null });
        break;
    }
    if (facts.length === MOST_FACTS) break;
  }
  return facts;
}
