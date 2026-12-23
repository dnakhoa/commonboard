// A board as a spreadsheet, and a spreadsheet as cards. One row is one card; the first row names the
// columns. What is written here reads back into the same cards.

import { type BoardField, type FieldValue, type FieldValues, fieldValueText } from "@/lib/boards/fields";
import { isDay } from "@/lib/calendar/calendar";
import { parseCsv, toCsv, unguardFormula } from "./csv";

/** The most cards one file can bring in. */
export const MAX_IMPORT_CARDS = 500;

type Named = { id: string; name: string };

/** What a board gives a cell its meaning by. */
export type CsvBoard = {
  /** Left to right. */
  columns: Named[];
  labels: Named[];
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

export type CsvProblem = {
  /** The row in the file, counting the headings as 1; null for a problem with the whole file. */
  row: number | null;
  /** Written for the person who picked the file. */
  message: string;
};

export type ReadCards = {
  /** One for each row that could be read, in order. */
  cards: ImportCard[];
  /** What has to be put right first. Rows with a problem aren't in `cards`. */
  problems: CsvProblem[];
  /** The headings that mean nothing to this board, whose cells are left out. */
  ignored: string[];
};

/**
 * Reads a CSV file as cards for `board`. Headings are matched ignoring case: this file's own names
 * first, then the board's custom fields, then what other tools call the same things. A column,
 * option or person that isn't on the board is a problem, not a guess, since it would put the card
 * somewhere nobody chose. Nothing is saved.
 */
export function readCardsCsv(text: string, board: CsvBoard): ReadCards {
  let rows: string[][];
  try {
    rows = parseCsv(text).map((row) => row.map((cell) => unguardFormula(cell).trim()));
  } catch (error) {
    return { cards: [], problems: [{ row: null, message: (error as Error).message }], ignored: [] };
  }
  const [headings = [], ...rest] = rows;
  const { builtIn, fields, ignored } = matchHeadings(headings, board.fields);
  const titleAt = builtIn.get("title");
  if (titleAt === undefined) {
    const message = "The first row needs a heading called Title.";
    return { cards: [], problems: [{ row: null, message }], ignored };
  }

  const cards: ImportCard[] = [];
  const problems: CsvProblem[] = [];
  rest.forEach((cells, index) => {
    if (cells.every((cell) => cell === "")) return;
    const row = index + 2;
    const wrong: string[] = [];
    const card = readCard(cells, builtIn, fields, board, (message) => wrong.push(message));
    if (wrong.length === 0) cards.push(card);
    problems.push(...wrong.map((message) => ({ row, message })));
  });
  if (cards.length > MAX_IMPORT_CARDS) {
    problems.unshift({ row: null, message: `Bring in up to ${MAX_IMPORT_CARDS} cards at a time.` });
  }
  if (cards.length === 0 && problems.length === 0) {
    problems.push({ row: null, message: "There are no cards in this file." });
  }
  return { cards, problems, ignored };
}

type Headings = {
  /** Where each of the card's own cells is in a row. */
  builtIn: Map<BuiltIn, number>;
  fields: { at: number; field: BoardField }[];
  ignored: string[];
};

function matchHeadings(headings: string[], boardFields: BoardField[]): Headings {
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
  const ignored = headings.filter((heading, at) => heading !== "" && !taken.has(at));
  return { builtIn, fields, ignored };
}

function readCard(
  cells: string[],
  builtIn: Headings["builtIn"],
  fields: Headings["fields"],
  board: CsvBoard,
  wrong: (message: string) => void,
): ImportCard {
  const cell = (one: BuiltIn) => cells[builtIn.get(one) ?? -1] ?? "";

  const title = cell("title").replace(/\s+/g, " ");
  if (title === "") wrong("The card has no title.");
  if ([...title].length > 200) wrong("Keep a card's title to 200 characters.");
  const card: ImportCard = { title };

  if (cell("notes")) card.notes = cell("notes");
  if (cell("column")) {
    const column = board.columns.find((one) => same(one.name, cell("column")));
    if (column) card.columnId = column.id;
    else wrong(`This board has no column called "${cell("column")}".`);
  }
  if (cell("assignee")) card.assigneeId = readPerson(cell("assignee"), board.people, wrong);
  if (cell("start")) card.startOn = readDay("Start", cell("start"), wrong);
  if (cell("due")) card.dueOn = readDay("Due", cell("due"), wrong);
  if (cell("labels")) card.labels = readList(cell("labels"));
  if (cell("checklist")) card.checklist = readChecklist(cell("checklist"));

  const values: Record<string, FieldValue> = {};
  for (const { at, field } of fields) {
    const value = cells[at] ? readField(field, cells[at], board.people, wrong) : undefined;
    if (value !== undefined) values[field.id] = value;
  }
  if (Object.keys(values).length > 0) card.fields = values;
  return card;
}

function readDay(heading: string, typed: string, wrong: (message: string) => void): string | undefined {
  if (isDay(typed)) return typed;
  wrong(`${heading} takes a day like 2026-12-24, not "${typed}".`);
  return undefined;
}

function readPerson(
  typed: string,
  people: CsvBoard["people"],
  wrong: (message: string) => void,
): string | undefined {
  const byEmail = people.filter((person) => same(person.email, typed));
  const found = byEmail.length > 0 ? byEmail : people.filter((person) => person.name && same(person.name, typed));
  if (found.length === 1) return found[0].id;
  wrong(
    found.length === 0
      ? `Nobody on this board is called "${typed}".`
      : `More than one person here is called "${typed}". Use their email.`,
  );
  return undefined;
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

function readField(
  field: BoardField,
  typed: string,
  people: CsvBoard["people"],
  wrong: (message: string) => void,
): FieldValue | undefined {
  switch (field.type) {
    case "text":
      return typed;
    case "number": {
      // 1,234.5 is how spreadsheets show a thousand and something.
      const clean = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(typed) ? typed.replaceAll(",", "") : typed;
      if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(clean)) return Number(clean);
      wrong(`"${field.name}" takes a number, not "${typed}".`);
      return undefined;
    }
    case "date":
      return readDay(`"${field.name}"`, typed, wrong);
    case "choice": {
      const option = field.options.find((one) => same(one.name, typed));
      if (!option) wrong(`"${field.name}" has no option called "${typed}".`);
      return option?.id;
    }
    case "person":
      return readPerson(typed, people, wrong);
    case "link":
      if (/^https?:\/\/\S+$/.test(typed)) return typed;
      wrong(`"${field.name}" takes a web link, not "${typed}".`);
      return undefined;
    case "checkbox":
      if (TICKED.includes(typed.toLowerCase())) return true;
      if (!UNTICKED.includes(typed.toLowerCase())) wrong(`"${field.name}" takes Yes or No, not "${typed}".`);
      return undefined;
  }
}
