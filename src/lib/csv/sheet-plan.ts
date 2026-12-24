// Somebody's spreadsheet as a new board. A file is rows of text; a plan says what each of its columns
// becomes; the plan and the rows make the board. The first plan is a guess, for a person to correct.

import { COLUMN_TYPE_ORDER, type ColumnType } from "@/lib/boards/column-types";
import type { FieldType, FieldValue } from "@/lib/boards/fields";
import { freeName } from "@/lib/boards/free-name";
import { builtInCalled, MAX_IMPORT_CARDS, readChecklist, readList, TICKED, UNTICKED } from "./board-csv";
import { dayOrder, isBlankCell, isCode, momentIn, readDayText, readNumberText, usesCommaDecimals } from "./sheet-values";

/** The new fields a column can become. A person needs somebody on the board, and a new one has only you. */
export type SheetFieldType = Exclude<FieldType, "person">;

/** What a column of the file becomes: a part every card has, a new field, or nothing. */
export type Role = "title" | "column" | "due" | "start" | "notes" | "labels" | "checklist" | SheetFieldType | "skip";

/** Parts a card has one of, so one column of the file at most. */
export const ONE_ONLY: readonly Role[] = ["title", "column", "due", "start", "notes", "checklist"];

const FIELD_ROLES: readonly Role[] = ["text", "number", "date", "choice", "link", "checkbox"];
const isField = (role: Role): role is SheetFieldType => FIELD_ROLES.includes(role);

export type SheetRow = {
  /** The row's number in the file, as a spreadsheet counts them. */
  number: number;
  cells: string[];
};

export type Sheet = { headings: string[]; rows: SheetRow[] };

export type SheetPlan = {
  /** What each column becomes, in the file's order. */
  roles: Role[];
  /** What each status means, by its name in small letters. */
  statuses: Record<string, ColumnType>;
  /** Whether 08/01 is 8 January. */
  dayFirst: boolean;
  /** Whether a row with no title is brought in as "No title". */
  keepUntitled: boolean;
};

export type SheetCard = {
  title: string;
  notes?: string;
  /** Which of the board's columns, counting from 0; left out for the first to-do. */
  column?: number;
  startOn?: string;
  dueOn?: string;
  labels?: string[];
  checklist?: { text: string; done: boolean }[];
  /** By the field's place in the board's fields. A choice is its option's name. */
  fields?: Record<string, FieldValue>;
};

/** What the rows of a file came to. */
export type SheetCards<Card> = {
  cards: Card[];
  /** The cells that didn't fit what their column became. Each is in its card's notes instead. */
  inNotes: { row: number; heading: string; text: string }[];
  /** The rows with no title. */
  untitled: number[];
  /** The rows whose title a card on the board has already. */
  repeated: number[];
  /** How many rows are past the most one file can bring in. */
  left: number;
};

export type SheetBoard = SheetCards<SheetCard> & {
  columns: { name: string; type: ColumnType }[];
  fields: { name: string; type: SheetFieldType; options: string[] }[];
};

const MOST = { columns: 20, fields: 20, options: 50, labels: 50, items: 50, name: 40, title: 200, text: 500, notes: 20_000, decimals: 6 };

const lower = (text: string) => text.toLowerCase();
const short = (text: string, most: number) => ([...text].length > most ? `${[...text].slice(0, most - 1).join("").trimEnd()}…` : text);

/**
 * Finds the headings and the rows under them. Files often start with a title or an empty row, so the
 * headings are the first row that is about as wide as the rest. Null when there is nothing to read.
 * Moments in it are read as the clocks in `timeZone` had them.
 */
export function readSheet(rows: readonly (readonly string[])[], timeZone = "UTC"): Sheet | null {
  const clean = rows.map((row) => row.map((cell) => momentIn(cell.trim(), timeZone)));
  const filled = clean.map((row) => row.filter((cell) => cell !== "").length);
  const widest = Math.max(0, ...filled.slice(0, 50));
  const at = filled.findIndex((count) => count > 0 && count >= widest * 0.6);
  if (at < 0) return null;
  const under = clean
    .slice(at + 1)
    .map((cells, i) => ({ number: at + i + 2, cells }))
    .filter(({ cells }) => cells.some((cell) => cell !== ""));
  if (under.length === 0) return null;
  const width = Math.max(clean[at].length, ...under.map(({ cells }) => cells.length));
  const kept = Array.from({ length: width }, (_, i) => i).filter(
    (i) => clean[at][i] || under.some(({ cells }) => cells[i]),
  );
  return {
    headings: kept.map((i) => clean[at][i] || `Column ${letterOf(i)}`),
    rows: under.map(({ number, cells }) => ({ number, cells: kept.map((i) => cells[i] ?? "") })),
  };
}

