import { expect, it } from "vitest";
import { todayIn } from "@/lib/calendar/calendar";
import { seedPerson } from "../../test/db/harness";
import { column, sharedBoard } from "../../test/db/team";
import { archiveBoard, createBoard } from "./boards";
import { archiveCard, createCard, setCardDue } from "./cards";
import { pickForMyDay } from "./my-day";
import { readSearchIndex } from "./search";

it("reads every board and card the person can open, and nothing archived", async () => {
  const { owner, editor, viewer, workspace, board } = await sharedBoard();
  const kept = await createCard(owner.db, column(board, "To do").id, "Book the movers");
  await setCardDue(owner.db, kept.id, "2026-12-30");
  const gone = await createCard(owner.db, column(board, "To do").id, "Old idea");
  await archiveCard(owner.db, gone.id);
  const shut = await createBoard(owner.db, workspace.id, "Last year");
  await archiveBoard(owner.db, shut.id);

  const today = todayIn(new Date(), board.timeZone);
  await pickForMyDay(editor.db, kept.id, { part: "evening" });

  const index = await readSearchIndex(editor.db, today);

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
      pickedFor: "evening",
    },
  ]);
  const theirs = await readSearchIndex(viewer.db, today);
  expect(theirs.boards[0].canEdit).toBe(false);
  expect(theirs.cards[0].pickedFor).toBeNull(); // picks are each person's own
  expect(await readSearchIndex((await seedPerson("stranger")).db, today)).toEqual({ boards: [], cards: [] });
});
