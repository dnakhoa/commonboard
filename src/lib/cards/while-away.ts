// What others did on a board since someone was last there, cut down to what is worth telling.

import { type Actor, type HistoryEntry, historyLine } from "@/lib/cards/history-text";

export type AwayEntry = HistoryEntry & Actor & { at: string };

/** A card others changed: what happened to it, oldest first, and who wrote each new comment on it. */
export type AwayCard = {
  id: string;
  title: string;
  isArchived: boolean;
  entries: AwayEntry[];
  commenters: (string | null)[];
};

/** What a later entry can stand in for: a move a move, a new due day an older one. */
function subject(entry: AwayEntry): string {
  switch (entry.event) {
    case "moved":
    case "move_undone":
      return "column";
    case "archived":
    case "restored":
      return "archive";
    case "field_changed":
      return `field ${entry.field} ${entry.fieldName ?? ""}`;
    default:
      return entry.event;
  }
}

/**
 * The entries with each person's second thoughts folded in: a card Tom moved twice moved once, from
 * where it was to where it is, and one he moved and put back didn't move. What two people did one
 * after the other stays as two entries, each with its own name.
 */
export function netChanges(entries: AwayEntry[]): AwayEntry[] {
  const net: (AwayEntry | null)[] = [];
  const latest = new Map<string, number>();
  for (const entry of entries) {
    const about = subject(entry);
    const at = latest.get(about);
    const before = at === undefined ? null : net[at];
    if (at === undefined || !before || before.actorId !== entry.actorId || before.appName !== entry.appName) {
      latest.set(about, net.push(entry) - 1);
      continue;
    }
    net[at] = null;
    if (about === "archive") {
      // Archived and brought back, or the other way round, is as it was.
      if (before.event === entry.event) latest.set(about, net.push(entry) - 1);
      continue;
    }
    const both: AwayEntry = { ...entry, fromColumn: before.fromColumn, oldValue: before.oldValue };
    if (about === "column") both.event = "moved";
    const isBack = about === "column" ? both.fromColumn === both.toColumn : both.oldValue === both.newValue;
    if (!isBack) latest.set(about, net.push(both) - 1);
  }
  return net.filter((entry) => entry !== null);
}

/** What happened to a card whose entries are net already, a line for each: "Tom moved this from Doing to Done", "Ines wrote 2 comments". */
export function awayLines(
  card: AwayCard,
  nameOf: (personId: string) => string | null,
  fullName?: (personId: string) => string | null,
): string[] {
  const lines = card.entries.map((entry) => historyLine(entry, nameOf, fullName));
  if (card.commenters.length > 0) {
    const names = [...new Set(card.commenters.map((id) => (id && nameOf(id)) || "Someone"))];
    const who = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    lines.push(`${who} wrote ${card.commenters.length === 1 ? "a comment" : `${card.commenters.length} comments`}`);
  }
  return lines;
}