/** A spreadsheet's own name for its nth column: 0 is A, 27 is AB. */
function letterOf(at: number): string {
  return (at >= 26 ? letterOf(Math.floor(at / 26) - 1) : "") + String.fromCharCode(65 + (at % 26));
}

/** The different things a column says, ignoring case, in the order they first appear. */
export function valuesIn(sheet: Sheet, at: number): string[] {
  const seen = new Map<string, string>();
  for (const { cells } of sheet.rows) {
    if (!isBlankCell(cells[at]) && !seen.has(lower(cells[at]))) seen.set(lower(cells[at]), cells[at]);
  }
  return [...seen.values()];
}

/** The most a column can say and still be the board's columns, or a choice. */
export function canBe(role: Role, values: number): boolean {
  if (role === "column") return values <= MOST.columns;
  if (role === "choice") return values <= MOST.options;
  return true;
}

/** Whether a day in the file could be read two ways, with nothing else in the file to settle it. */
export function askDayOrder(sheet: Sheet): string | null {
  return dayOrder(sheet.rows.flatMap(({ cells }) => cells)).example;
}

/** Whether the file writes the day before the month; null when nothing in it says. */
export function readsDayFirst(sheet: Sheet): boolean | null {
  return dayOrder(sheet.rows.flatMap(({ cells }) => cells)).dayFirst;
}

/** The first plan: what each column looks like, from its heading and what is in it. */
export function guessPlan(sheet: Sheet, dayFirstHere = true): SheetPlan {
  const dayFirst = readsDayFirst(sheet) ?? dayFirstHere;
  const looks = sheet.headings.map((_, at) => fieldFor(sheet, at));
  const roles: Role[] = sheet.headings.map(() => "skip");
  const free = new Set(roles.keys());
  const take = (at: number, role: Role) => {
    roles[at] = role;
    free.delete(at);
  };

  // Headings first: they are what the file's owner calls things.
  sheet.headings.forEach((heading, at) => {
    const named = builtInCalled(heading);
    if (!named || named === "assignee") return;
    if (named !== "labels" && roles.includes(named)) return;
    if ((named === "due" || named === "start") && !hasDays(sheet, at, 0.5)) return;
    if (named === "column" && !canBe("column", valuesIn(sheet, at).length)) return;
    take(at, named);
  });
  // Then what is in them, for a file that calls them something else.
  if (!roles.includes("column")) {
    const at = [...free].find((i) => looks[i] === "choice" && valuesIn(sheet, i).every(isKnownStatus));
    if (at !== undefined) take(at, "column");
  }
  if (!roles.includes("title")) {
    const at = likeTitles(sheet, [...free]);
    if (at !== undefined) take(at, "title");
  }
  let fields = 0;
  for (const at of free) {
    if (looks[at] !== "skip" && fields < MOST.fields) {
      roles[at] = looks[at];
      fields++;
    }
  }

  const statusAt = roles.indexOf("column");
  return { roles, statuses: statusAt < 0 ? {} : guessStatuses(sheet, statusAt), dayFirst, keepUntitled: false };
}

/** Which of the columns `among` reads most like titles: words, and hardly any of them twice. */
export function likeTitles(sheet: Sheet, among: number[]): number | undefined {
  const words = among.filter((at) => ["text", "choice"].includes(fieldFor(sheet, at)));
  const most = Math.max(0, ...words.map((at) => valuesIn(sheet, at).length));
  return words.find((at) => valuesIn(sheet, at).length >= most * 0.9) ?? among[0];
}

/** What each thing a column says would mean as a board's column. */
export function guessStatuses(sheet: Sheet, at: number): Record<string, ColumnType> {
  return Object.fromEntries(valuesIn(sheet, at).map((status) => [lower(status), statusType(status) ?? "todo"]));
}

