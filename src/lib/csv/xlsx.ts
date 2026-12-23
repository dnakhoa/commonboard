// The first sheet of an Excel file (.xlsx), as rows of text. A workbook is a zip of XML files that
// programs write, so a few patterns read them; formulas are not run, the result they were saved with
// is used. Nothing here needs a browser.

import { strFromU8, unzipSync } from "fflate";
import { CsvError } from "./csv";

/** The largest XML file read from a workbook. A small zip can hold a very large one. */
const MOST_BYTES = 40_000_000;

/** Number formats Excel has built in that show a day. */
const DAY_FORMATS = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 36, 50, 51, 52, 53, 54, 55, 56, 57, 58]);

/** The sheet's rows as they are laid out, each cell as text; a cell formatted as a day is "2026-12-24". */
export function readXlsx(bytes: Uint8Array): string[][] {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => /\.(xml|rels)$/.test(name) && originalSize < MOST_BYTES,
    });
  } catch {
    throw new CsvError("That file couldn't be opened. Save it again as .xlsx or .csv and try that.");
  }
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : "");
  const workbook = read("xl/workbook.xml");
  const sheet = read(firstSheetPath(workbook, read("xl/_rels/workbook.xml.rels")));
  if (!sheet) throw new CsvError("There is no sheet in that file.");

  const words = elements(read("xl/sharedStrings.xml"), "si").map(({ inner }) => textIn(inner));
  const dayStyles = readDayStyles(read("xl/styles.xml"));
  // Old Mac workbooks count their days from 1904.
  const from1904 = /<(?:\w+:)?workbookPr\b[^>]*\bdate1904="(?:1|true)"/.test(workbook);

  const rows: string[][] = [];
  for (const row of elements(sheet, "row")) {
    const cells: string[] = [];
    for (const { attributes, inner } of elements(row.inner, "c")) {
      const at = columnOf(attribute(attributes, "r")) ?? cells.length;
      while (cells.length < at) cells.push("");
      cells[at] = cellText(attributes, inner, words, dayStyles, from1904);
    }
    // Empty rows are left out of the file, so a row's own number says how many there were.
    const number = Number(attribute(row.attributes, "r"));
    while (Number.isInteger(number) && rows.length < number - 1 && number < 1_048_577) rows.push([]);
    rows.push(cells);
  }
  return rows;
}

function cellText(
  attributes: string,
  inner: string,
  words: string[],
  dayStyles: ReadonlySet<number>,
  from1904: boolean,
): string {
  const type = attribute(attributes, "t");
  if (type === "inlineStr") return textIn(inner);
  const value = unescapeXml(elements(inner, "v")[0]?.inner ?? "");
  if (value === "" || type === "e") return "";
  if (type === "s") return words[Number(value)] ?? "";
  if (type === "str" || type === "d") return value;
  if (type === "b") return value === "1" ? "Yes" : "No";
  const number = Number(value);
  if (!Number.isFinite(number)) return value;
  if (dayStyles.has(Number(attribute(attributes, "s") ?? -1))) return dayOf(number, from1904);
  // 0.1 + 0.2 is kept as 0.30000000000000004; Excel itself shows 15 digits.
  return String(Number(number.toPrecision(15)));
}

/** Excel counts days from the end of 1899. */
function dayOf(serial: number, from1904: boolean): string {
  const start = from1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const day = new Date(start + Math.floor(serial) * 86_400_000);
  return Number.isNaN(day.getTime()) ? String(serial) : day.toISOString().slice(0, 10);
}

/** Which of the workbook's cell styles show a number as a day. */
function readDayStyles(styles: string): Set<number> {
  const custom = new Map(
    elements(styles, "numFmt").map(({ attributes }) => [
      Number(attribute(attributes, "numFmtId")),
      unescapeXml(attribute(attributes, "formatCode") ?? ""),
    ]),
  );
  const days = new Set<number>();
  elements(elements(styles, "cellXfs")[0]?.inner ?? "", "xf").forEach(({ attributes }, style) => {
    const id = Number(attribute(attributes, "numFmtId"));
    // What is in quotes, brackets or after a backslash is shown as it is, not read as a format.
    const format = custom.get(id)?.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "");
    if (format === undefined ? DAY_FORMATS.has(id) : /[dy]/i.test(format)) days.add(style);
  });
  return days;
}

/** The first sheet that isn't hidden. */
function firstSheetPath(workbook: string, links: string): string {
  const sheets = elements(workbook, "sheet");
  const first = sheets.find(({ attributes }) => !/^(?:veryH|h)idden$/.test(attribute(attributes, "state") ?? "")) ?? sheets[0];
  const id = first && attribute(first.attributes, "id");
  const link = elements(links, "Relationship").find(({ attributes }) => attribute(attributes, "Id") === id);
  const target = (link && attribute(link.attributes, "Target")) ?? "worksheets/sheet1.xml";
  return target.startsWith("/") ? target.slice(1) : `xl/${target}`;
}

/** Every `<name …>…</name>` or `<name …/>` in some XML, whatever namespace it is written with. */
function elements(xml: string, name: string): { attributes: string; inner: string }[] {
  const pattern = new RegExp(`<((?:\\w+:)?)${name}((?:\\s[^>]*?)?)(?:/>|>([\\s\\S]*?)</\\1${name}>)`, "g");
  return Array.from(xml.matchAll(pattern), ([, , attributes, inner = ""]) => ({ attributes, inner }));
}

/** An attribute by its name, with or without a namespace before it. */
function attribute(attributes: string, name: string): string | undefined {
  return new RegExp(`(?:^|[\\s:])${name}="([^"]*)"`).exec(attributes)?.[1];
}

/** The words of a cell: its runs one after the other, without the readings kept beside some of them. */
function textIn(xml: string): string {
  const plain = xml.replace(/<((?:\w+:)?)rPh\b[\s\S]*?<\/\1rPh>/g, "");
  return elements(plain, "t")
    .map(({ inner }) => unescapeXml(inner))
    .join("");
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function unescapeXml(text: string): string {
  return text
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => {
      if (name) return NAMED[name] ?? whole;
      const code = hex ? parseInt(hex, 16) : Number(decimal);
      return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    })
    .replace(/_x000D_/g, "")
    .replace(/\r\n?/g, "\n");
}

/** "C7" is the third column: 2. */
function columnOf(cell: string | undefined): number | null {
  const letters = /^[A-Z]{1,3}/.exec(cell ?? "")?.[0];
  if (!letters) return null;
  return [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}
