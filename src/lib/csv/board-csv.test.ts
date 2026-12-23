import { describe, expect, it } from "vitest";
import { board, full } from "../../../test/csv-board";
import { boardToCsv } from "./board-csv";
import { parseCsv } from "./csv";

describe("a board as CSV", () => {
  it("writes a row per card, with the custom fields after the rest", () => {
    const [headings, row] = parseCsv(boardToCsv(board, [full]));
    expect(headings).toEqual(
      "Title,Column,Notes,Assignee,Start,Due,Labels,Checklist,Room,Budget,Booked,Size,Helper,Page,Paid,Number,Finished".split(","),
    );
    expect(row).toEqual([
      "Book the hall, early",
      "Done",
      "'=SUM(A1)\nsecond line",
      "Mai",
      "2026-12-01",
      "2026-12-24",
      'Urgent, "Food, drink"',
      "[x] Call them\n[ ] Pay",
      "A1",
      "-12.5",
      "2026-12-02",
      "Small",
      "minh@example.com",
      "https://example.com/hall",
      "Yes",
      "7",
      "2026-12-20",
    ]);
  });
});
