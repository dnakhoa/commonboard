import { describe, expect, it } from "vitest";
import { boardNameFrom, readRows, rowsOfText } from "./read-file";

const file = (...parts: BlobPart[]) => new Blob(parts);

describe("reading a file", () => {
  it("reads a CSV, whatever splits its cells and however it was saved", async () => {
    expect(await readRows(file("Task,Due\r\nTea,2026-12-24"))).toEqual([["Task", "Due"], ["Tea", "2026-12-24"]]);
    expect(await readRows(file('Task\r\n"Tea\r\nand milk"'))).toEqual([["Task"], ["Tea\nand milk"]]);
    expect(await readRows(file("My list\nTask;Cost\nTea;1,50"))).toEqual([["My list"], ["Task", "Cost"], ["Tea", "1,50"]]);
    expect(await readRows(file(new Uint8Array([0x43, 0x61, 0x66, 0xe9])))).toEqual([["Café"]]);
    expect(await readRows(file(new Uint8Array([0xff, 0xfe, 0x48, 0, 0x69, 0])))).toEqual([["Hi"]]);
  });

  it("splits copied cells at their tabs, whatever the headings say", () => {
    expect(rowsOfText("Task\tCost, NZD\nVan\t240", "\t")).toEqual([["Task", "Cost, NZD"], ["Van", "240"]]);
  });

  it("says what is wrong with one it can't read", async () => {
    await expect(readRows(file(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0])))).rejects.toThrow("Save it as .xlsx");
    await expect(readRows(file(new Uint8Array([0x89, 0x50, 0, 1])))).rejects.toThrow("isn't a spreadsheet");
    await expect(readRows(file(new Uint8Array([0x50, 0x4b, 1, 2])))).rejects.toThrow("couldn't be opened");
  });
});

it("names a board after its file", () => {
  expect(boardNameFrom("office_move-tasks (2).xlsx")).toBe("Office move tasks");
  expect(boardNameFrom(".csv")).toBe("New board");
});
