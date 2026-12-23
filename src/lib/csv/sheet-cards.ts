// Somebody's spreadsheet as cards for a board there already is. The board's own columns, fields and
// people give the cells their meaning. As with a new board (sheet-plan.ts), the first plan is a guess
// for a person to correct, and what doesn't fit goes to the card's notes, so nothing is lost.

import type { ColumnType } from "@/lib/boards/column-types";
import type { BoardField, FieldValue } from "@/lib/boards/fields";
import { type CsvBoard, type ImportCard, matchHeadings } from "./board-csv";
import {
  canBe,
  commaColumns,
  fieldFor,
  fieldValue,
  guessStatuses,
  hasDays,
  isKnownStatus,
  likeTitles,
  readCards,
  readsDayFirst,
  type Sheet,
  type SheetCards,
  valuesIn,
} from "./sheet-plan";

/** What a board gives a file its meaning by, with the titles of the cards on it. */
export type SheetTarget = CsvBoard & { titles: string[] };

/** What a column of the file becomes: a part every card has, one of the board's fields, a line in the notes, or nothing. */
export type BoardRole =
  | "title"
  | "column"
  | "assignee"
  | "due"
  | "start"
  | "notes"
  | "labels"
  | "checklist"
  | "aside"
  | "skip"
  | `field:${string}`;

export type CardsPlan = {
  /** What each column becomes, in the file's order. */
  roles: BoardRole[];
  /** The board's column for each status, by the status in small letters. */
  statuses: Record<string, string>;
  /** The board's column for a row that says no status. */
  columnId: string;
  /** Whether 08/01 is 8 January. */
  dayFirst: boolean;
  /** Whether a row with no title is brought in as "No title". */
  keepUntitled: boolean;
  /** Whether a row is brought in when a card on the board has its title already. */
  keepRepeated: boolean;
};

const lower = (text: string) => text.toLowerCase();

/** Roles only one column of the file can have. */
export const takesOne = (role: BoardRole) => role !== "aside" && role !== "skip" && role !== "labels";

/** The first plan: each column by its heading, then by what is in it. */
export function guessCardsPlan(sheet: Sheet, board: SheetTarget, dayFirstHere = true): CardsPlan {
  const roles = sheet.headings.map((_, at) => leftOver(sheet, at));
  const free = new Set(roles.keys());
  const take = (at: number, role: BoardRole) => {
    roles[at] = role;
    free.delete(at);
  };

  const { builtIn, fields } = matchHeadings(sheet.headings, board.fields);
  for (const { at, field } of fields) take(at, `field:${field.id}`);
  for (const [part, at] of builtIn) {
    if ((part === "due" || part === "start") && !hasDays(sheet, at, 0.5)) continue;
    if (part === "column" && !canBe("column", valuesIn(sheet, at).length)) continue;
    take(at, part);
  }
  if (!roles.includes("column")) {
    const isStatus = (value: string) => isKnownStatus(value) || columnCalled(board, value) !== undefined;
    const at = [...free].find((i) => fieldFor(sheet, i) === "choice" && valuesIn(sheet, i).every(isStatus));
    if (at !== undefined) take(at, "column");
  }
  if (!roles.includes("title")) {
    const at = likeTitles(sheet, [...free]);
    if (at !== undefined) take(at, "title");
  }

  const statusAt = roles.indexOf("column");
  return {
    roles,
    statuses: statusAt < 0 ? {} : guessColumns(sheet, statusAt, board),
    columnId: firstOf(board, "todo").id,
    dayFirst: readsDayFirst(sheet) ?? dayFirstHere,
    keepUntitled: false,
    keepRepeated: false,
  };
}

/** The board's column for each status in the file: the one of that name, or the first of its kind. */
export function guessColumns(sheet: Sheet, at: number, board: SheetTarget): Record<string, string> {
  const types = guessStatuses(sheet, at);
  return Object.fromEntries(
    Object.entries(types).map(([status, type]) => [status, (columnCalled(board, status) ?? firstOf(board, type)).id]),
  );
}

/** What a column becomes when nothing on the board is called what it is: a line in the notes, if it says anything. */
export function leftOver(sheet: Sheet, at: number): BoardRole {
  // CommonBoard's own files end with the card's number and the day it was finished, which are the board's to give.
  if (/^(?:number|finished)$/i.test(sheet.headings[at])) return "skip";
  return fieldFor(sheet, at) === "skip" ? "skip" : "aside";
}

const columnCalled = (board: SheetTarget, name: string) => board.columns.find((column) => lower(column.name) === lower(name));

/** The board's first column of a kind, or its first to-do, or its first. */
function firstOf(board: SheetTarget, type: ColumnType): SheetTarget["columns"][number] {
  const first = (wanted: ColumnType) => board.columns.find((column) => column.type === wanted);
  return first(type) ?? first("todo") ?? board.columns[0];
}

/** The cards a plan makes of the file. Nothing is saved. */
export function cardsFromSheet(sheet: Sheet, plan: CardsPlan, board: SheetTarget): SheetCards<ImportCard & { columnId: string }> {
  const fields = plan.roles.map((role) => board.fields.find((field) => role === `field:${field.id}`));
  const commas = commaColumns(sheet);
  const there = { labels: board.labels.map((label) => label.name), titles: board.titles };
  const read = readCards<ImportCard>(sheet, plan, there, (card, at, cell) => {
    if (plan.roles[at] === "column") {
      card.columnId = plan.statuses[lower(cell)];
      return true;
    }
    if (plan.roles[at] === "assignee") {
      card.assigneeId = personCalled(board.people, cell);
      return card.assigneeId !== undefined;
    }
    const field = fields[at];
    if (!field) return true;
    const value = valueFor(field, cell, plan.dayFirst, commas[at], board.people);
    if (value === undefined) return false;
    if (value !== null) (card.fields ??= {})[field.id] = value;
    return true;
  });
  return { ...read, cards: read.cards.map((card) => ({ ...card, columnId: card.columnId ?? plan.columnId })) };
}

/** A cell as the value of one of the board's fields; null for an unticked box, undefined when it doesn't fit. */
function valueFor(
  field: BoardField,
  cell: string,
  dayFirst: boolean,
  commaDecimals: boolean,
  people: CsvBoard["people"],
): FieldValue | null | undefined {
  if (field.type === "person") return personCalled(people, cell);
  const value = fieldValue(field.type, cell, dayFirst, commaDecimals, field.options.map((option) => option.name));
  return field.type === "choice" ? field.options.find((option) => option.name === value)?.id : value;
}

/** The one person on the board with this email, or this name. Nobody when it could be two of them. */
function personCalled(people: CsvBoard["people"], called: string): string | undefined {
  const byEmail = people.filter((person) => lower(person.email) === lower(called));
  const found = byEmail.length > 0 ? byEmail : people.filter((person) => person.name && lower(person.name) === lower(called));
  return found.length === 1 ? found[0].id : undefined;
}
