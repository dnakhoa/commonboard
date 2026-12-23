// Reading and writing CSV, the file every spreadsheet can open and save.

/** A file that can't be read, with a message written for the person who picked it. */
export class CsvError extends Error {
  /** The code the database's own refusals of a bad value carry, so callers show both alike. */
  readonly code = "22023";
}

const DELIMITERS = [",", ";", "\t"] as const;

/**
 * The rows of a CSV file, each a list of cells. A quoted cell may hold the delimiter, line breaks
 * and doubled quotes; lines end in any of the usual ways; a byte order mark is dropped. Cells are
 * split by a comma, a semicolon or a tab, whichever the first line with one uses most, unless
 * `delimiter` says. A blank line is a row with one empty cell, so that a row's place in the list is its place in
 * the file. Throws a CsvError when a quote is never closed.
 */
export function parseCsv(text: string, delimiter?: string): string[][] {
  const source = text.replace(/^\uFEFF/, "");
  const between = delimiter ?? delimiterOf(source);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let quoteOpenedAt = 0;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char !== '"') {
        cell += char;
      } else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
      }
    } else if (char === '"' && cell === "") {
      quoted = true;
      quoteOpenedAt = rows.length + 1;
    } else if (char === between) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && source[i + 1] === "\n") i++;
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  if (quoted) throw new CsvError(`Row ${quoteOpenedAt} opens a quote and never closes it.`);
  // The last line needs no line break after it; when it has one, nothing follows.
  if (cell !== "" || row.length > 0) rows.push([...row, cell]);
  return rows;
}

/** The delimiter used most, outside quotes, on the first line that has one; a comma when none does. */
function delimiterOf(source: string): string {
  const counts = new Map<string, number>(DELIMITERS.map((delimiter) => [delimiter, 0]));
  let found = false;
  let quoted = false;
  for (const char of source) {
    if (char === '"') quoted = !quoted;
    else if (quoted) continue;
    else if ((char === "\n" || char === "\r") && found) break;
    else if (counts.has(char)) {
      counts.set(char, (counts.get(char) ?? 0) + 1);
      found = true;
    }
  }
  return DELIMITERS.reduce((best, one) => ((counts.get(one) ?? 0) > (counts.get(best) ?? 0) ? one : best));
}

/** Rows as a CSV file that spreadsheets open as they are: a byte order mark, commas and CRLF. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return `\uFEFF${rows.map((row) => `${row.map((cell) => quote(guardFormula(cell))).join(",")}\r\n`).join("")}`;
}

function quote(cell: string): string {
  return /[",;\t\r\n]|^\s|\s$/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

// What makes a spreadsheet run a cell instead of showing it: = + - @, their full-width forms, or a
// leading tab or line break. Apostrophes in front are counted too, so that the guard can be taken off
// again without touching one the person typed.
const RUNS = /^'*(?:\s*[=+\-@＝＋－＠]|[\t\r\n])/;
const PLAIN_NUMBER = /^[+-]?\d+(?:\.\d+)?$/;

/**
 * A cell that a spreadsheet will show and never run. Someone else's card title must not become a
 * formula on the computer of whoever opens the file, so a cell that would run gets an apostrophe in
 * front, which spreadsheets read as "this is text". A plain number, such as -5, is left alone.
 */
export function guardFormula(cell: string): string {
  return RUNS.test(cell) && !PLAIN_NUMBER.test(cell) ? `'${cell}` : cell;
}

/** Takes the apostrophe of `guardFormula` off again. */
export function unguardFormula(cell: string): string {
  return cell.startsWith("'") && RUNS.test(cell) ? cell.slice(1) : cell;
}
