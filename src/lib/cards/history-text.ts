// What each line of a card's history says, in plain words.

import { shortDay } from "@/lib/calendar/calendar";
import { formatEstimate } from "@/lib/home/estimates";

export type HistoryEntry = {
  event:
    | "created"
    | "moved"
    | "field_changed"
    | "archived"
    | "restored"
    | "move_undone"
    | "moved_board"
    | "focused"
    /** A repeating card back in its column because its day came: nobody's doing. */
    | "came_back";
  fromColumn: string | null;
  toColumn: string | null;
  field: string | null;
  /** A custom field's name, as it was then. */
  fieldName?: string | null;
  oldValue: string | null;
  newValue: string | null;
};

/** Whether an event is told without a name: time spent isn't anybody's news, and coming back is nobody's act. */
export function isNobodysDoing(event: HistoryEntry["event"]): boolean {
  return event === "focused" || event === "came_back";
}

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
    case "came_back":
      return `Came back to ${entry.toColumn ?? "its column"}`;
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
    case "estimate":
      return newValue ? `Estimate ${formatEstimate(Number(newValue))}` : "Estimate taken off";
    case "assignee":
      return newValue ? `Assigned to ${newValue}` : "Assigned to nobody";
    case "custom":
      return newValue ? `${fieldName ?? "A field"}: ${newValue}` : `${fieldName ?? "A field"} cleared${was(oldValue)}`;
    case "title":
      return oldValue ? `Renamed from “${oldValue}”` : "Renamed";
    default:
      return "Changed";
  }
}

export type Actor = { actorId: string | null; appName: string | null };

/**
 * A history line with who did it: "Tom moved this from To do to Doing", or "Claude moved this ...,
 * for you" when an app did it for them. `whoIs` gives what to call someone ("You", "Tom"), or null
 * for a person who has come off the board. Time spent on a card is said without a name: nothing
 * here measures a person. `fullName` tells when the card was given to the one who gave it.
 */
export function historyLine(
  entry: HistoryEntry & Actor,
  whoIs: (personId: string) => string | null,
  fullName: (personId: string) => string | null = () => null,
): string {
  if (isNobodysDoing(entry.event)) return historyText(entry);
  const person = (entry.actorId && whoIs(entry.actorId)) || "Someone";
  if (entry.field === "assignee" && entry.actorId && !entry.appName) {
    const self = fullName(entry.actorId);
    if (self && self === (entry.newValue ?? entry.oldValue)) return `${person} ${entry.newValue ? "took this on" : "came off this"}`;
  }
  if (!entry.appName) return `${person} ${didText(entry)}`;
  return `${entry.appName} ${didText(entry)}, for ${person === "You" ? "you" : person === "Someone" ? "someone" : person}`;
}

function didText(entry: HistoryEntry): string {
  switch (entry.event) {
    case "created":
      return entry.toColumn ? `added this to ${entry.toColumn}` : "added this";
    case "moved":
      return `moved this from ${entry.fromColumn ?? "another column"} to ${entry.toColumn ?? "another column"}`;
    case "move_undone":
      return `undid a move: back in ${entry.toColumn ?? "its column"}`;
    case "moved_board":
      return `moved this here from ${entry.oldValue ?? "another board"}, to ${entry.toColumn ?? "another column"}`;
    case "archived":
      return "archived this";
    case "restored":
      return "brought this back";
    case "focused":
      return `focused for ${entry.newValue ?? "?"} min`;
    case "came_back":
      return `came back to ${entry.toColumn ?? "its column"}`;
    case "field_changed":
      return changedText(entry);
  }
}

function changedText({ field, fieldName, oldValue, newValue }: HistoryEntry): string {
  switch (field) {
    case "due_on":
      return newValue ? `set it due ${shortDay(newValue)}` : "took the due date off";
    case "start_on":
      return newValue ? `set it to start ${shortDay(newValue)}` : "took the start date off";
    case "estimate":
      return newValue ? `set the estimate to ${formatEstimate(Number(newValue))}` : "took the estimate off";
    case "assignee":
      return newValue ? `gave this to ${newValue}` : oldValue ? `took this off ${oldValue}` : "gave this to nobody";
    case "custom":
      return newValue ? `set ${fieldName ?? "a field"} to ${newValue}` : `cleared ${fieldName ?? "a field"}${was(oldValue)}`;
    case "title":
      return oldValue ? `renamed this from “${oldValue}”` : "renamed this";
    default:
      return "changed this";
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

/** What a cleared field said, so clearing it, or moving to a board without it, loses nothing. */
function was(oldValue: string | null): string {
  return oldValue ? `, which said ${oldValue}` : "";
}
