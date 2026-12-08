import { describe, expect, it } from "vitest";
import { boardWithTeam, column } from "../../test/db/team";
import { type Board, getBoard } from "./boards";
import { createCard, moveCard } from "./cards";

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