// Tried in this order: "not started" isn't started, and "waiting to be approved" isn't approved.
const STATUS_WORDS: [ColumnType, RegExp][] = [
  ["set_aside", /cancel|won['’]?t|not doing|parked|drop+ed|abandon|on ice|some ?day|shelved|rejected|declined|^idea/i],
  ["todo", /^not |^un|incomplete|to[ -]?do|to be |^new$|^open$|backlog|planned|^next|ready to|upcoming/i],
  ["waiting", /wait|on hold|^hold|held|block|pending|review|stuck|^with /i],
  ["done", /done|complete|closed|finish|shipped|paid|resolved|approved|signed|delivered|^ok$/i],
  ["doing", /progress|doing|started|active|ongoing|current|working|in hand|under ?way/i],
];

const statusType = (status: string) => STATUS_WORDS.find(([, words]) => words.test(status))?.[0];
export const isKnownStatus = (status: string) => statusType(status) !== undefined;

/** Whether at least `share` of what a column says are days, whichever way round. */
export function hasDays(sheet: Sheet, at: number, share: number): boolean {
  const cells = sheet.rows.map((row) => row.cells[at]).filter((cell) => !isBlankCell(cell));
  const days = cells.filter((cell) => readDayText(cell, true) ?? readDayText(cell, false));
  return days.length > 0 && days.length >= cells.length * share;
}

/** The field a column would make, going by what is in it. "skip" for one that says nothing useful. */
export function fieldFor(sheet: Sheet, at: number): SheetFieldType | "skip" {
  const heading = sheet.headings[at];
  const cells = sheet.rows.map((row) => row.cells[at]).filter((cell) => !isBlankCell(cell));
  if (cells.length === 0) return "skip";
  if (/^(?:id|no\.?|#|row|number)$|^(?:last )?(?:edited|modified|updated|created)(?: (?:by|on|at|time|date))?$/i.test(heading)) return "skip";
  const most = (fits: (cell: string) => boolean) => cells.filter(fits).length >= cells.length * 0.8;
  if (hasDays(sheet, at, 0.8)) return "date";
  const commas = usesCommaDecimals(cells);
  // One phone number or postcode that starts with 0 says what the whole column is.
  if (!cells.some(isCode) && most((cell) => readNumberText(cell, commas) !== null)) return "number";
  if (most((cell) => /^https?:\/\/\S+$/i.test(cell))) return "link";
  if (cells.every((cell) => TICKED.includes(lower(cell)) || UNTICKED.includes(lower(cell)))) return "checkbox";
  const values = valuesIn(sheet, at);
  const few = values.length <= 12 && values.every((value) => [...value].length <= MOST.name);
  return few && cells.length >= values.length * 1.5 ? "choice" : "text";
}

/** The board a plan makes of the file. Nothing is saved. */
export function boardFromSheet(sheet: Sheet, plan: SheetPlan): SheetBoard {
  const at = (role: Role) => plan.roles.indexOf(role);
  const statuses = at("column") < 0 ? [] : valuesIn(sheet, at("column"));
  const columns = columnsFor(sheet, plan, statuses);

  const fields: SheetBoard["fields"] = [];
  const fieldAt = new Map<number, number>();
  plan.roles.forEach((role, i) => {
    if (!isField(role)) return;
    fieldAt.set(i, fields.length);
    const name = freeName(short(sheet.headings[i], MOST.name - 3), fields.map((field) => field.name));
    const options = role === "choice" ? valuesIn(sheet, i).filter((option) => [...option].length <= MOST.name) : [];
    fields.push({ name, type: role, options: options.slice(0, MOST.options) });
  });

  const commas = commaColumns(sheet);
  const cards = readCards<SheetCard>(sheet, plan, { labels: [], titles: [] }, (card, i, cell) => {
    const role = plan.roles[i];
    if (role === "column") {
      card.column = columns.findIndex((column) => column.status === lower(cell));
      return true;
    }
    if (!isField(role)) return true;
    const place = fieldAt.get(i)!;
    const value = fieldValue(role, cell, plan.dayFirst, commas[i], fields[place].options);
    if (value === undefined) return false;
    if (value !== null) (card.fields ??= {})[place] = value;
    return true;
  });
  return { columns: columns.map(({ name, type }) => ({ name, type })), fields, ...cards };
}

/** Whether each column of the file writes 1.234,50 for a thousand and something. */
export function commaColumns(sheet: Sheet): boolean[] {
  return sheet.headings.map((_, i) => usesCommaDecimals(sheet.rows.map((row) => row.cells[i])));
}

/**
 * The file's rows as cards. The parts every card has are read here; `put` gives a cell of any other
 * column its place on the card, and says false when it doesn't fit there, which sends it to the
 * card's notes. `there` is what the board has already: its labels, and the titles of its cards.
 */
export function readCards<Card extends Pick<SheetCard, "title" | "notes" | "startOn" | "dueOn" | "labels" | "checklist">>(
  sheet: Sheet,
  plan: { roles: readonly string[]; dayFirst: boolean; keepUntitled: boolean; keepRepeated?: boolean },
  there: { labels: readonly string[]; titles: readonly string[] },
  put: (card: Card, at: number, cell: string) => boolean,
): SheetCards<Card> {
  const read: SheetCards<Card> = { cards: [], inNotes: [], untitled: [], repeated: [], left: 0 };
  const titleAt = plan.roles.indexOf("title");
  const labels = new Set(there.labels.map(lower));
  const titles = new Set(there.titles.map(lower));

  for (const row of sheet.rows) {
    const title = titleAt < 0 ? "" : row.cells[titleAt].replace(/\s+/g, " ");
    if (title === "") {
      read.untitled.push(row.number);
      if (!plan.keepUntitled) continue;
    } else if (titles.has(lower(short(title, MOST.title)))) {
      read.repeated.push(row.number);
      if (!plan.keepRepeated) continue;
    }
    if (read.cards.length === MAX_IMPORT_CARDS) {
      read.left++;
      continue;
    }

    const card = { title: short(title || "No title", MOST.title) } as Card;
    const notes: string[] = [];
    if (card.title !== title && title) notes.push(title);

    row.cells.forEach((cell, i) => {
      const role = plan.roles[i];
      if (role === "skip" || role === "title" || cell === "") return;
      if (role === "notes") return void notes.unshift(cell);
      if (isBlankCell(cell)) return;
      const line = `${sheet.headings[i]}: ${cell}`;
      if (role === "aside") return void notes.push(line);
      if (!putPart(card, role, cell, plan.dayFirst, labels) || !put(card, i, cell)) {
        notes.push(line);
        read.inNotes.push({ row: row.number, heading: sheet.headings[i], text: cell });
      }
    });
    if (notes.length > 0) card.notes = short(notes.join("\n\n"), MOST.notes);
    read.cards.push(card);
  }
  return read;
}

/** Gives a cell to the part of the card it is for. False when it doesn't fit; true for any other role. */
function putPart(card: Partial<SheetCard>, role: string, cell: string, dayFirst: boolean, labels: Set<string>): boolean {
  if (role === "due" || role === "start") {
    const day = readDayText(cell, dayFirst);
    if (!day) return false;
    card[role === "due" ? "dueOn" : "startOn"] = day;
  } else if (role === "labels") {
    const names = readList(cell);
    if (names.some((name) => [...name].length > MOST.name)) return false;
    const all = new Set([...labels, ...names.map(lower)]);
    if (all.size > MOST.labels) return false;
    for (const name of all) labels.add(name);
    card.labels = [...new Set([...(card.labels ?? []), ...names])];
  } else if (role === "checklist") {
    const items = readChecklist(cell);
    if (items.length > MOST.items) return false;
    card.checklist = items.map((item) => ({ ...item, text: short(item.text, MOST.title) }));
  }
  return true;
}

/** The board's columns, from what is not started on the left to what is finished on the right. */
function columnsFor(sheet: Sheet, plan: SheetPlan, statuses: string[]) {
  if (statuses.length === 0) {
    return [
      { name: "To do", type: "todo" as ColumnType, status: "" },
      { name: "Doing", type: "doing" as ColumnType, status: "" },
      { name: "Done", type: "done" as ColumnType, status: "" },
    ];
  }
  const taken: string[] = [];
  const columns = statuses.map((status) => {
    const name = freeName(short(status, MOST.name - 3), taken);
    taken.push(name);
    return { name, type: plan.statuses[lower(status)] ?? "todo", status: lower(status) };
  });
  // Rows that say no status need a to-do column to land in.
  const at = plan.roles.indexOf("column");
  const someBlank = sheet.rows.some(({ cells }) => isBlankCell(cells[at]));
  if (someBlank && columns.length < MOST.columns && !columns.some((column) => column.type === "todo")) {
    columns.push({ name: freeName("To do", taken), type: "todo", status: "" });
  }
  return columns.toSorted((a, b) => COLUMN_TYPE_ORDER.indexOf(a.type) - COLUMN_TYPE_ORDER.indexOf(b.type));
}

/** A cell as a field's value; null for an unticked box, undefined when it doesn't fit. */
export function fieldValue(
  type: SheetFieldType,
  cell: string,
  dayFirst: boolean,
  commaDecimals: boolean,
  options: string[],
): FieldValue | null | undefined {
  switch (type) {
    case "text":
      return [...cell].length <= MOST.text ? cell : undefined;
    case "number": {
      const number = readNumberText(cell, commaDecimals);
      return number === null ? undefined : Number(number.toFixed(MOST.decimals));
    }
    case "date":
      return readDayText(cell, dayFirst) ?? undefined;
    case "choice":
      return options.find((option) => lower(option) === lower(cell));
    case "link":
      return /^https?:\/\/\S+$/i.test(cell) && cell.length <= MOST.text ? cell.replace(/^https?/i, lower) : undefined;
    case "checkbox":
      if (TICKED.includes(lower(cell))) return true;
      return UNTICKED.includes(lower(cell)) ? null : undefined;
  }
}
