import { describe, expect, it } from "vitest";
import { boardWithTeam, column } from "../../test/db/team";
import { type Board, getBoard } from "./boards";
import { createCard, listCardHistory, moveCard } from "./cards";

/** Titles per column, left to right, as the person sees the board. */
async function boardTitles(db: Parameters<typeof getBoard>[0], board: Board) {
  const now = (await getBoard(db, board.code)) as Board;
  return Object.fromEntries(
    now.columns.map((c) => [
      c.name,
      now.cards.filter((card) => card.columnId === c.id).map((card) => card.title),
    ]),
  );
}

describe("moving a card to another column", () => {
  it("puts it at the foot of the column when no card is named to land above", async () => {
    const { member, board } = await boardWithTeam();
    const todo = column(board, "To do");
    const doing = column(board, "Doing");
    const card = await createCard(member.db, todo.id, "Book the hall");
    await createCard(member.db, doing.id, "Print flyers");

    await moveCard(member.db, card.id, { columnId: doing.id });

    expect(await boardTitles(member.db, board)).toMatchObject({
      "To do": [],
      Doing: ["Print flyers", "Book the hall"],
    });
  });
});

describe("placing a card among others", () => {
  async function todoWithThree() {
    const team = await boardWithTeam();
    const todo = column(team.board, "To do");
    const a = await createCard(team.member.db, todo.id, "A");
    const b = await createCard(team.member.db, todo.id, "B");
    const c = await createCard(team.member.db, todo.id, "C");
    return { ...team, todo, a, b, c };
  }

  it("lands a card from another column just above the card named", async () => {
    const { member, board, todo, b } = await todoWithThree();
    const x = await createCard(member.db, column(board, "Doing").id, "X");

    await moveCard(member.db, x.id, { columnId: todo.id, beforeCardId: b.id });

    expect((await boardTitles(member.db, board))["To do"]).toEqual(["A", "X", "B", "C"]);
  });

  it("reorders within a column without changing the card's column", async () => {
    const { member, board, todo, a, c } = await todoWithThree();

    await moveCard(member.db, c.id, { columnId: todo.id, beforeCardId: a.id });
    await moveCard(member.db, a.id, { columnId: todo.id });

    expect((await boardTitles(member.db, board))["To do"]).toEqual(["C", "B", "A"]);
    expect((await listCardHistory(member.db, c.id)).at(-1)).toMatchObject({
      event: "moved",
      fromColumn: "To do",
      toColumn: "To do",
    });
  });

  it("changes nothing and records nothing when a card is dropped where it already is", async () => {
    const { member, board, todo, b, c } = await todoWithThree();

    const above = await moveCard(member.db, b.id, { columnId: todo.id, beforeCardId: c.id });
    const atFoot = await moveCard(member.db, c.id, { columnId: todo.id });
    const aboveItself = await moveCard(member.db, b.id, { columnId: todo.id, beforeCardId: b.id });

    expect([above, atFoot].map((m) => m.moveId)).toEqual([null, null]);
    expect((await boardTitles(member.db, board))["To do"]).toEqual(["A", "B", "C"]);
    expect(aboveItself.moveId).toBeNull();
    expect((await listCardHistory(member.db, b.id)).map((h) => h.event)).toEqual(["created"]);
  });

  it("goes to the foot when the card named is no longer in that column", async () => {
    const { member, board, todo, a } = await todoWithThree();
    const doing = column(board, "Doing");
    const x = await createCard(member.db, doing.id, "X");
    await moveCard(member.db, a.id, { columnId: doing.id });

    await moveCard(member.db, x.id, { columnId: todo.id, beforeCardId: a.id });

    expect((await boardTitles(member.db, board))["To do"]).toEqual(["B", "C", "X"]);
  });
});
