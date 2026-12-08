import { describe, expect, it } from "vitest";
import { boardWithTeam, column, refusal } from "../../test/db/team";
import { type Board, createBoard, getBoard } from "./boards";
import { createCard } from "./cards";
import { addSomedayColumn, sendToSomeday, undoSomedayColumn } from "./someday";

/** The titles in `name`, top to bottom, read again as `db` sees the board. */
async function titlesIn(db: Parameters<typeof getBoard>[0], board: Board, name: string) {
  const now = (await getBoard(db, board.code)) as Board;
  const id = column(now, name).id;
  return now.cards.filter((card) => card.columnId === id).map((card) => card.title);
}

describe("Sending a card to Someday", () => {
  it("moves it to the foot of the board's first set-aside column", async () => {
    const { member, board } = await boardWithTeam();
    const parked = await createCard(member.db, column(board, "Not doing").id, "Learn the cello");
    const card = await createCard(member.db, column(board, "To do").id, "Repot the monstera");

    const sent = await sendToSomeday(member.db, card.id);

    expect(sent).toEqual({ columnNeeded: false, columnId: column(board, "Not doing").id, moveId: expect.any(Number) });
    expect(await titlesIn(member.db, board, "Not doing")).toEqual([parked.title, card.title]);
    expect(await titlesIn(member.db, board, "To do")).toEqual([]);
  });

  it("moves nothing and says a column is needed when the board has no set-aside column", async () => {
    const { member, board } = await boardWithoutSomeday();
    const card = await createCard(member.db, column(board, "To do").id, "Call mum");

    expect(await sendToSomeday(member.db, card.id)).toEqual({ columnNeeded: true });
    expect(await titlesIn(member.db, board, "To do")).toEqual([card.title]);
  });
});

describe("Adding a Someday column", () => {
  it("adds a set-aside column named Someday at the board's right end, holding the card", async () => {
    const { member, board } = await boardWithoutSomeday();
    const card = await createCard(member.db, column(board, "To do").id, "Call mum");

    await addSomedayColumn(member.db, card.id);

    const now = (await getBoard(member.db, board.code)) as Board;
    expect(now.columns.map((c) => [c.name, c.type])).toEqual([
      ["To do", "todo"],
      ["Doing", "doing"],
      ["Done", "done"],
      ["Someday", "set_aside"],
    ]);
    expect(await titlesIn(member.db, board, "Someday")).toEqual([card.title]);
  });

  it("is undone by moving the card back and removing the empty column", async () => {
    const { member, board } = await boardWithoutSomeday();
    const card = await createCard(member.db, column(board, "To do").id, "Call mum");

    const added = await addSomedayColumn(member.db, card.id);
    await undoSomedayColumn(member.db, card.id, added);

    const now = (await getBoard(member.db, board.code)) as Board;
    expect(now.columns.map((c) => c.name)).toEqual(["To do", "Doing", "Done"]);
    expect(await titlesIn(member.db, board, "To do")).toEqual([card.title]);
  });
});

/** A team's board with To do, Doing and Done, and no set-aside column. */
async function boardWithoutSomeday() {
  const team = await boardWithTeam();
  const created = await createBoard(team.member.db, team.workspace.id, "Personal to-dos", {
    columns: [
      { name: "To do", type: "todo" },
      { name: "Doing", type: "doing" },
      { name: "Done", type: "done" },
    ],
  });
  return { ...team, board: (await getBoard(team.member.db, created.code)) as Board };
}
