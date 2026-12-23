// What each line of a card's history says, in plain words.

import { shortDay } from "@/lib/calendar/calendar";

export type HistoryEntry = {
  event: "created" | "moved" | "field_changed" | "archived" | "restored" | "move_undone" | "moved_board" | "focused";
  fromColumn: string | null;
  toColumn: string | null;
  field: string | null;
  /** A custom field's name, as it was then. */
  fieldName?: string | null;
  oldValue: string | null;
  newValue: string | null;
};

/** "Moved from To do to Doing", "Due Thu 10 Dec", "Focused for 25 min". */
export function historyText(entry: HistoryEntry): string {
  switch (entry.event) {
    case "created":
      return entry.toColumn ? `Added to ${entry.toColumn}` : "Added";
    case "moved":
      return `Moved from ${entry.fromColumn ?? "another column"} to ${entry.toColumn ?? "another column"}`;
    case "move_undone":
      return `Move undone: back in ${entry.toColumn ?? "its column"}`;
    case "moved_board":
      return `Moved here from ${entry.oldValue ?? "another board"}, to ${entry.toColumn ?? "another column"}`;
    case "archived":
      return "Archived";
    case "restored":
      return "Restored";
    case "focused":
      return `Focused for ${entry.newValue ?? "?"} min`;
    case "field_changed":
      return fieldText(entry);
  }
}

function fieldText({ field, fieldName, oldValue, newValue }: HistoryEntry): string {
  switch (field) {
    case "due_on":
      return newValue ? `Due ${shortDay(newValue)}` : "Due date taken off";
    case "start_on":
      return newValue ? `Starts ${shortDay(newValue)}` : "Start date taken off";
    case "assignee":
      return newValue ? `Assigned to ${newValue}` : "Assigned to nobody";
    case "custom":
      return newValue ? `${fieldName ?? "A field"}: ${newValue}` : `${fieldName ?? "A field"} cleared`;
    case "title":
      return oldValue ? `Renamed from “${oldValue}”` : "Renamed";
    default:
      return "Changed";
  }
}

/** "9 Dec, 14:05" for an instant, in `timeZone`. */
export function historyWhen(instant: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
  }).formatToParts(new Date(instant));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("day")} ${part("month")}, ${part("hour")}:${part("minute")}`;
}
