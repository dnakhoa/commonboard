import { describe, expect, it } from "vitest";
import { boardToCsv, type CsvBoard, type CsvCard, readCardsCsv } from "./board-csv";
import { parseCsv } from "./csv";

const board: CsvBoard = {
  columns: [
    { id: "todo", name: "To do" },
    { id: "done", name: "Done" },
  ],
  labels: [
    { id: "urgent", name: "Urgent" },
    { id: "food", name: "Food, drink" },
  ],
  fields: [
    { id: "f-text", name: "Room", type: "text", options: [] },
    { id: "f-number", name: "Budget", type: "number", options: [] },
    { id: "f-date", name: "Booked", type: "date", options: [] },
    { id: "f-choice", name: "Size", type: "choice", options: [{ id: "small", name: "Small", colour: "mint" }] },
    { id: "f-person", name: "Helper", type: "person", options: [] },
    { id: "f-link", name: "Page", type: "link", options: [] },
    { id: "f-tick", name: "Paid", type: "checkbox", options: [] },
  ],
  people: [
    { id: "mai", name: "Mai", email: "mai@example.com" },
    { id: "minh", name: null, email: "minh@example.com" },
  ],
};

const full: CsvCard = {
  number: 7,
  title: "Book the hall, early",
  columnId: "done",
  notes: "=SUM(A1)\nsecond line",
  assigneeId: "mai",
  startOn: "2026-12-01",
  dueOn: "2026-12-24",
  finishedOn: "2026-12-20",
  labelIds: ["urgent", "food"],
  checklist: [
    { text: "Call them", done: true },
    { text: "Pay", done: false },
  ],
  fields: {
    "f-text": "A1",
    "f-number": -12.5,
    "f-date": "2026-12-02",
    "f-choice": "small",
    "f-person": "minh",
    "f-link": "https://example.com/hall",
    "f-tick": true,
  },
};

const read = (...lines: string[]) => readCardsCsv(lines.join("\n"), board);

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

  it("reads back into the same card", () => {
    const { cards, problems, ignored } = readCardsCsv(boardToCsv(board, [full]), board);
    expect(problems).toEqual([]);
    expect(ignored).toEqual(["Number", "Finished"]);
    expect(cards).toEqual([
      {
        title: full.title,
        columnId: "done",
        notes: full.notes,
        assigneeId: "mai",
        startOn: full.startOn,
        dueOn: full.dueOn,
        labels: ["Urgent", "Food, drink"],
        checklist: full.checklist,
        fields: full.fields,
      },
    ]);
  });

  it("guards headings too, since a field can be called anything", () => {
    const odd: CsvBoard = { ...board, fields: [{ id: "odd", name: "=1+1", type: "text", options: [] }] };
    const file = boardToCsv(odd, [{ ...full, fields: { odd: "yes" } }]);
    expect(parseCsv(file)[0]).toContain("'=1+1");
    expect(readCardsCsv(file, odd).cards[0].fields).toEqual({ odd: "yes" });
  });

  it("tells two people of the same name apart by email", () => {
    const twins: CsvBoard = { ...board, people: [...board.people, { id: "mai-2", name: "mai", email: "mai2@example.com" }] };
    const file = boardToCsv(twins, [full]);
    expect(parseCsv(file)[1][3]).toBe("mai@example.com");
    expect(readCardsCsv("Title,Assignee\nA,Mai", twins).problems).toEqual([
      { row: 2, message: 'More than one person here is called "Mai". Use their email.' },
    ]);
  });
});

describe("a spreadsheet as cards", () => {
  it("needs only titles, and skips blank rows", () => {
    expect(read("Title", "One", "", "Two", "")).toEqual({
      cards: [{ title: "One" }, { title: "Two" }],
      problems: [],
      ignored: [],
    });
  });

  it("matches headings ignoring case, and knows what other tools call them", () => {
    const { cards, ignored } = read("task name,STATUS,Due Date,Tags,Colour", 'Cake,done,2026-12-24,"Food, Food, food",red');
    expect(cards).toEqual([{ title: "Cake", columnId: "done", dueOn: "2026-12-24", labels: ["Food"] }]);
    expect(ignored).toEqual(["Colour"]);
  });

  it("gives a custom field its own heading before another tool's word for something else", () => {
    const withStatus: CsvBoard = { ...board, fields: [{ id: "status", name: "Status", type: "text", options: [] }] };
    expect(readCardsCsv("Title,Status\nCake,Warm", withStatus).cards).toEqual([
      { title: "Cake", fields: { status: "Warm" } },
    ]);
  });

  it("reads numbers with thousands, ticks and checklists as people type them", () => {
    const { cards } = read("Title,Budget,Paid,Checklist", 'Cake,"1,234.5",x,"Flour\n[X] Eggs\n- [ ] Milk"', "Tea,3,no,");
    expect(cards).toEqual([
      {
        title: "Cake",
        fields: { "f-number": 1234.5, "f-tick": true },
        checklist: [
          { text: "Flour", done: false },
          { text: "Eggs", done: true },
          { text: "Milk", done: false },
        ],
      },
      { title: "Tea", fields: { "f-number": 3 } },
    ]);
  });

  it("says what is wrong and in which row, and leaves those rows out", () => {
    const { cards, problems } = read(
      "Title,Column,Due,Assignee,Budget,Size,Page,Paid",
      "Good,,,,,,,",
      ",To do,,,,,,",
      "Bad,Later,24/12/2026,Lan,lots,Huge,example.com,maybe",
    );
    expect(cards).toEqual([{ title: "Good" }]);
    expect(problems).toEqual([
      { row: 3, message: "The card has no title." },
      { row: 4, message: 'This board has no column called "Later".' },
      { row: 4, message: 'Nobody on this board is called "Lan".' },
      { row: 4, message: 'Due takes a day like 2026-12-24, not "24/12/2026".' },
      { row: 4, message: '"Budget" takes a number, not "lots".' },
      { row: 4, message: '"Size" has no option called "Huge".' },
      { row: 4, message: '"Page" takes a web link, not "example.com".' },
      { row: 4, message: '"Paid" takes Yes or No, not "maybe".' },
    ]);
  });

  it("refuses a file with no titles, no cards, too many cards or an open quote", () => {
    const problem = (text: string) => readCardsCsv(text, board).problems[0];
    expect(problem("Notes\nhello")).toEqual({ row: null, message: "The first row needs a heading called Title." });
    expect(problem("")).toEqual({ row: null, message: "The first row needs a heading called Title." });
    expect(problem("Title\n")).toEqual({ row: null, message: "There are no cards in this file." });
    expect(problem(`Title\n${"One\n".repeat(501)}`)).toEqual({
      row: null,
      message: "Bring in up to 500 cards at a time.",
    });
    expect(problem('Title\n"One')).toEqual({ row: null, message: "Row 2 opens a quote and never closes it." });
  });
});
