// A file somebody picked, dropped or pasted, as rows of text.

import { CsvError, parseCsv, unguardFormula } from "./csv";

const MOST_BYTES = 10_000_000;

/** The endings a file picker offers. */
export const SHEET_FILES = ".xlsx,.xlsm,.csv,.tsv,.txt,text/csv,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** The rows of an Excel or CSV file. Throws a CsvError, written for the person who picked it. */
export async function readRows(file: Blob): Promise<string[][]> {
  if (file.size > MOST_BYTES) throw new CsvError("That file is over 10 MB, which is more than a board can take in.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const starts = (...first: number[]) => first.every((byte, i) => bytes[i] === byte);
  if (starts(0x50, 0x4b)) {
    // Only somebody who brings an Excel file needs what reads one.
    const { readXlsx } = await import("./xlsx");
    return readXlsx(bytes);
  }
  if (starts(0xd0, 0xcf)) throw new CsvError("That's an older kind of Excel file. Save it as .xlsx or .csv and try that.");
  if (bytes.includes(0) && !starts(0xff, 0xfe) && !starts(0xfe, 0xff)) {
    throw new CsvError("That isn't a spreadsheet CommonBoard can read. Try an .xlsx or .csv file.");
  }
  return rowsOfText(textOf(bytes));
}

/** The rows of a CSV file's text, or of cells copied out of a spreadsheet, which have tabs between them. */
export function rowsOfText(text: string, delimiter?: "\t"): string[][] {
  return parseCsv(text, delimiter).map((row) => row.map((cell) => unguardFormula(cell).replace(/\r\n?/g, "\n")));
}

/** Excel saves CSV files in the computer's old encoding, not UTF-8, unless it is told otherwise. */
function textOf(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** "office_move-tasks (2).xlsx" as a board's name: "Office move tasks". */
export function boardNameFrom(fileName: string): string {
  const words = fileName
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .replace(/\s*\(\d+\)$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return [...(words.charAt(0).toUpperCase() + words.slice(1))].slice(0, 80).join("") || "New board";
}
