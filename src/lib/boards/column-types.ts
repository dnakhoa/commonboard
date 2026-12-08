// The five column types: what a card in the column means, whatever the column is called.

import type { Database } from "@/lib/supabase/database.types";

export type ColumnType = Database["public"]["Enums"]["column_type"];

export const COLUMN_TYPES: Record<ColumnType, { label: string; accent: string }> = {
  todo: { label: "To do", accent: "#94A3B8" },
  doing: { label: "Doing", accent: "#4353D9" },
  waiting: { label: "Waiting", accent: "#E8A33D" },
  done: { label: "Done", accent: "#22A06B" },
  set_aside: { label: "Set aside", accent: "#C4C4C0" },
};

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
