import { describe, expect, it } from "vitest";
import { CsvError, guardFormula, parseCsv, toCsv, unguardFormula } from "./csv";

describe("reading CSV", () => {
  it("reads quoted cells with commas, quotes and line breaks in them", () => {
    expect(parseCsv('Title,Notes\n"Book, the hall","Say ""hello""\nthen go"\n')).toEqual([
      ["Title", "Notes"],
      ["Book, the hall", 'Say "hello"\nthen go'],
    ]);
  });

  it("drops a byte order mark and reads every kind of line ending", () => {
    expect(parseCsv("\uFEFFa,b\r\nc,d\re,f\ng,h")).toEqual([
      ["a", "b"],
      ["c", "d"],
      ["e", "f"],
      ["g", "h"],
    ]);
  });

  it("keeps line breaks inside quotes as they were typed", () => {
    expect(parseCsv('"one\r\ntwo",x')).toEqual([["one\r\ntwo", "x"]]);
  });

  it("keeps blank lines and empty cells in their places", () => {
    expect(parseCsv("a,,c\n\n,\n")).toEqual([["a", "", "c"], [""], ["", ""]]);
    expect(parseCsv("")).toEqual([]);
  });

  it("works out whether cells are split by commas, semicolons or tabs", () => {
    expect(parseCsv("Title;Due\nA, B;2026-12-24")[1]).toEqual(["A, B", "2026-12-24"]);
    expect(parseCsv("Title\tDue\nA\t2026-12-24")[1]).toEqual(["A", "2026-12-24"]);
    expect(parseCsv('"a;b;c",d')).toEqual([["a;b;c", "d"]]);
  });

  it("leaves a quote inside an unquoted cell alone", () => {
    expect(parseCsv('5" nails,x')).toEqual([['5" nails', "x"]]);
  });

  it("says which row opens a quote that never closes", () => {
    expect(() => parseCsv('a,b\n"c,d\ne,f')).toThrow(new CsvError("Row 2 opens a quote and never closes it."));
  });
});

describe("writing CSV", () => {
  it("writes a file that reads back the same", () => {
    const rows = [
      ["Title", "Notes"],
      ['Say "hi", then go', "one\ntwo"],
      [" spaced ", ""],
      ["Đi chợ", "=1+1"],
    ];
    const file = toCsv(rows);
    expect(file.startsWith("\uFEFF")).toBe(true);
    expect(file.endsWith("\r\n")).toBe(true);
    expect(parseCsv(file).map((row) => row.map(unguardFormula))).toEqual(rows);
  });

  it("never writes a cell that a spreadsheet would run", () => {
    for (const cell of [
      "=1+1",
      '=HYPERLINK("https://example.com","Click")',
      "+cmd",
      "-2+3",
      "@SUM(A1)",
      "\t=1+1",
      "\r=1+1",
      " =1+1",
      "＝1+1",
      "'=1+1",
    ]) {
      expect(guardFormula(cell)).toBe(`'${cell}`);
      expect(unguardFormula(guardFormula(cell))).toBe(cell);
    }
  });

  it("leaves plain numbers, words and apostrophes alone", () => {
    for (const cell of ["-5", "+3.25", "Book the hall", "a=b", "'tis the season", ""]) {
      expect(guardFormula(cell)).toBe(cell);
      expect(unguardFormula(cell)).toBe(cell);
    }
  });
});
