import { expect, it } from "vitest";
import { seedPerson } from "../../test/db/harness";
import { column, sharedBoard } from "../../test/db/team";
import { archiveBoard, createBoard } from "./boards";
import { archiveCard, createCard, setCardDue } from "./cards";
import { readSearchIndex } from "./search";

it("reads every board and card the person can open, and nothing archived", async () => {
  const { owner, editor, viewer, workspace, board } = await sharedBoard();
  const kept = await createCard(owner.db, column(board, "To do").id, "Book the movers");
  await setCardDue(owner.db, kept.id, "2026-12-30");
  const gone = await createCard(owner.db, column(board, "To do").id, "Old idea");
  await archiveCard(owner.db, gone.id);
  const shut = await createBoard(owner.db, workspace.id, "Last year");
  await archiveBoard(owner.db, shut.id);

  const index = await readSearchIndex(editor.db);

  expect(index.boards.map(({ id, canEdit }) => ({ id, canEdit }))).toEqual([{ id: board.id, canEdit: true }]);
  expect(index.boards[0].columns.map((each) => each.name)).toEqual(board.columns.map((each) => each.name));
  expect(index.boards[0].people.filter((person) => person.isMe).map((person) => person.id)).toEqual([editor.id]);
  expect(index.cards).toEqual([
    {
      id: kept.id,
      title: "Book the movers",
      boardId: board.id,
      columnId: column(board, "To do").id,
      dueOn: "2026-12-30",
      assigneeId: null,
    },
  ]);
  expect((await readSearchIndex(viewer.db)).boards[0].canEdit).toBe(false);
  expect(await readSearchIndex((await seedPerson("stranger")).db)).toEqual({ boards: [], cards: [] });
});
