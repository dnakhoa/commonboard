import { describe, expect, it } from "vitest";
import { BOARD_TEMPLATES } from "@/lib/boards/templates";
import { boardFromSheet, guessPlan, readSheet } from "@/lib/csv/sheet-plan";
import { seedPerson } from "../../test/db/harness";
import { refusal } from "../../test/db/team";
import { getBoard, listArchivedBoards, listMyBoards } from "./boards";
import { getCardDetails } from "./cards";
import { listFields } from "./fields";
import { startBoard } from "./start-board";
import { ensureMyWorkspace } from "./workspaces";

describe("starting a board with things on it", () => {
  it("makes a spreadsheet's columns, fields and cards", async () => {
    const { db } = await seedPerson();
    const workspace = await ensureMyWorkspace(db);
    const sheet = readSheet([
      ["Task", "Status", "Due", "Floor", "Cost", "Tags"],
      ["Book the movers", "In progress", "24/12/2026", "Level 2", "$2,400", "Suppliers"],
      ["Order labels", "", "", "Level 2", "", "Suppliers, Desks"],
      ["Choose plants", "Done", "", "Ground", "310.50", ""],
      ["Paint", "Done", "soon", "Ground", "90", ""],
    ])!;
    const { columns, fields, cards } = boardFromSheet(sheet, guessPlan(sheet));
    const { code } = await startBoard(db, workspace.id, { name: "Office move", icon: "📚", columns, fields, cards });

    const board = (await getBoard(db, code))!;
    expect(board.columns.map((column) => [column.name, column.type])).toEqual([
      ["To do", "todo"],
      ["In progress", "doing"],
      ["Done", "done"],
    ]);
    expect(board.labels.map((label) => label.name).toSorted()).toEqual(["Desks", "Suppliers"]);
    const [floor, cost] = await listFields(db, board.id);
    expect([floor.name, floor.options.map((option) => option.name), cost.type]).toEqual(["Floor", ["Level 2", "Ground"], "number"]);

    const movers = board.cards.find((card) => card.title === "Book the movers")!;
    expect(movers).toMatchObject({ columnId: board.columns[1].id, dueOn: "2026-12-24" });
    expect(movers.fields).toEqual({ [floor.id]: floor.options[0].id, [cost.id]: 2400 });
    expect(board.cards.find((card) => card.title === "Order labels")?.columnId).toBe(board.columns[0].id);
    const paint = board.cards.find((card) => card.title === "Paint")!;
    expect((await getCardDetails(db, paint.id))?.notes).toBe("Due: soon");
  });

  it("makes every starting point", async () => {
    const { db } = await seedPerson();
    const workspace = await ensureMyWorkspace(db);
    for (const { name, icon, columns, fields, cards } of BOARD_TEMPLATES) {
      const { code } = await startBoard(db, workspace.id, { name, icon, columns, fields, cards });
      const board = (await getBoard(db, code))!;
      expect([name, board.cards.length]).toEqual([name, cards?.length ?? 0]);
      expect((await listFields(db, board.id)).map((field) => field.name)).toEqual((fields ?? []).map((field) => field.name));
    }
  });

  it("makes a board of more columns than are made at once, in their order", async () => {
    const { db } = await seedPerson();
    const workspace = await ensureMyWorkspace(db);
    const names = Array.from({ length: 20 }, (_, i) => `Stage ${i + 1}`);
    const { code } = await startBoard(db, workspace.id, {
      name: "Many",
      columns: names.map((name) => ({ name, type: "todo" })),
      cards: [{ title: "Last", column: 19 }],
    });
    const board = (await getBoard(db, code))!;
    expect(board.columns.map((column) => column.name)).toEqual(names);
    expect(board.cards[0].columnId).toBe(board.columns[19].id);
  });

  it("puts half a board away when a part of it is refused", async () => {
    const { db } = await seedPerson();
    const workspace = await ensureMyWorkspace(db);
    const half = { name: "Half", cards: [{ title: "Fine" }, { title: " " }] };
    expect(await refusal(startBoard(db, workspace.id, half))).toBe("Card 2: Give the card a title.");
    expect(await listMyBoards(db)).toEqual([]);
    expect((await listArchivedBoards(db)).map((board) => board.name)).toEqual(["Half"]);
  });
});
