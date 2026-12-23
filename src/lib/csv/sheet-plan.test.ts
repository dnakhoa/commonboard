import { describe, expect, it } from "vitest";
import { askDayOrder, boardFromSheet, guessPlan, readSheet, type Role } from "./sheet-plan";

const OFFICE = [
  ["Office move"],
  [],
  ["Task", "Status", "Due", "Floor", "Cost", "Remarks", "Last edited by", ""],
  ["Book the movers", "In progress", "24/12/2026", "Level 2", "$2,400", "Two quotes are in", "t.baxter", ""],
  ["Order desk name labels", "Not started", "—", "Level 2", "$145", "Ask for the new logo", "m.ilsley", ""],
  ["", "Not started", "", "Ground", "", "", "", ""],
  ["Lease signed copy", "Complete", "08/01/2027", "Ground", "", "", "t.baxter", ""],
  ["Internet", "On hold", "next week", "Level 2", "about 90", "", "t.baxter", ""],
  ["Keycards", "Not started", "", "Ground", "240", "", "", ""],
  ["Plants", "Complete", "", "Ground", "310.50", "", "", ""],
];

const office = () => readSheet(OFFICE)!;

describe("reading a sheet", () => {
  it("finds the headings under a title, and drops empty rows and columns", () => {
    const sheet = office();
    expect(sheet.headings).toEqual(["Task", "Status", "Due", "Floor", "Cost", "Remarks", "Last edited by"]);
    expect(sheet.rows.map((row) => row.number)).toEqual([4, 5, 6, 7, 8, 9, 10]);
  });

  it("names a column with no heading by its letter, and has nothing to say about an empty file", () => {
    expect(readSheet([["Task", "", "Due"], ["Tea", "2", ""]])?.headings).toEqual(["Task", "Column B", "Due"]);
    expect(readSheet([["Task", "Due"]])).toBeNull();
    expect(readSheet([[], [""]])).toBeNull();
  });

  it("reads a plain list of one column", () => {
    const sheet = readSheet([["Things to pack"], ["Boots"], ["Tent"]])!;
    expect(guessPlan(sheet).roles).toEqual(["title"]);
    expect(boardFromSheet(sheet, guessPlan(sheet)).cards).toEqual([{ title: "Boots" }, { title: "Tent" }]);
  });
});

describe("guessing what the columns are", () => {
  it("goes by the heading, then by what is in them", () => {
    const plan = guessPlan(office());
    expect(plan.roles).toEqual<Role[]>(["title", "column", "due", "choice", "number", "notes", "skip"]);
    expect(plan.statuses).toEqual({ "in progress": "doing", "not started": "todo", complete: "done", "on hold": "waiting" });
    expect(plan.dayFirst).toBe(true);
  });

  it("knows the parts of a card under headings it has never seen", () => {
    const sheet = readSheet([
      ["Priority", "Thing", "Where it's at", "Ready", "Site"],
      ["High", "Paint", "Done", "yes", "https://a.example"],
      ["Low", "Sand", "Started", "no", "https://b.example"],
      ["High", "Prime", "Done", "no", ""],
      ["Low", "Wash", "To do", "yes", "https://c.example"],
      ["Low", "Dry", "To do", "yes", ""],
      ["Low", "Buff", "Started", "yes", ""],
    ])!;
    expect(guessPlan(sheet).roles).toEqual<Role[]>(["choice", "title", "column", "checkbox", "link"]);
  });

  it("takes a plain Date as when it is due", () => {
    const sheet = readSheet([["Job", "When"], ["Tea", "24/12/2026"], ["Milk", "25/12/2026"]])!;
    expect(guessPlan(sheet).roles).toEqual<Role[]>(["title", "due"]);
  });

  it("keeps phone numbers, postcodes and long references as they are written", () => {
    const sheet = readSheet([
      ["Name", "Phone", "Postcode", "Order", "Cost"],
      ["Ana", "021 555 1234", "1010", "1234567890123456789", "12"],
      ["Ben", "09 555 7788", "0620", "1234567890123456781", "7.50"],
    ])!;
    const plan = guessPlan(sheet);
    expect(plan.roles).toEqual(["title", "text", "text", "text", "number"]);
    expect(boardFromSheet(sheet, plan).cards[0].fields).toEqual({ 0: "021 555 1234", 1: "1010", 2: "1234567890123456789", 3: 12 });
  });

  it("asks about a day only when nothing in the file settles it", () => {
    expect(askDayOrder(office())).toBeNull();
    const sheet = readSheet([["Task", "Due"], ["Tea", "08/01/2027"], ["Milk", "09/02/2027"]])!;
    expect(askDayOrder(sheet)).toBe("08/01/2027");
    expect(guessPlan(sheet, false).dayFirst).toBe(false);
  });
});

