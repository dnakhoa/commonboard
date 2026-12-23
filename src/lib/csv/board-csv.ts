// A board as a spreadsheet: one row a card, and the first row names the columns. What is written here
// reads back into the same cards (sheet-cards.ts).

import type { BoardColour } from "@/lib/boards/colours";
import type { ColumnType } from "@/lib/boards/column-types";
import { type BoardField, type FieldValue, type FieldValues, fieldValueText } from "@/lib/boards/fields";
import { toCsv } from "./csv";

/** The most cards one file can bring in. */
export const MAX_IMPORT_CARDS = 500;

type Named = { id: string; name: string };

/** What a board gives a cell its meaning by. */
export type CsvBoard = {
  /** Left to right. */
  columns: (Named & { type: ColumnType })[];
  labels: (Named & { colour: BoardColour })[];
  fields: BoardField[];
  /** The people on the board. */
  people: { id: string; name: string | null; email: string }[];
};

export type CsvCard = {
  number: number;
  title: string;
  columnId: string;
  notes: string;
  assigneeId: string | null;
  startOn: string | null;
  dueOn: string | null;
  /** The day it entered a done column, or null. */
  finishedOn: string | null;
  labelIds: string[];
  checklist: { text: string; done: boolean }[];
  fields: FieldValues;
};

/** A card to make. Only its title is needed. */
export type ImportCard = {
  title: string;
  notes?: string;
  /** Left out for the board's first to-do column. */
  columnId?: string;
  startOn?: string;
  dueOn?: string;
  assigneeId?: string;
  /** By name. A label the board doesn't have yet is made. */
  labels?: string[];
  checklist?: { text: string; done: boolean }[];
  fields?: Record<string, FieldValue>;
};

const BUILT_IN = ["title", "column", "notes", "assignee", "start", "due", "labels", "checklist"] as const;
export type BuiltIn = (typeof BUILT_IN)[number];

const HEADINGS: Record<BuiltIn, string> = {
  title: "Title",
  column: "Column",
  notes: "Notes",
  assignee: "Assignee",
  start: "Start",
  due: "Due",
  labels: "Labels",
  checklist: "Checklist",
};

/** What other tools call the same things. */
const ALSO_CALLED: Record<BuiltIn, string[]> = {
  title: ["name", "card", "card name", "task", "task name", "summary", "item", "subject", "action", "what"],
  column: ["status", "list", "list name", "stage", "state"],
  notes: ["description", "card description", "details", "remarks", "comments", "comment"],
  assignee: ["assigned to", "owner"],
  start: ["start date", "starts", "start on"],
  due: ["due date", "due on", "deadline", "due by", "needed by", "finish by", "end date", "target date", "date", "when", "by when"],
  labels: ["label", "tags", "tag"],
  checklist: ["subtasks"],
};

/** Which of a card's own parts a heading names, whatever tool the file came from. */
export function builtInCalled(heading: string): BuiltIn | undefined {
  return BUILT_IN.find((one) => [HEADINGS[one], ...ALSO_CALLED[one]].some((name) => same(name, heading)));
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A person's name, or their email when they have no name or share it with someone on the board. */
function personText(people: CsvBoard["people"], id: string): string | undefined {
  const person = people.find((one) => one.id === id);
  if (!person) return undefined;
  const name = person.name;
  if (!name || people.some((one) => one.id !== id && one.name && same(one.name, name))) return person.email;
  return name;
}

/** The board as a CSV file: its cards in the order given, with its custom fields after the rest. */
export function boardToCsv(board: CsvBoard, cards: readonly CsvCard[]): string {
  const nameOf = (list: Named[], id: string) => list.find((one) => one.id === id)?.name ?? "";
  const rows = cards.map((card) => [
    card.title,
    nameOf(board.columns, card.columnId),
    card.notes,
    (card.assigneeId && personText(board.people, card.assigneeId)) || "",
    card.startOn ?? "",
    card.dueOn ?? "",
    card.labelIds.map((id) => listItem(nameOf(board.labels, id))).join(", "),
    card.checklist.map((item) => `[${item.done ? "x" : " "}] ${item.text}`).join("\n"),
    ...board.fields.map(
      (field) => fieldValueText(field, card.fields[field.id], (id) => personText(board.people, id)) ?? "",
    ),
    String(card.number),
    card.finishedOn ?? "",
  ]);
  // The two a file can't set come last, so a custom field of the same name is read before them.
  const headings = [...BUILT_IN.map((one) => HEADINGS[one]), ...board.fields.map((field) => field.name)];
  return toCsv([[...headings, "Number", "Finished"], ...rows]);
}

/** One name in a comma-separated list, in quotes when it holds a comma or a quote itself. */
function listItem(name: string): string {
  return /[",]/.test(name) ? `"${name.replaceAll('"', '""')}"` : name;
}

type Headings = {
  /** Where each of the card's own parts is in a row. */
  builtIn: Map<BuiltIn, number>;
  fields: { at: number; field: BoardField }[];
};

/**
 * Which headings name something on a board, ignoring case: this file's own names first, then the
 * board's custom fields, then what other tools call the same things.
 */
export function matchHeadings(headings: string[], boardFields: BoardField[]): Headings {
  const builtIn = new Map<BuiltIn, number>();
  const fields: Headings["fields"] = [];
  const taken = new Set<number>();
  const find = (names: string[]) =>
    headings.findIndex((heading, at) => !taken.has(at) && names.some((name) => same(name, heading)));
  const take = (names: string[], found: (at: number) => void) => {
    const at = find(names);
    if (at < 0) return;
    taken.add(at);
    found(at);
  };

  for (const one of BUILT_IN) take([HEADINGS[one]], (at) => builtIn.set(one, at));
  for (const field of boardFields) take([field.name], (at) => fields.push({ at, field }));
  for (const one of BUILT_IN) {
    if (!builtIn.has(one)) take(ALSO_CALLED[one], (at) => builtIn.set(one, at));
  }
  return { builtIn, fields };
}

/** Names split by commas or line breaks, each once, ignoring case. A name in quotes may hold commas. */
export function readList(typed: string): string[] {
  const seen = new Map<string, string>();
  for (const [, quoted, plain] of typed.matchAll(/\s*(?:"((?:[^"]|"")*)"\s*(?=[,\r\n]|$)|([^,\r\n]*))(?:[,\r\n]|$)/g)) {
    const name = (quoted?.replaceAll('""', '"') ?? plain).trim();
    if (name !== "" && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
  }
  return [...seen.values()];
}

/** One item a line: "[x] Done", "[ ] Not done", or just its text. */
export function readChecklist(typed: string): { text: string; done: boolean }[] {
  return typed
    .split(/\r\n|\r|\n/)
    .map((line) => {
      const [, mark, text] = /^\s*(?:[-*]\s+)?\[([ xX]?)\]\s*(.*)$/.exec(line) ?? [];
      return { text: (text ?? line).trim(), done: (mark ?? "").toLowerCase() === "x" };
    })
    .filter((item) => item.text !== "");
}

export const TICKED = ["yes", "true", "x", "1", "✓", "✔"];
export const UNTICKED = ["no", "false", "0"];
