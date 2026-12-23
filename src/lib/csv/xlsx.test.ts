import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { readXlsx } from "./xlsx";

/** A workbook of one sheet, made the way Excel makes one. */
function workbook(rows: string, files: Record<string, string> = {}): Uint8Array {
  const all = {
    "xl/workbook.xml": `<workbook xmlns:r="r"><sheets><sheet name="Plan" sheetId="1" r:id="rId4"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId4" Type="w" Target="worksheets/sheet7.xml"/></Relationships>`,
    "xl/worksheets/sheet7.xml": `<worksheet><cols><col min="1"/></cols><sheetData>${rows}</sheetData></worksheet>`,
    "xl/sharedStrings.xml": `<sst><si><t>Task</t></si><si><r><t xml:space="preserve">Book </t></r><r><t>movers &amp; van</t></r><rPh sb="0"><t>no</t></rPh></si></sst>`,
    "xl/styles.xml": `<styleSheet><numFmts><numFmt numFmtId="164" formatCode="d\\ mmm\\ yyyy"/><numFmt numFmtId="165" formatCode="&quot;day&quot;\\ 0"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>`,
    ...files,
  };
  return zipSync(Object.fromEntries(Object.entries(all).map(([name, text]) => [name, strToU8(text)])));
}

describe("an Excel file", () => {
  it("reads words, numbers, days and ticks from its first sheet", () => {
    const rows = readXlsx(
      workbook(
        `<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Due</t></is></c></row>` +
          `<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" s="1"><v>46380</v></c><c r="C2" s="2"><v>46380.75</v></c><c r="D2" s="3"><v>46380</v></c><c r="E2" t="b"><v>1</v></c><c r="F2"><v>0.30000000000000004</v></c></row>`,
      ),
    );
    expect(rows).toEqual([
      ["Task", "Due"],
      ["Book movers & van", "2026-12-24", "2026-12-24", "46380", "Yes", "0.3"],
    ]);
  });

  it("keeps the places of cells and rows that are empty", () => {
    const rows = readXlsx(workbook(`<row r="2"><c r="C2"><f>1+1</f><v>2</v></c><c r="D2" s="1"/></row>`));
    expect(rows).toEqual([[], ["", "", "2", ""]]);
  });

  it("skips a hidden sheet, and counts from 1904 when the file does", () => {
    const rows = readXlsx(
      workbook("", {
        "xl/workbook.xml": `<x:workbook><x:workbookPr date1904="1"/><x:sheets><x:sheet name="a" state="hidden" r:id="rId1"/><x:sheet name="b" r:id="rId2"/></x:sheets></x:workbook>`,
        "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Target="/xl/worksheets/b.xml" Id="rId2"/></Relationships>`,
        "xl/worksheets/b.xml": `<x:worksheet><x:sheetData><x:row><x:c s="1"><x:v>44918</x:v></x:c></x:row></x:sheetData></x:worksheet>`,
      }),
    );
    expect(rows).toEqual([["2026-12-24"]]);
  });

  it("says so when it isn't one", () => {
    expect(() => readXlsx(strToU8("Task,Due"))).toThrow("couldn't be opened");
    expect(() => readXlsx(zipSync({ "a.txt": strToU8("a") }))).toThrow("no sheet");
  });
});