describe("the board a sheet makes", () => {
  it("has a column for each status, new fields, and the cards", () => {
    const board = boardFromSheet(office(), guessPlan(office()));
    expect(board.columns).toEqual([
      { name: "Not started", type: "todo" },
      { name: "In progress", type: "doing" },
      { name: "On hold", type: "waiting" },
      { name: "Complete", type: "done" },
    ]);
    expect(board.fields).toEqual([
      { name: "Floor", type: "choice", options: ["Level 2", "Ground"] },
      { name: "Cost", type: "number", options: [] },
    ]);
    expect(board.cards[0]).toEqual({
      title: "Book the movers",
      column: 1,
      dueOn: "2026-12-24",
      notes: "Two quotes are in",
      fields: { 0: "Level 2", 1: 2400 },
    });
    expect(board.cards).toHaveLength(6);
    expect(board.untitled).toEqual([6]);
  });

  it("rounds a long decimal, and writes a link's start small, as the database takes them", () => {
    const sheet = readSheet([["Task", "Share", "Link"], ["Tea", "333.333333333333", "Https://example.com/A"]])!;
    const { cards } = boardFromSheet(sheet, { roles: ["title", "number", "link"], statuses: {}, dayFirst: true, keepUntitled: false });
    expect(cards[0].fields).toEqual({ 0: 333.333333, 1: "https://example.com/A" });
  });

  it("keeps what doesn't fit in the card's notes, and says so", () => {
    const board = boardFromSheet(office(), guessPlan(office()));
    expect(board.cards[3].notes).toBe("Due: next week\n\nCost: about 90");
    expect(board.inNotes).toEqual([
      { row: 8, heading: "Due", text: "next week" },
      { row: 8, heading: "Cost", text: "about 90" },
    ]);
  });

  it("brings in rows with no title when asked to", () => {
    const board = boardFromSheet(office(), { ...guessPlan(office()), keepUntitled: true });
    expect(board.cards[2]).toEqual({ title: "No title", column: 0, fields: { 0: "Ground" } });
  });

  it("starts plain when no column says a status", () => {
    const sheet = readSheet([["Task", "Name"], ["Tea", "a"], ["Milk", "b"]])!;
    const board = boardFromSheet(sheet, guessPlan(sheet));
    expect(board.columns.map((column) => column.name)).toEqual(["To do", "Doing", "Done"]);
    expect(board.cards[0].column).toBeUndefined();
  });

  it("gives rows with no status a to-do column to land in", () => {
    const sheet = readSheet([["Task", "Status"], ["Tea", "Done"], ["Milk", ""]])!;
    const board = boardFromSheet(sheet, guessPlan(sheet));
    expect(board.columns.map((column) => column.name)).toEqual(["To do", "Done"]);
    expect(board.cards.map((card) => card.column)).toEqual([1, undefined]);
  });

  it("gives two columns of the same name different ones, and cuts a very long title", () => {
    const sheet = readSheet([["Task", "Size", "Size"], ["x".repeat(230), "1", "2"], ["b", "3", "4"]])!;
    const board = boardFromSheet(sheet, guessPlan(sheet));
    expect(board.fields.map((field) => field.name)).toEqual(["Size", "Size 2"]);
    expect([...board.cards[0].title]).toHaveLength(200);
    expect(board.cards[0].notes).toHaveLength(230);
  });

  it("stops at 500 cards and counts the rest", () => {
    const sheet = readSheet([["Task"], ...Array.from({ length: 512 }, (_, i) => [`Card ${i}`])])!;
    const board = boardFromSheet(sheet, guessPlan(sheet));
    expect([board.cards.length, board.left]).toEqual([500, 12]);
  });
});
