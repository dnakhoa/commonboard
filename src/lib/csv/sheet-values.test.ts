import { describe, expect, it } from "vitest";
import { dayOrder, isBlankCell, isCode, momentIn, readDayText, readNumberText, usesCommaDecimals } from "./sheet-values";

describe("a day in somebody's spreadsheet", () => {
  it.each([
    ["2026-12-24", "2026-12-24"],
    ["2026-12-24T09:30:00Z", "2026-12-24"],
    ["24/12/2026", "2026-12-24"],
    ["24.12.26", "2026-12-24"],
    ["24/12/2026 9:30 AM", "2026-12-24"],
    ["24 Dec 2026", "2026-12-24"],
    ["Thu, 24th December 2026", "2026-12-24"],
    ["24-Dec-26", "2026-12-24"],
    ["Dec 24, 2026", "2026-12-24"],
    ["December 24 2026", "2026-12-24"],
    ["8/1/2027", "2027-01-08"],
  ])("reads %s", (text, day) => expect(readDayText(text, true)).toBe(day));

  it("reads the month first when told to", () => {
    expect(readDayText("8/1/2027", false)).toBe("2027-08-01");
  });

  it.each(["31/02/2026", "next week", "24 Dec", "12", "Q4 2026", ""])("isn't sure about %s", (text) =>
    expect(readDayText(text, true)).toBeNull(),
  );

  it("learns which way round days are from the ones that can only be read one way", () => {
    expect(dayOrder(["08/01/2027", "24/12/2026"])).toEqual({ dayFirst: true, example: null });
    expect(dayOrder(["08/01/2027", "12/24/2026"])).toEqual({ dayFirst: false, example: null });
    expect(dayOrder(["3/3/2027", "08/01/2027", "Soon"])).toEqual({ dayFirst: null, example: "08/01/2027" });
    expect(dayOrder(["2026-12-24", "3/3/2027"])).toEqual({ dayFirst: null, example: null });
  });
});

describe("a number in somebody's spreadsheet", () => {
  it.each([
    ["2400", 2400],
    ["$2,400", 2400],
    ["2 400.50", 2400.5],
    ["NZD 12.5", 12.5],
    ["(1,200)", -1200],
    ["-3", -3],
    [".5", 0.5],
    ["1'234'567", 1234567],
    ["1 200 000 đ", 1200000],
    ["0", 0],
    ["0.05", 0.05],
    ["123456789012345", 123456789012345],
  ])("reads %s", (text, value) => expect(readNumberText(text, false)).toBe(value));

  it.each(["", "$", "12%", "2 of 3 rooms", "1,2", "Level 2"])("isn't one: %s", (text) =>
    expect(readNumberText(text, false)).toBeNull(),
  );

  it.each(["021 555 1234", "0620", "007", "+64 21 555 000", "1234567890123456789"])("is a code, which it would change: %s", (text) => {
    expect(readNumberText(text, false)).toBeNull();
    expect(isCode(text)).toBe(true);
  });

  it("reads 1.200.000 and 12,50 where the column writes them that way", () => {
    expect(usesCommaDecimals(["500", "1.200.000 ₫"])).toBe(true);
    expect(usesCommaDecimals(["1.200", "12,50 €"])).toBe(true);
    expect(usesCommaDecimals(["1,200", "12.50"])).toBe(false);
    expect(readNumberText("1.200.000 ₫", true)).toBe(1_200_000);
    expect(readNumberText("12,50 €", true)).toBe(12.5);
  });
});

it("reads a moment another app wrote as the clocks here had it, and leaves the rest alone", () => {
  expect(momentIn("2026-12-24T22:00:00.000Z", "Pacific/Auckland")).toBe("2026-12-25 11:00");
  expect(momentIn("2026-12-24T09:30+07:00", "Pacific/Auckland")).toBe("2026-12-24 15:30");
  expect(readDayText("2026-12-25 11:00", true)).toBe("2026-12-25");
  for (const cell of ["2026-12-24T00:00:00Z", "2026-12-24", "2026-13-40T09:30Z", "Soon", ""]) {
    expect(momentIn(cell, "Pacific/Auckland")).toBe(cell);
  }
});

it("knows a cell that says nothing", () => {
  expect(["", "—", "-", "N/A", "n/a", "TBC", "?"].every(isBlankCell)).toBe(true);
  expect(["No", "0", "nap"].some(isBlankCell)).toBe(false);
});
