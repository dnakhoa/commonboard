// The five column types: what a card in the column means, whatever the column is called.

import type { Database } from "@/lib/supabase/database.types";

export type ColumnType = Database["public"]["Enums"]["column_type"];

export const COLUMN_TYPES: Record<ColumnType, { label: string; accent: string }> = {
  todo: { label: "To do", accent: "var(--color-type-todo)" },
  doing: { label: "Doing", accent: "var(--color-type-doing)" },
  waiting: { label: "Waiting", accent: "var(--color-type-waiting)" },
  done: { label: "Done", accent: "var(--color-type-done)" },
  set_aside: { label: "Set aside", accent: "var(--color-type-set-aside)" },
};

/** From not started to put away: the order work goes through them. */
export const COLUMN_TYPE_ORDER = Object.keys(COLUMN_TYPES) as ColumnType[];

/** A card's state, which only its column's type decides. */
export type CardState = "open" | "done" | "set_aside";

export function cardState(type: ColumnType): CardState {
  return type === "done" || type === "set_aside" ? type : "open";
}

/** "Type: …" under a column's name, or null when the name already says the type. */
export function columnTypeNote(column: { name: string; type: ColumnType }): string | null {
  const { label } = COLUMN_TYPES[column.type];
  return column.name.toLowerCase() === label.toLowerCase() ? null : `Type: ${label}`;
}

/** What a card in a column of each type means, shown when a column is edited. */
export const COLUMN_TYPE_HELP: Record<ColumnType, string> = {
  todo: "Not started yet.",
  doing: "Being worked on. Shows on Home under Doing now.",
  waiting: "Stuck on someone or something else.",
  done: "Finished. A card that lands here gets a done date.",
  set_aside: "Parked or dropped. Kept, but out of the way.",
};
