import { describe, expect, it } from "vitest";
import { board as plain, full } from "../../../test/csv-board";
import { boardToCsv, type CsvBoard } from "./board-csv";
import { parseCsv } from "./csv";
import { rowsOfText } from "./read-file";
import { cardsFromSheet, type CardsPlan, guessCardsPlan, type SheetTarget } from "./sheet-cards";
import { readSheet } from "./sheet-plan";

const board: SheetTarget = { ...plain, titles: ["Order the cake"] };

/** Reads a file with the first plan, changed by `change`. */
function read(text: string, on: SheetTarget = board, change: Partial<CardsPlan> = {}) {
  const sheet = readSheet(rowsOfText(text))!;
  const plan = { ...guessCardsPlan(sheet, on), ...change };
  return { plan, ...cardsFromSheet(sheet, plan, on) };
}
const lines = (...rows: string[]) => rows.join("\n");

describe("a board's own file", () => {
  it("reads back into the same card", () => {
    const { cards, inNotes, plan } = read(boardToCsv(board, [full]));
    expect(inNotes).toEqual([]);
    expect(plan.roles.slice(-2)).toEqual(["skip", "skip"]); // its number, and the day it was finished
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
    const odd: SheetTarget = { ...board, fields: [{ id: "odd", name: "=1+1", type: "text", options: [] }] };
    const file = boardToCsv(odd, [{ ...full, fields: { odd: "yes" } }]);
    expect(parseCsv(file)[0]).toContain("'=1+1");
    expect(read(file, odd).cards[0].fields).toEqual({ odd: "yes" });
  });

  it("tells two people of the same name apart by email", () => {
    const people: CsvBoard["people"] = [...board.people, { id: "mai-2", name: "mai", email: "mai2@example.com" }];
    const twins: SheetTarget = { ...board, people };
    const file = boardToCsv(twins, [full]);
    expect(parseCsv(file)[1][3]).toBe("mai@example.com");
    expect(read(file, twins).cards[0].assigneeId).toBe("mai");
    // By name it could be either, so the name goes in the notes.
    expect(read(lines("Title,Assignee", "Hall,Mai"), twins).cards).toEqual([
      { title: "Hall", columnId: "todo", notes: "Assignee: Mai", assigneeId: undefined },
    ]);
  });
});

describe("somebody's file, for a board there already is", () => {
  it("puts each status in the board's column of that name, or the first of its kind", () => {
    const { plan, cards } = read(lines("Task,Status", "Hall,done", "Band,Not started", "Food,In progress", "Seats,"));
    expect(plan.statuses).toEqual({ done: "done", "not started": "todo", "in progress": "todo" });
    expect(cards.map((card) => card.columnId)).toEqual(["done", "todo", "todo", "todo"]);
  });

  it("sends every row to the column picked when the file has no statuses", () => {
    expect(read(lines("Task", "Hall", "Band"), board, { columnId: "done" }).cards.map((card) => card.columnId)).toEqual(["done", "done"]);
  });

  it("gives a field its own heading before another tool's word for something else", () => {
    const on: SheetTarget = { ...board, fields: [{ id: "status", name: "Status", type: "text", options: [] }] };
    expect(read(lines("Title,Status", "Cake,Warm"), on).cards).toEqual([
      { title: "Cake", columnId: "todo", fields: { status: "Warm" } },
    ]);
  });

  it("reads days, numbers and ticks as people type them, and matches options and people", () => {
    const { cards, inNotes } = read(
      lines("Title,Due,Budget,Paid,Size,Helper", 'Cake,24/12/2026,"1,234.5",x,small,minh@example.com', "Tea,25/12/2026,3,no,SMALL,Mai"),
    );
    expect(inNotes).toEqual([]);
    expect(cards).toEqual([
      { title: "Cake", columnId: "todo", dueOn: "2026-12-24", fields: { "f-number": 1234.5, "f-tick": true, "f-choice": "small", "f-person": "minh" } },
      { title: "Tea", columnId: "todo", dueOn: "2026-12-25", fields: { "f-number": 3, "f-choice": "small", "f-person": "mai" } },
    ]);
  });

  it("keeps what the board has no place for in the notes: a column it doesn't know, and a cell that doesn't fit", () => {
    const { plan, cards, inNotes } = read(
      lines("ID,Title,Caterer,Budget,Assignee", "1,Cake,Rosa,lots,Lan", "2,Tea,Rosa,40,Mai", "3,Milk,Ines,12,Mai", "4,Cups,Ines,8,Mai", "5,Forks,Ines,8,Mai"),
    );
    expect(plan.roles).toEqual(["skip", "title", "aside", "field:f-number", "assignee"]);
    expect(cards[0]).toMatchObject({ title: "Cake", notes: "Caterer: Rosa\n\nBudget: lots\n\nAssignee: Lan" });
    expect(cards[1]).toMatchObject({ title: "Tea", notes: "Caterer: Rosa", assigneeId: "mai", fields: { "f-number": 40 } });
    expect(inNotes).toEqual([
      { row: 2, heading: "Budget", text: "lots" },
      { row: 2, heading: "Assignee", text: "Lan" },
    ]);
  });

  it("leaves out rows the board has a card for already, by title, unless they are wanted again", () => {
    const file = lines("Title", "order the CAKE", "Send invites");
    expect(read(file)).toMatchObject({ repeated: [2], cards: [{ title: "Send invites" }] });
    expect(read(file, board, { keepRepeated: true }).cards).toHaveLength(2);
  });

  it("counts the labels a board has when it makes more", () => {
    const labels = Array.from({ length: 49 }, (_, i) => ({ id: `l${i}`, name: `Label ${i}`, colour: "mint" as const }));
    const { cards, inNotes } = read(lines("Title,Labels", "One,New", "Two,Newer", "Three,label 3"), { ...board, labels });
    expect(cards.map((card) => card.labels)).toEqual([["New"], undefined, ["label 3"]]);
    expect(inNotes).toEqual([{ row: 3, heading: "Labels", text: "Newer" }]);
  });
});
