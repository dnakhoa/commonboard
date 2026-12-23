// Custom fields as an agent reads and sets them: by the field's name, with an option or a person by
// name too.

import { type BoardField, type FieldValues, fieldValueText, type NewFieldValue } from "@/lib/boards/fields";
import type { Db } from "@/lib/supabase/db";
import { setCardField } from "@/server/fields";
import { listBoardPeople } from "@/server/sharing";
import { refuse } from "./context";
import { matchPerson } from "./people";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What a board tracks, for an agent choosing what to set. */
export function describeFields(fields: BoardField[]) {
  return fields.map((field) => ({
    field: field.name,
    type: field.type,
    options: field.options.map((option) => option.name),
  }));
}

/** A card's values by field name, in the board's order. `names` finds what a person is called. */
export function describeValues(
  fields: BoardField[],
  values: FieldValues,
  names: Map<string, string>,
): Record<string, string | number | boolean> {
  return Object.fromEntries(
    fields.flatMap((field): [string, string | number | boolean][] => {
      const value = values[field.id];
      if (value === undefined) return [];
      const named = field.type === "choice" || field.type === "person";
      const shown = named ? fieldValueText(field, value, (id) => names.get(id)) : value;
      return shown === null ? [] : [[field.name, shown]];
    }),
  );
}

/** Sets the field called `name` on a card, or clears it with null. Throws a refusal naming the choices. */
export async function setFieldByName(
  db: Db,
  card: { id: string; boardId: string },
  fields: BoardField[],
  name: string,
  value: NewFieldValue,
): Promise<void> {
  const field = fields.find((each) => same(each.name, name));
  if (!field) {
    throw refuse(
      fields.length === 0
        ? "The board has no custom fields. Its owner adds them in CommonBoard."
        : `There's no field called "${name}". The fields are: ${fields.map((each) => each.name).join(", ")}.`,
    );
  }
  await setCardField(db, card.id, field.id, await asKept(db, card.boardId, field, value));
}

/** `value` as the database takes it: an option or a person goes by id. */
async function asKept(db: Db, boardId: string, field: BoardField, value: NewFieldValue): Promise<NewFieldValue> {
  if (typeof value !== "string" || value.trim() === "") return value;
  if (field.type === "choice") {
    const option = field.options.find((each) => same(each.name, value));
    if (!option) {
      throw refuse(`"${field.name}" has no option "${value}". The options are: ${field.options.map((each) => each.name).join(", ")}.`);
    }
    return option.id;
  }
  if (field.type === "person") return matchPerson((await listBoardPeople(db, boardId)).people, value).id;
  return value;
}
